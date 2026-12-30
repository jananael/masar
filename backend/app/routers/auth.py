from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app import login_limit
from app.config import SESSION_LIFETIME, settings
from app.dependencies import SESSION_COOKIE, CurrentUser, DbSession
from app.models import User
from app.schemas import LoginRequest, RegisterRequest, UserOut
from app.security import create_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


def start_session(response: Response, user: User) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        create_token(user.id, SESSION_LIFETIME),
        max_age=int(SESSION_LIFETIME.total_seconds()),
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
    )


@router.post("/register", status_code=status.HTTP_201_CREATED, response_model=UserOut)
def register(data: RegisterRequest, response: Response, db: DbSession) -> User:
    user = User(email=data.email, password_hash=hash_password(data.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        # Let the unique constraint decide. Checking first would leave a gap in which
        # two simultaneous requests could both pass the check.
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT, "An account with this email already exists"
        ) from None
    start_session(response, user)
    return user


@router.post("/login", response_model=UserOut)
def login(data: LoginRequest, response: Response, db: DbSession) -> User:
    if not login_limit.allow_attempt(data.email):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many failed logins for this email. Try again in 15 minutes.",
        )
    user = db.scalar(select(User).where(User.email == data.email))
    password_ok = verify_password(data.password, user.password_hash if user else None)
    if user is None or not password_ok:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    login_limit.clear(data.email)
    start_session(response, user)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response) -> None:
    response.delete_cookie(
        SESSION_COOKIE, httponly=True, secure=settings.cookie_secure, samesite="lax"
    )


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> User:
    return user
