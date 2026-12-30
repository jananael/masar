from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, DateTime, Enum, ForeignKey, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Status(StrEnum):
    SAVED = "saved"
    APPLIED = "applied"
    INTERVIEW = "interview"
    OFFER = "offer"
    REJECTED = "rejected"


# Stored as text plus a CHECK constraint. Adding a status later then only means
# replacing the constraint, which is simpler than altering a PostgreSQL enum type.
StatusType = Enum(
    Status,
    native_enum=False,
    length=20,
    values_callable=lambda statuses: [s.value for s in statuses],
)


def status_check(column: str) -> CheckConstraint:
    allowed = ", ".join(f"'{s.value}'" for s in Status)
    return CheckConstraint(f"{column} IN ({allowed})", name=column)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(320), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    # Goes up when the password is reset, which ends every session started before that.
    session_version: Mapped[int] = mapped_column(server_default="0")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    applications: Mapped[list["Application"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )


class PasswordReset(Base):
    """The one reset link that works for a user. Asking again replaces it."""

    __tablename__ = "password_resets"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    # Hashed like a password: someone who reads the database cannot use the link.
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Application(Base):
    __tablename__ = "applications"
    __table_args__ = (
        status_check("status"),
        Index(None, "user_id", "status"),
        Index(None, "user_id", "deadline"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    company: Mapped[str] = mapped_column(String(200))
    title: Mapped[str] = mapped_column(String(200))
    url: Mapped[str | None] = mapped_column(String(2048))
    location: Mapped[str | None] = mapped_column(String(200))
    deadline: Mapped[date | None]
    notes: Mapped[str] = mapped_column(Text, server_default="")
    status: Mapped[Status] = mapped_column(StatusType)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    user: Mapped[User] = relationship(back_populates="applications")
    history: Mapped[list["StatusHistory"]] = relationship(
        back_populates="application",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="(StatusHistory.changed_at, StatusHistory.id)",
    )


class StatusHistory(Base):
    __tablename__ = "status_history"
    __table_args__ = (
        status_check("from_status"),
        status_check("to_status"),
        Index(None, "application_id", "changed_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    application_id: Mapped[int] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE")
    )
    # Null on the first row, written when the application is created.
    from_status: Mapped[Status | None] = mapped_column(StatusType)
    to_status: Mapped[Status] = mapped_column(StatusType)
    # clock_timestamp() is the moment of the insert. now() would be the start of the
    # transaction, which can put simultaneous changes in the wrong order.
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.clock_timestamp()
    )

    application: Mapped[Application] = relationship(back_populates="history")
