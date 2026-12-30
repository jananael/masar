import time

import httpx2 as httpx
import pytest

from app import job_sources
from app.config import settings

HIMALAYAS_JOB = {
    "title": "Software Intern",
    "companyName": "Remote Co",
    "applicationLink": "https://himalayas.app/companies/remote-co/jobs/intern?utm_source=api",
    "employmentType": "Intern",
    "excerpt": "Build things.",
    "expiryDate": time.time() + 86_400,
}
JSEARCH_JOB = {
    "job_title": "Backend Intern",
    "employer_name": "Local Co",
    "job_apply_link": "https://example.com/apply",
    "job_location": "Amman",
    "job_is_remote": False,
    "job_employment_types": ["INTERN"],
    "job_publisher": "LinkedIn",
    "job_description": "On site.",
}


@pytest.fixture
def outside(monkeypatch):
    """Replace the outside APIs. Tests may change the answers; requests are recorded."""

    class Outside:
        requests: list[httpx.Request] = []
        himalayas = (200, {"jobs": [HIMALAYAS_JOB]})
        jsearch = (200, {"data": {"jobs": [JSEARCH_JOB], "cursor": None}})

    state = Outside()
    state.requests = []

    def answer(request: httpx.Request) -> httpx.Response:
        state.requests.append(request)
        name = "himalayas" if request.url.host == "himalayas.app" else "jsearch"
        status, body = getattr(state, name)
        return httpx.Response(status, json=body)

    monkeypatch.setattr(job_sources, "client", httpx.Client(transport=httpx.MockTransport(answer)))
    monkeypatch.setattr(job_sources, "_cache", {})
    return state


def test_search_sends_filters_and_returns_common_format(client, outside):
    data = client.get("/api/jobs", params={"q": " data  science ", "country": "JO"}).json()
    assert data == {
        "jobs": [
            {
                "title": "Software Intern",
                "company": "Remote Co",
                "location": "Remote",
                "url": HIMALAYAS_JOB["applicationLink"],
                "employment_type": "Intern",
                "summary": "Build things.",
                "source": "Himalayas",
            }
        ],
        "has_more": True,
        "failed_sources": [],
    }
    sent = dict(outside.requests[0].url.params)
    assert sent == {
        "q": "data science",
        "country": "JO",
        "page": "1",
        "ai_training": "hide",
        "employment_type": "Intern",
    }


def test_all_job_types(client, outside):
    client.get("/api/jobs?country=JO&internships_only=false")
    assert "employment_type" not in outside.requests[0].url.params


def test_same_search_is_cached(client, outside):
    for _ in range(3):
        client.get("/api/jobs?country=JO")
    client.get("/api/jobs?country=DE")
    assert len(outside.requests) == 2


def test_expired_and_unsafe_jobs_are_left_out(client, outside):
    outside.himalayas = (
        200,
        {
            "jobs": [
                HIMALAYAS_JOB | {"expiryDate": time.time() - 1},
                HIMALAYAS_JOB | {"applicationLink": "javascript:alert(1)"},
            ]
        },
    )
    assert client.get("/api/jobs?country=JO").json()["jobs"] == []


def test_google_results_come_with_a_key(client, outside, monkeypatch):
    monkeypatch.setattr(settings, "jsearch_api_key", "test-key")
    jobs = client.get("/api/jobs?country=JO").json()["jobs"]
    assert [(j["company"], j["location"], j["source"]) for j in jobs] == [
        ("Local Co", "Amman", "LinkedIn"),
        ("Remote Co", "Remote", "Himalayas"),
    ]
    sent = next(r for r in outside.requests if r.url.host.startswith("jsearch"))
    assert sent.headers["X-RapidAPI-Key"] == "test-key"
    assert sent.url.params["country"] == "jo"


@pytest.mark.parametrize("answer", [(429, {}), (200, {"unexpected": 1}), (200, {"data": None})])
def test_one_failing_source_does_not_hide_the_other(client, outside, monkeypatch, answer):
    monkeypatch.setattr(settings, "jsearch_api_key", "test-key")
    outside.jsearch = answer
    data = client.get("/api/jobs?country=JO").json()
    assert [j["source"] for j in data["jobs"]] == ["Himalayas"]
    assert data["failed_sources"] == ["Google for Jobs"]


def test_failures_are_not_cached(client, outside):
    outside.himalayas = (503, {})
    assert client.get("/api/jobs?country=JO").json()["failed_sources"] == ["Himalayas"]
    outside.himalayas = (200, {"jobs": [HIMALAYAS_JOB]})
    assert len(client.get("/api/jobs?country=JO").json()["jobs"]) == 1


@pytest.mark.parametrize("query", ["", "?country=Jordan", "?country=JO&page=0"])
def test_bad_search_is_rejected(client, outside, query):
    assert client.get(f"/api/jobs{query}").status_code == 422
    assert outside.requests == []


def test_login_is_required(anonymous, outside):
    assert anonymous.get("/api/jobs?country=JO").status_code == 401
