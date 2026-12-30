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
COMPANY_JOB = {
    "id": "123",
    "name": "Process Engineering Intern",
    "company": {"identifier": "Veolia", "name": "Veolia"},
    "releasedDate": "2026-12-01T00:00:00.000Z",
    "location": {"country": "ae", "remote": False, "fullLocation": "Dubai, , United Arab Emirates"},
    "industry": {"label": "Utilities"},
    "function": {"label": "Engineering"},
    "typeOfEmployment": {"id": "intern", "label": "Intern"},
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
        companies = {}  # Openings by company. The others have none.
        companies_status = 200
        jsearch = (200, {"data": {"jobs": [JSEARCH_JOB], "cursor": None}})

    state = Outside()
    state.requests = []
    state.companies = {}

    def answer(request: httpx.Request) -> httpx.Response:
        state.requests.append(request)
        if request.url.host == "api.smartrecruiters.com":
            found = state.companies.get(request.url.path.split("/")[3], [])
            body = {"content": found, "totalFound": len(found)}
            return httpx.Response(state.companies_status, json=body)
        name = "himalayas" if request.url.host == "himalayas.app" else "jsearch"
        status, body = getattr(state, name)
        return httpx.Response(status, json=body)

    monkeypatch.setattr(job_sources, "client", httpx.Client(transport=httpx.MockTransport(answer)))
    monkeypatch.setattr(job_sources, "_cache", {})
    return state


def sent_to(outside, host: str) -> list[httpx.Request]:
    return [r for r in outside.requests if r.url.host == host]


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
    sent = dict(sent_to(outside, "himalayas.app")[0].url.params)
    assert sent == {
        "q": "data science",
        "country": "JO",
        "page": "1",
        "ai_training": "hide",
        "employment_type": "Intern",
    }


def test_all_job_types(client, outside):
    client.get("/api/jobs?country=JO&internships_only=false")
    assert "employment_type" not in sent_to(outside, "himalayas.app")[0].url.params


def test_same_search_is_cached(client, outside):
    for _ in range(3):
        client.get("/api/jobs?country=JO")
    client.get("/api/jobs?country=DE")
    assert len(sent_to(outside, "himalayas.app")) == 2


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


@pytest.mark.parametrize("query", ["?country=Jordan", "?country=jo", "?country=JO&page=0"])
def test_bad_search_is_rejected(client, outside, query):
    assert client.get(f"/api/jobs{query}").status_code == 422
    assert outside.requests == []


def test_login_is_required(anonymous, outside):
    assert anonymous.get("/api/jobs?country=JO").status_code == 401


def test_no_country_means_worldwide(client, outside):
    assert client.get("/api/jobs?q=chemical").status_code == 200
    assert all("country" not in request.url.params for request in outside.requests)


def test_company_openings_are_on_site_and_link_to_the_company(client, outside):
    outside.companies = {"Veolia": [COMPANY_JOB]}
    jobs = client.get("/api/jobs?q=chemical engineer internship&country=AE").json()["jobs"]
    assert jobs[0] == {
        "title": "Process Engineering Intern",
        "company": "Veolia",
        "location": "Dubai, United Arab Emirates",
        "url": "https://jobs.smartrecruiters.com/Veolia/123",
        "employment_type": "Intern",
        "summary": "Utilities, Engineering",
        "source": "company career page",
    }
    # Words like "internship" and "engineer" would match nearly everything.
    sent = sent_to(outside, "api.smartrecruiters.com")
    assert {(r.url.params["q"], r.url.params["country"]) for r in sent} == {("chemical", "ae")}
    assert sent_to(outside, "himalayas.app")[0].url.params["q"] == "chemical engineer"


def test_internship_filter_on_company_openings(client, outside):
    full_time = {"typeOfEmployment": {"id": "permanent", "label": "Full-time"}}
    outside.companies = {
        "Veolia": [
            COMPANY_JOB,
            COMPANY_JOB | full_time | {"id": "2", "name": "Operator"},
            COMPANY_JOB | {"id": "3", "name": "Senior Engineer"},
        ]
    }

    def titles(query: str) -> set[str]:
        jobs = client.get(f"/api/jobs?{query}").json()["jobs"]
        return {job["title"] for job in jobs if job["company"] == "Veolia"}

    assert titles("q=water") == {"Process Engineering Intern"}
    assert len(titles("q=water&internships_only=false")) == 3


def test_topic_in_the_title_comes_first(client, outside):
    newer = COMPANY_JOB | {"id": "2", "name": "Lab Intern", "releasedDate": "2026-12-20"}
    older = COMPANY_JOB | {"id": "3", "name": "Chemical Intern"}
    outside.companies = {"SGS": [newer, older]}
    jobs = client.get("/api/jobs?q=chemical").json()["jobs"]
    assert [job["title"] for job in jobs[:2]] == ["Chemical Intern", "Lab Intern"]


def test_company_failure_is_reported(client, outside):
    outside.companies_status = 503
    data = client.get("/api/jobs?q=chemical").json()
    assert data["failed_sources"] == ["Company career pages"]
    assert [job["source"] for job in data["jobs"]] == ["Himalayas"]
