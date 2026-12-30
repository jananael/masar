import logging
from datetime import UTC, datetime, timedelta

import httpx2 as httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app import mailer
from app.config import settings
from app.main import app
from app.models import PasswordReset
from tests.conftest import PASSWORD

NEW_PASSWORD = "a-brand-new-password"


@pytest.fixture
def sent(monkeypatch):
    """Collects (email, link) instead of sending."""
    messages = []
    monkeypatch.setattr(mailer, "send_reset_link", lambda *message: messages.append(message))
    return messages


def forgot(email="sara@example.com"):
    return TestClient(app).post("/api/auth/forgot-password", json={"email": email})


def reset(token, password=NEW_PASSWORD):
    fresh = TestClient(app)
    body = {"token": token, "password": password}
    return fresh, fresh.post("/api/auth/reset-password", json=body)


def login(password):
    body = {"email": "sara@example.com", "password": password}
    return TestClient(app).post("/api/auth/login", json=body).status_code


def token_from(link):
    start, token = link.split("#reset=")
    assert start == "https://masar.test/"
    return token


def test_reset_changes_the_password_and_logs_in(client, sent):
    assert forgot("SARA@example.com").status_code == 202
    [(email, link)] = sent
    assert email == "sara@example.com"

    fresh, response = reset(token_from(link))
    assert response.status_code == 200
    assert fresh.get("/api/auth/me").json()["email"] == "sara@example.com"
    assert login(PASSWORD) == 401
    assert login(NEW_PASSWORD) == 200


def test_reset_ends_older_sessions(client, other_client, sent):
    forgot()
    reset(token_from(sent[0][1]))
    assert client.get("/api/auth/me").status_code == 401
    assert other_client.get("/api/auth/me").status_code == 200


def test_unknown_email_gets_the_same_answer_and_no_email(client, sent):
    known, unknown = forgot(), forgot("nobody@example.com")
    assert (known.status_code, known.content) == (unknown.status_code, unknown.content)
    assert len(sent) == 1


def test_link_works_once(client, sent):
    forgot()
    token = token_from(sent[0][1])
    assert reset(token)[1].status_code == 200
    assert reset(token, "another-password")[1].status_code == 400
    assert login(NEW_PASSWORD) == 200


def test_new_link_replaces_the_old_one(client, sent):
    forgot()
    forgot()
    old, new = (token_from(link) for _, link in sent)
    assert reset(old)[1].status_code == 400
    assert reset(new)[1].status_code == 200


def test_expired_and_made_up_links_fail(client, db, sent):
    forgot()
    db.execute(update(PasswordReset).values(expires_at=datetime.now(UTC) - timedelta(seconds=1)))
    db.commit()
    assert reset(token_from(sent[0][1]))[1].status_code == 400
    assert reset("made-up")[1].status_code == 400
    assert login(PASSWORD) == 200


def test_short_password_does_not_use_up_the_link(client, sent):
    forgot()
    token = token_from(sent[0][1])
    assert reset(token, "short")[1].status_code == 422
    assert reset(token)[1].status_code == 200


def test_token_is_stored_hashed(client, db, sent):
    forgot()
    stored = db.scalar(select(PasswordReset.token_hash))
    assert len(stored) == 64
    assert token_from(sent[0][1]) not in stored


def test_reset_unlocks_a_blocked_login(client, sent):
    assert [login("wrong-password") for _ in range(11)][-1] == 429
    forgot()
    reset(token_from(sent[0][1]))
    assert login(NEW_PASSWORD) == 200


def test_emails_per_address_are_limited(client, other_client, sent):
    assert [forgot().status_code for _ in range(4)] == [202, 202, 202, 429]
    assert forgot("other@example.com").status_code == 202
    assert len(sent) == 4


def test_production_without_email_says_so(client, monkeypatch):
    monkeypatch.setattr(settings, "cookie_secure", True)
    assert forgot().status_code == 503


@pytest.mark.parametrize("status", [201, 401])
def test_brevo_request_and_failure(client, monkeypatch, caplog, status):
    monkeypatch.setattr(settings, "brevo_api_key", "test-key")
    monkeypatch.setattr(settings, "email_from", "masar@example.com")
    requests = []

    def brevo(request):
        requests.append(request)
        return httpx.Response(status, json={})

    monkeypatch.setattr(mailer, "client", httpx.Client(transport=httpx.MockTransport(brevo)))
    with caplog.at_level(logging.ERROR, logger="uvicorn.error"):
        assert forgot().status_code == 202

    [request] = requests
    assert str(request.url) == mailer.BREVO_URL
    assert request.headers["api-key"] == "test-key"
    assert b"sara@example.com" in request.content
    assert b"https://masar.test/#reset=" in request.content
    # A failure is logged, without the address or the link.
    assert ("401" in caplog.text) == (status == 401)
    assert "sara@" not in caplog.text and "#reset=" not in caplog.text
