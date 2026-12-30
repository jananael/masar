from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

from app.models import Application, StatusHistory


def test_create_returns_all_fields_and_first_history_row(create):
    data = create(
        company="  Acme  ",
        url="https://example.com/jobs/1",
        location="Remote",
        deadline="2027-01-15",
        notes="Bring portfolio",
    )
    assert data["company"] == "Acme"
    assert data["url"] == "https://example.com/jobs/1"
    assert data["location"] == "Remote"
    assert data["deadline"] == "2027-01-15"
    assert data["notes"] == "Bring portfolio"
    assert data["status"] == "saved"
    assert [(h["from_status"], h["to_status"]) for h in data["history"]] == [(None, "saved")]


def test_blank_optional_fields_become_null(create):
    data = create(url="", location="   ")
    assert data["url"] is None
    assert data["location"] is None


@pytest.mark.parametrize(
    "fields",
    [
        {"company": "   "},
        {"title": "x" * 201},
        {"status": "ghosted"},
        {"deadline": "soon"},
        {"url": "javascript:alert(1)"},
        {"url": "not a link"},
        {"notes": "null \x00 character"},
    ],
)
def test_create_rejects_bad_input(client, fields):
    body = {"company": "Acme", "title": "Intern"} | fields
    assert client.post("/api/applications", json=body).status_code == 422


def test_status_changes_are_recorded_in_order(client, create):
    path = f"/api/applications/{create()['id']}"
    client.patch(path, json={"status": "applied"})
    client.patch(path, json={"status": "interview"})
    data = client.get(path).json()
    assert data["status"] == "interview"
    assert [(h["from_status"], h["to_status"]) for h in data["history"]] == [
        (None, "saved"),
        ("saved", "applied"),
        ("applied", "interview"),
    ]


def test_edit_without_status_change_adds_no_history(client, create):
    path = f"/api/applications/{create(location='Amman')['id']}"
    data = client.patch(path, json={"notes": "Called them", "status": "saved"}).json()
    assert data["notes"] == "Called them"
    assert data["location"] == "Amman"
    assert len(data["history"]) == 1


def test_patch_can_clear_optional_but_not_required_fields(client, create):
    path = f"/api/applications/{create(deadline='2027-01-15')['id']}"
    assert client.patch(path, json={"deadline": None}).json()["deadline"] is None
    for field in ("company", "title", "status", "notes"):
        assert client.patch(path, json={field: None}).status_code == 422


def test_simultaneous_changes_keep_history_consistent(client, create):
    path = f"/api/applications/{create()['id']}"
    statuses = ["applied", "interview", "offer", "rejected"] * 3
    with ThreadPoolExecutor(4) as pool:
        codes = list(
            pool.map(lambda s: client.patch(path, json={"status": s}).status_code, statuses)
        )
    assert codes == [200] * len(statuses)
    data = client.get(path).json()
    # Each change must start from the status where the previous one ended.
    current = None
    for change in data["history"]:
        assert change["from_status"] == current
        current = change["to_status"]
    assert current == data["status"]


def test_history_order_follows_the_change_not_the_transaction_start(client, create, db):
    application_id = create()["id"]
    path = f"/api/applications/{application_id}"
    # This transaction starts first but changes the status last.
    db.execute(text("SELECT 1"))
    client.patch(path, json={"status": "applied"})
    application = db.get(Application, application_id)
    application.history.append(StatusHistory(from_status="applied", to_status="interview"))
    application.status = "interview"
    db.commit()
    history = client.get(path).json()["history"]
    assert [h["to_status"] for h in history] == ["saved", "applied", "interview"]


def test_delete_removes_history_too(client, create, db):
    path = f"/api/applications/{create()['id']}"
    assert client.delete(path).status_code == 204
    assert client.get(path).status_code == 404
    assert db.scalar(select(func.count()).select_from(StatusHistory)) == 0


def test_users_cannot_reach_each_others_applications(client, other_client, create):
    path = f"/api/applications/{create()['id']}"
    assert other_client.get("/api/applications").json() == []
    assert other_client.get(path).status_code == 404
    assert other_client.patch(path, json={"company": "Hacked"}).status_code == 404
    assert other_client.delete(path).status_code == 404
    assert other_client.get("/api/stats").json()["total"] == 0
    assert client.get(path).json()["company"] == "Acme"


def test_id_too_large_for_the_database_is_rejected(client):
    assert client.get("/api/applications/99999999999").status_code == 422


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ("", ["Beta", "Acme", "100% Remote Co"]),
        ("?q=acme", ["Acme"]),
        ("?q=BACKEND", ["Beta"]),
        ("?q=amman", ["Acme"]),
        ("?q=%25", ["100% Remote Co"]),
        ("?status=applied", ["Beta"]),
        ("?status=applied&status=offer", ["Beta", "100% Remote Co"]),
        ("?deadline_from=2027-01-10", ["Acme"]),
        ("?deadline_to=2027-01-10", ["Beta"]),
        ("?deadline_from=2027-01-05&deadline_to=2027-01-20", ["Beta", "Acme"]),
        ("?q=intern&status=saved", ["Acme"]),
    ],
)
def test_search_and_filters(client, create, query, expected):
    create(company="Acme", title="Frontend Intern", location="Amman", deadline="2027-01-20")
    create(company="Beta", title="Backend Intern", deadline="2027-01-05", status="applied")
    create(company="100% Remote Co", title="QA", status="offer")
    response = client.get(f"/api/applications{query}")
    assert response.status_code == 200
    assert [a["company"] for a in response.json()] == expected


def test_database_itself_rejects_unknown_status(create, db):
    create()
    with pytest.raises(IntegrityError):
        db.execute(text("UPDATE applications SET status = 'ghosted'"))
