"""One-time setup: creates the PostgreSQL user and databases, and writes backend/.env.

Run it with plain Python. It asks for your PostgreSQL "postgres" password once.
psql reads that password itself; this script never sees or stores it.
"""

import argparse
import re
import secrets
import shutil
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
ENV = BACKEND / ".env"


def find_psql() -> str:
    installed = sorted(
        Path("C:/Program Files/PostgreSQL").glob("*/bin/psql.exe"),
        key=lambda p: int(p.parts[-3]) if p.parts[-3].isdigit() else 0,
    )
    found = shutil.which("psql") or (str(installed[-1]) if installed else None)
    return found or sys.exit("psql was not found. Is PostgreSQL installed?")


def set_value(text: str, name: str, value: str) -> str:
    return re.sub(rf"^{name}=.*$", lambda _: f"{name}={value}", text, flags=re.MULTILINE)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", default="5432")
    port = parser.parse_args().port

    # The app gets its own user with a random password, separate from "postgres".
    password = secrets.token_hex(24)
    sql = f"""
\\set ON_ERROR_STOP on
SELECT 'CREATE ROLE job_tracker LOGIN'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'job_tracker') \\gexec
ALTER ROLE job_tracker PASSWORD '{password}';
"""
    for name in ("job_tracker", "job_tracker_test"):
        sql += f"""
SELECT 'CREATE DATABASE {name} OWNER job_tracker'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '{name}') \\gexec
"""
    print('Enter your PostgreSQL "postgres" password when asked.', flush=True)
    command = [find_psql(), "-h", "localhost", "-p", port, "-U", "postgres", "-d", "postgres"]
    if subprocess.run([*command, "-q", "-f", "-"], input=sql, text=True).returncode != 0:
        sys.exit("Setup failed, and .env was not changed. Check the message above and try again.")

    text = (ENV if ENV.exists() else BACKEND / ".env.example").read_text(encoding="utf-8")
    url = f"postgresql+psycopg://job_tracker:{password}@localhost:{port}/job_tracker"
    text = set_value(text, "DATABASE_URL", url)
    text = set_value(text, "TEST_DATABASE_URL", f"{url}_test")
    if re.search(r"^SECRET_KEY=\s*$", text, flags=re.MULTILINE):
        text = set_value(text, "SECRET_KEY", secrets.token_urlsafe(48))
    ENV.write_text(text, encoding="utf-8", newline="\n")
    print("Done. The databases are ready and backend/.env is filled in.")


if __name__ == "__main__":
    main()
