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
    user_id = read_token(session) if session else None
    user = db.get(User, user_id) if user_id is not None else None
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not logged in")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
