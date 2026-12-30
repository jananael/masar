from datetime import UTC, date, datetime, timedelta

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from app.config import UPCOMING_DAYS
from app.dependencies import CurrentUser, DbSession
from app.models import Application, Status
from app.schemas import StatsOut

router = APIRouter(prefix="/api/stats", tags=["stats"])

RESPONDED = (Status.INTERVIEW, Status.OFFER, Status.REJECTED)


@router.get("", response_model=StatsOut)
def get_stats(db: DbSession, user: CurrentUser, today: date | None = None) -> dict:
    """`today` is the user's local date, which can differ from the server's by one day."""
    server_today = datetime.now(UTC).date()
    today = today or server_today
    if abs(today - server_today) > timedelta(days=1):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "today must be the current date"
        )

    rows = db.execute(
        select(Application.status, func.count())
        .where(Application.user_id == user.id)
        .group_by(Application.status)
    )
    by_status = {s: 0 for s in Status} | {s: count for s, count in rows}
    total = sum(by_status.values())
    applied = total - by_status[Status.SAVED]
    responded = sum(by_status[s] for s in RESPONDED)

    upcoming = db.scalars(
        select(Application)
        .where(
            Application.user_id == user.id,
            Application.status == Status.SAVED,
            Application.deadline.between(today, today + timedelta(days=UPCOMING_DAYS)),
        )
        .order_by(Application.deadline, Application.id)
    )
    return {
        "total": total,
        "by_status": by_status,
        "response_rate": responded / applied if applied else None,
        "upcoming_deadlines": list(upcoming),
    }
