import logging
from datetime import UTC, datetime

from fastapi import APIRouter, BackgroundTasks, HTTPException, Response, status
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError

from app import mailer, rate_limit
from app.config import RESET_LIFETIME, SESSION_LIFETIME, settings
from app.database import SessionLocal
from app.dependencies import SESSION_COOKIE, CurrentUser, DbSession
from app.models import PasswordReset, User
from app.schemas import (
    EmailRequest,
    LoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    UserOut,
)
from app.security import (
    create_token,
    hash_password,
    hash_reset_token,
    new_reset_token,
    verify_password,
)

log = logging.getLogger("uvicorn.error")
router = APIRouter(prefix="/api/auth", tags=["auth"])


def start_session(response: Response, user: User) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        create_token(user.id, SESSION_LIFETIME, user.session_version),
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
    if not rate_limit.logins.allow(data.email):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many failed logins for this email. Try again in 15 minutes.",
        )
    user = db.scalar(select(User).where(User.email == data.email))
    password_ok = verify_password(data.password, user.password_hash if user else None)
    if user is None or not password_ok:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    rate_limit.logins.clear(data.email)
    start_session(response, user)
    return user


def email_reset_link(email: str) -> None:
    """Create a link and send it, if the email has an account."""
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            return
        if not rate_limit.all_reset_emails.allow("all"):
            log.error("Daily limit of password reset emails reached")
            return
        token = new_reset_token()
        values = {
            "token_hash": hash_reset_token(token),
            "expires_at": datetime.now(UTC) + RESET_LIFETIME,
        }
        db.execute(
            insert(PasswordReset)
            .values(user_id=user.id, **values)
            .on_conflict_do_update(index_elements=["user_id"], set_=values)
        )
        db.commit()
    # Browsers do not send the part after # to servers, so the token stays out of their logs.
    mailer.send_reset_link(email, f"{settings.app_url.rstrip('/')}/#reset={token}")


@router.post("/forgot-password", status_code=status.HTTP_202_ACCEPTED)
def forgot_password(data: EmailRequest, tasks: BackgroundTasks) -> None:
    if settings.cookie_secure and not mailer.can_send():
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Password reset is not available right now."
        )
    if not rate_limit.reset_emails.allow(data.email):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many reset emails for this address. Try again in an hour.",
        )
    # Looking up the account happens after the response. Neither its text nor its timing
    # then reveals whether the email has an account.
    tasks.add_task(email_reset_link, data.email)


@router.post("/reset-password", response_model=UserOut)
def reset_password(data: ResetPasswordRequest, response: Response, db: DbSession) -> User:
    # Deleting and checking in one statement: of two simultaneous requests, only one wins.
    user_id = db.scalar(
        delete(PasswordReset)
        .where(
            PasswordReset.token_hash == hash_reset_token(data.token),
            PasswordReset.expires_at > datetime.now(UTC),
        )
        .returning(PasswordReset.user_id)
    )
    user = db.get(User, user_id) if user_id is not None else None
    if user is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "This link has expired or was already used."
        )
    user.password_hash = hash_password(data.password)
    user.session_version += 1
    db.commit()
    rate_limit.logins.clear(user.email)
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
