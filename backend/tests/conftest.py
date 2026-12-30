import os
from pathlib import Path

import pytest
from dotenv import dotenv_values
from sqlalchemy.engine import make_url

BACKEND = Path(__file__).resolve().parent.parent

# Point the app at the test database before any app module is imported.
test_url = os.environ.get("TEST_DATABASE_URL") or dotenv_values(BACKEND / ".env").get(
    "TEST_DATABASE_URL"
)
if not test_url:
    pytest.exit("Set TEST_DATABASE_URL in backend/.env (see .env.example)", returncode=1)
if not (make_url(test_url).database or "").endswith("_test"):
    pytest.exit("The tests empty their database, so its name must end with _test", returncode=1)
os.environ["DATABASE_URL"] = test_url
os.environ["SECRET_KEY"] = "only-for-tests-" + "x" * 32
os.environ["COOKIE_SECURE"] = "false"
# The tests never use a real key or send a real email.
os.environ["JSEARCH_API_KEY"] = ""
os.environ["BREVO_API_KEY"] = ""
os.environ["EMAIL_FROM"] = ""
os.environ["APP_URL"] = "https://masar.test"

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app import rate_limit  # noqa: E402
from app.database import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402

PASSWORD = "correct-horse-battery"


@pytest.fixture(scope="session", autouse=True)
def schema():
    """Build the tables with the real migrations, so the tests cover those too."""
    with engine.begin() as connection:
        connection.execute(text("DROP SCHEMA public CASCADE"))
        connection.execute(text("CREATE SCHEMA public"))
    command.upgrade(Config(BACKEND / "alembic.ini"), "head")
    yield
    engine.dispose()


@pytest.fixture(autouse=True)
def empty_tables(schema):
    with engine.begin() as connection:
        connection.execute(text("TRUNCATE users RESTART IDENTITY CASCADE"))
    for limit in (rate_limit.logins, rate_limit.reset_emails, rate_limit.all_reset_emails):
        limit.clear()


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def anonymous():
    return TestClient(app)


def _logged_in(email: str) -> TestClient:
    client = TestClient(app)
    response = client.post("/api/auth/register", json={"email": email, "password": PASSWORD})
    assert response.status_code == 201, response.text
    return client


@pytest.fixture
def client():
    return _logged_in("sara@example.com")


@pytest.fixture
def other_client():
    return _logged_in("other@example.com")


@pytest.fixture
def create(client):
    """Create an application as the main user and return its JSON."""

    def _create(**fields) -> dict:
        body = {"company": "Acme", "title": "Intern"} | fields
        response = client.post("/api/applications", json=body)
        assert response.status_code == 201, response.text
        return response.json()

    return _create
