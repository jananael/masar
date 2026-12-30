import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import NamedTuple

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.config import settings

ALGORITHM = "HS256"

_hasher = PasswordHasher()
# Checked when the email is unknown, so both failures take about the same time
# and response timing does not reveal which emails have accounts.
_DUMMY_HASH = _hasher.hash("no-such-user")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        _hasher.verify(password_hash or _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return password_hash is not None


class SessionToken(NamedTuple):
    user_id: int
    version: int


def create_token(user_id: int, lifetime: timedelta, version: int = 0) -> str:
    payload = {"sub": str(user_id), "ver": version, "exp": datetime.now(UTC) + lifetime}
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)


def read_token(token: str) -> SessionToken | None:
    """Return what the token says, or None if it is invalid or expired."""
    try:
        payload = jwt.decode(
            token,
            settings.secret_key,
            algorithms=[ALGORITHM],
            options={"require": ["sub", "exp"]},
        )
        # Tokens from before versions existed count as version 0.
        return SessionToken(int(payload["sub"]), int(payload.get("ver", 0)))
    except (jwt.InvalidTokenError, ValueError, TypeError):
        return None


def new_reset_token() -> str:
    return secrets.token_urlsafe(32)


def hash_reset_token(token: str) -> str:
    """A fast hash is enough here: the token is random, so it cannot be guessed."""
    return hashlib.sha256(token.encode()).hexdigest()
