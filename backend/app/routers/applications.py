from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query, status
from sqlalchemy import or_, select

from app.dependencies import CurrentUser, DbSession
from app.models import Application, Status, StatusHistory, User
from app.schemas import (
    ApplicationCreate,
    ApplicationDetail,
    ApplicationOut,
    ApplicationUpdate,
    SafeText,
)

router = APIRouter(prefix="/api/applications", tags=["applications"])

# The upper limit is the largest value a PostgreSQL integer column can hold.
ApplicationId = Annotated[int, Path(ge=1, le=2**31 - 1)]


def get_owned(db: DbSession, user: User, application_id: int, lock: bool = False) -> Application:
    """Load an application only if it belongs to this user. Otherwise 404."""
    query = select(Application).where(
        Application.id == application_id, Application.user_id == user.id
    )
    if lock:
        query = query.with_for_update()
    application = db.scalar(query)
    if application is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Application not found")
    return application


@router.get("", response_model=list[ApplicationOut])
def list_applications(
    db: DbSession,
    user: CurrentUser,
    q: Annotated[SafeText | None, Query(max_length=200)] = None,
    status: Annotated[list[Status] | None, Query()] = None,
    deadline_from: date | None = None,
    deadline_to: date | None = None,
) -> list[Application]:
    query = select(Application).where(Application.user_id == user.id)
    if q and (term := q.strip()):
        # autoescape makes % and _ match literally instead of acting as wildcards.
        query = query.where(
            or_(
                column.icontains(term, autoescape=True)
                for column in (Application.company, Application.title, Application.location)
            )
        )
    if status:
        query = query.where(Application.status.in_(status))
    if deadline_from:
        query = query.where(Application.deadline >= deadline_from)
    if deadline_to:
        query = query.where(Application.deadline <= deadline_to)
    query = query.order_by(Application.deadline.asc().nulls_last(), Application.id.desc())
    return list(db.scalars(query))


@router.post("", status_code=status.HTTP_201_CREATED, response_model=ApplicationDetail)
def create_application(data: ApplicationCreate, db: DbSession, user: CurrentUser) -> Application:
    application = Application(user_id=user.id, **data.model_dump())
    application.history.append(StatusHistory(from_status=None, to_status=data.status))
    db.add(application)
    db.commit()
    return application


@router.get("/{application_id}", response_model=ApplicationDetail)
def get_application(
    application_id: ApplicationId, db: DbSession, user: CurrentUser
) -> Application:
    return get_owned(db, user, application_id)


@router.patch("/{application_id}", response_model=ApplicationDetail)
def update_application(
    application_id: ApplicationId, data: ApplicationUpdate, db: DbSession, user: CurrentUser
) -> Application:
    # The row lock makes simultaneous status changes wait for each other,
    # so from_status in the history is always correct.
    application = get_owned(db, user, application_id, lock=True)
    changes = data.model_dump(exclude_unset=True)
    new_status = changes.get("status", application.status)
    if new_status != application.status:
        application.history.append(
            StatusHistory(from_status=application.status, to_status=new_status)
        )
    for field, value in changes.items():
        setattr(application, field, value)
    # One commit saves the application and its history row together, or neither.
    db.commit()
    return application


@router.delete("/{application_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_application(application_id: ApplicationId, db: DbSession, user: CurrentUser) -> None:
    db.delete(get_owned(db, user, application_id))
    db.commit()
