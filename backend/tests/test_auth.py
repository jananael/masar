from datetime import timedelta

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.config import Settings
from app.main import app
from app.models import User
from app.security import create_token
from tests.conftest import PASSWORD


def test_register_logs_in_and_hides_password(anonymous):
    response = anonymous.post(
        "/api/auth/register", json={"email": "Sara@Example.com", "password": PASSWORD}
    )
    assert response.status_code == 201
    assert response.json() == {"id": 1, "email": "sara@example.com"}
    assert anonymous.get("/api/auth/me").json()["email"] == "sara@example.com"

    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie
    assert "samesite=lax" in cookie


def test_password_is_stored_hashed(client, db):
    stored = db.scalar(select(User.password_hash))
    assert stored.startswith("$argon2id$")
    assert PASSWORD not in stored


def test_duplicate_email_ignores_case(client, anonymous):
    response = anonymous.post(
        "/api/auth/register", json={"email": "SARA@example.com", "password": PASSWORD}
    )
    assert response.status_code == 409


@pytest.mark.parametrize(
    "body",
    [
        {"email": "not-an-email", "password": PASSWORD},
        {"email": "a@example.com", "password": "short"},
        {"email": "a@example.com", "password": "x" * 129},
        {"email": "a@example.com"},
    ],
)
def test_register_rejects_bad_input(anonymous, body):
    assert anonymous.post("/api/auth/register", json=body).status_code == 422


def test_login_and_logout(client):
    fresh = TestClient(app)
    response = fresh.post(
        "/api/auth/login", json={"email": "SARA@example.com", "password": PASSWORD}
    )
    assert response.status_code == 200
    assert fresh.get("/api/auth/me").status_code == 200
    assert fresh.post("/api/auth/logout").status_code == 204
    assert fresh.get("/api/auth/me").status_code == 401


def test_wrong_password_and_unknown_email_look_the_same(client, anonymous):
    wrong = anonymous.post(
        "/api/auth/login", json={"email": "sara@example.com", "password": "wrong-password"}
    )
    unknown = anonymous.post(
        "/api/auth/login", json={"email": "nobody@example.com", "password": PASSWORD}
    )
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/auth/me"),
        ("GET", "/api/applications"),
        ("POST", "/api/applications"),
        ("GET", "/api/applications/1"),
        ("PATCH", "/api/applications/1"),
        ("DELETE", "/api/applications/1"),
        ("GET", "/api/stats"),
    ],
)
def test_login_is_required(anonymous, method, path):
    assert anonymous.request(method, path).status_code == 401


def test_bad_tokens_are_rejected(client):
    forged = jwt.encode({"sub": "1", "exp": 9999999999}, "a-different-secret" * 3, "HS256")
    expired = create_token(1, timedelta(seconds=-1))
    for token in (forged, expired, "garbage"):
        fresh = TestClient(app, cookies={"session": token})
        assert fresh.get("/api/auth/me").status_code == 401


def test_too_many_failed_logins_block_only_that_email(client, other_client, anonymous):
    def login(email, password):
        body = {"email": email, "password": password}
        return anonymous.post("/api/auth/login", json=body).status_code

    assert [login("sara@example.com", "wrong-password") for _ in range(10)] == [401] * 10
    assert login("SARA@example.com", PASSWORD) == 429
    assert login("other@example.com", PASSWORD) == 200


def test_correct_login_resets_the_failures(client, anonymous):
    for password in ["wrong-password"] * 9 + [PASSWORD] + ["wrong-password"] * 9 + [PASSWORD]:
        response = anonymous.post(
            "/api/auth/login", json={"email": "sara@example.com", "password": password}
        )
        assert response.status_code == (200 if password == PASSWORD else 401)


@pytest.mark.parametrize("scheme", ["postgres", "postgresql", "postgresql+psycopg"])
def test_database_address_gets_the_driver(scheme):
    settings = Settings(database_url=f"{scheme}://u:p@host/db", secret_key="x" * 32)
    assert settings.database_url == "postgresql+psycopg://u:p@host/db"
