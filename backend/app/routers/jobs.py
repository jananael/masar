from typing import Annotated

from fastapi import APIRouter, Query

from app.dependencies import CurrentUser
from app.job_sources import Search, search_all
from app.schemas import JobSearchOut, SafeText

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


@router.get("", response_model=JobSearchOut)
def search_jobs(
    _: CurrentUser,  # Only logged-in users may search.
    q: Annotated[SafeText, Query(max_length=200)] = "",
    country: Annotated[str, Query(pattern="^([A-Z]{2})?$")] = "",  # Empty means worldwide.
    internships_only: bool = True,
    page: Annotated[int, Query(ge=1, le=50)] = 1,
) -> JobSearchOut:
    return search_all(Search(" ".join(q.split()), country, internships_only, page))
