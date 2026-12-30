from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.security import read_token

SESSION_COOKIE = "session"

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DbSession, session: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None
) -> User:
    token = read_token(session) if session else None
    user = db.get(User, token.user_id) if token else None
    if token is None or user is None or user.session_version != token.version:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not logged in")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
