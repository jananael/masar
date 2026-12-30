"""Job search through outside APIs. Each source turns its own format into JobOut."""

import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from typing import NamedTuple

import httpx2 as httpx

from app.config import settings
from app.schemas import JobOut, JobSearchOut

HIMALAYAS_URL = "https://himalayas.app/jobs/api/search"
JSEARCH_URL = "https://jsearch.p.rapidapi.com/search-v2"

CACHE_SECONDS = 60 * 60
CACHE_MAX_ENTRIES = 500


class Search(NamedTuple):
    q: str
    country: str  # Two capital letters, such as JO.
    internships_only: bool
    page: int


class Results(NamedTuple):
    jobs: list[JobOut]
    has_more: bool


client = httpx.Client(timeout=15, headers={"User-Agent": "masar/0.1"})


def get_json(url: str, params: dict, headers: dict | None = None) -> dict:
    response = client.get(url, params=params, headers=headers)
    response.raise_for_status()
    return response.json()


def make_job(
    *, title: str, company: str, location: str, url: str, kind: str | None, summary: str, source: str
) -> JobOut | None:
    # These values come from outside, so accept only web links and fit our column sizes.
    if not title or not company or not url.startswith(("https://", "http://")) or len(url) > 2048:
        return None
    return JobOut(
        title=title[:200],
        company=company[:200],
        location=location[:200] or None,
        url=url,
        employment_type=kind,
        summary=summary[:300],
        source=source,
    )


def search_himalayas(search: Search) -> Results:
    """Remote jobs that accept people living in the chosen country. Needs no key."""
    params = {"country": search.country, "page": search.page, "ai_training": "hide"}
    if search.q:
        params["q"] = search.q
    if search.internships_only:
        params["employment_type"] = "Intern"
    found = get_json(HIMALAYAS_URL, params)["jobs"]
    now = time.time()
    jobs = [
        make_job(
            title=job["title"],
            company=job["companyName"],
            location="Remote",
            # Their terms ask for this link to be used unchanged.
            url=job["applicationLink"],
            kind=job.get("employmentType"),
            summary=job.get("excerpt") or "",
            source="Himalayas",
        )
        for job in found
        if not job.get("expiryDate") or job["expiryDate"] > now
    ]
    return Results([job for job in jobs if job], has_more=bool(found))


JSEARCH_TYPES = {
    "INTERN": "Intern",
    "FULLTIME": "Full Time",
    "PARTTIME": "Part Time",
    "CONTRACTOR": "Contractor",
}


def search_jsearch(search: Search) -> Results:
    """Google for Jobs results, on-site jobs included. Only one page, to save the free quota."""
    if search.page > 1:
        return Results([], has_more=False)
    params = {
        "query": search.q or ("internship" if search.internships_only else "jobs"),
        "country": search.country.lower(),
    }
    if search.internships_only:
        params["employment_types"] = "INTERN"
    headers = {
        "X-RapidAPI-Key": settings.jsearch_api_key,
        "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
    }
    jobs = []
    for job in get_json(JSEARCH_URL, params, headers)["data"]["jobs"]:
        types = job.get("job_employment_types") or []
        place = job.get("job_location") or job.get("job_city") or ""
        if job.get("job_is_remote"):
            place = f"{place} (remote)" if place else "Remote"
        jobs.append(
            make_job(
                title=job["job_title"],
                company=job.get("employer_name") or "",
                location=place,
                url=job["job_apply_link"] or "",
                kind=JSEARCH_TYPES.get(types[0]) if types else None,
                summary=job.get("job_description") or "",
                source=job.get("job_publisher") or "Google for Jobs",
            )
        )
    return Results([job for job in jobs if job], has_more=False)


_cache: dict[tuple[str, Search], tuple[float, Results]] = {}
_cache_lock = Lock()


def cached(name: str, source: Callable[[Search], Results], search: Search) -> Results:
    """Reuse an answer for an hour: faster, and kinder to the sources' request limits."""
    key = (name, search)
    with _cache_lock:
        entry = _cache.get(key)
        if entry and entry[0] > time.monotonic():
            return entry[1]
    results = source(search)
    with _cache_lock:
        if len(_cache) >= CACHE_MAX_ENTRIES:
            _cache.pop(next(iter(_cache)))  # The oldest entry.
        _cache.pop(key, None)
        _cache[key] = (time.monotonic() + CACHE_SECONDS, results)
    return results


def search_all(search: Search) -> JobSearchOut:
    """Ask every source at once. If one fails, still return what the others found."""
    sources = {"Himalayas": search_himalayas}
    if settings.jsearch_api_key:
        sources = {"Google for Jobs": search_jsearch} | sources

    jobs: dict[str, JobOut] = {}  # By link, so the same posting is listed once.
    has_more = False
    failed = []
    with ThreadPoolExecutor(len(sources)) as pool:
        futures = {name: pool.submit(cached, name, fn, search) for name, fn in sources.items()}
        for name, future in futures.items():
            try:
                results = future.result()
            except (httpx.HTTPError, ValueError, KeyError, TypeError):
                # Unreachable, over its limit, or answering in an unexpected format.
                failed.append(name)
                continue
            has_more = has_more or results.has_more
            for job in results.jobs:
                jobs.setdefault(job.url, job)
    return JobSearchOut(jobs=list(jobs.values()), has_more=has_more, failed_sources=failed)
