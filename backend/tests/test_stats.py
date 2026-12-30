from datetime import UTC, datetime, timedelta


def test_empty_account_has_no_response_rate(client):
    assert client.get("/api/stats").json() == {
        "total": 0,
        "by_status": {"saved": 0, "applied": 0, "interview": 0, "offer": 0, "rejected": 0},
        "response_rate": None,
        "upcoming_deadlines": [],
    }


def test_response_rate_ignores_saved(client, create):
    for status in ("saved", "saved", "applied", "applied", "interview", "rejected", "offer"):
        create(status=status)
    data = client.get("/api/stats").json()
    assert data["total"] == 7
    assert data["by_status"]["saved"] == 2
    assert data["response_rate"] == 3 / 5


def test_upcoming_deadlines_are_saved_and_within_14_days(client, create):
    today = datetime.now(UTC).date()

    def in_days(days: int) -> str:
        return (today + timedelta(days=days)).isoformat()

    create(company="Last day", deadline=in_days(14))
    create(company="Today", deadline=in_days(0))
    create(company="Too late", deadline=in_days(-1))
    create(company="Too far", deadline=in_days(15))
    create(company="Already applied", deadline=in_days(3), status="applied")
    create(company="No deadline")

    data = client.get("/api/stats", params={"today": today.isoformat()}).json()
    assert [a["company"] for a in data["upcoming_deadlines"]] == ["Today", "Last day"]


def test_today_uses_the_users_date_but_must_be_current(client, create):
    tomorrow = datetime.now(UTC).date() + timedelta(days=1)
    create(deadline=(tomorrow + timedelta(days=14)).isoformat())
    data = client.get("/api/stats", params={"today": tomorrow.isoformat()}).json()
    assert len(data["upcoming_deadlines"]) == 1
    assert client.get("/api/stats?today=9999-12-31").status_code == 422
