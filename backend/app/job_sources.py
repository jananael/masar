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
SMARTRECRUITERS_URL = "https://api.smartrecruiters.com/v1/companies/{}/postings"

# International employers that publish their openings through SmartRecruiters' public API.
COMPANIES = (
    "AbbVie", "AccorHotel", "AECOM2", "Assystem", "AveryDennison", "BoschGroup", "CERN",
    "Continental", "DeliveryHero", "Devoteam", "EgisGroup", "Eurofins", "Experian", "Lonza",
    "Nagarro1", "NBCUniversal3", "OECD", "SGS", "Socotec", "Veolia", "Wabtec", "WesternDigital",
)  # fmt: skip
COMPANY_PAGE_SIZE = 100
COMPANY_MAX_PAGES = 3
COMPANY_MAX_JOBS = 100

# The internship filter already covers these words, so sources need not match them.
INTERN_WORDS = {"intern", "interns", "internship", "internships", "trainee", "student", "students"}
# Too common to search on when a more specific word is present.
COMMON_WORDS = {"engineer", "engineering", "developer", "job", "jobs", "in", "for", "a", "the"}

CACHE_SECONDS = 60 * 60
CACHE_MAX_ENTRIES = 500


class Search(NamedTuple):
    q: str
    country: str  # Two capital letters, such as JO, or empty for the whole world.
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


def role_words(search: Search) -> list[str]:
    words = search.q.split()
    if search.internships_only:
        words = [word for word in words if word.lower() not in INTERN_WORDS]
    return words


def search_himalayas(search: Search) -> Results:
    """Remote jobs, only those open to people in the country if one is chosen. Needs no key."""
    params = {"page": search.page, "ai_training": "hide"}
    if search.country:
        params["country"] = search.country
    if words := role_words(search):
        params["q"] = " ".join(words)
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


def is_internship(posting: dict) -> bool:
    marked = (posting.get("typeOfEmployment") or {}).get("id") == "intern" or (
        posting.get("experienceLevel") or {}
    ).get("id") == "internship"
    # Some companies mark senior roles as internships by mistake.
    return marked and "senior" not in posting["name"].lower()


def company_postings(company: str, params: dict) -> list[dict]:
    url = SMARTRECRUITERS_URL.format(company)
    found = []
    for page in range(COMPANY_MAX_PAGES):
        answer = get_json(url, params | {"offset": page * COMPANY_PAGE_SIZE})
        found += answer["content"]
        if len(found) >= answer["totalFound"]:
            break
    return found


def search_companies(search: Search) -> Results:
    """Openings from companies' own career pages, mostly on-site. Needs no key."""
    if search.page > 1:
        return Results([], has_more=False)
    words = role_words(search)
    words = [word for word in words if word.lower() not in COMMON_WORDS] or words
    topic = " ".join(words).replace('"', "")
    params = {"limit": COMPANY_PAGE_SIZE}
    if topic:
        # Without quotes, SmartRecruiters returns jobs that match any one of the words.
        params["q"] = f'"{topic}"' if " " in topic else topic
    elif search.internships_only:
        params["q"] = "internship"
    if search.country:
        params["country"] = search.country.lower()

    postings = []
    errors = []
    with ThreadPoolExecutor(8) as pool:
        for future in [pool.submit(company_postings, name, params) for name in COMPANIES]:
            try:
                postings += future.result()
            except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
                errors.append(error)
    if len(errors) == len(COMPANIES):
        raise errors[0]

    if search.internships_only:
        postings = [posting for posting in postings if is_internship(posting)]
    # Newest first, then the ones that name the topic in their title above the rest.
    postings.sort(key=lambda posting: posting.get("releasedDate") or "", reverse=True)
    postings.sort(key=lambda posting: topic.lower() not in posting["name"].lower())

    jobs = []
    for posting in postings[:COMPANY_MAX_JOBS]:
        place = posting.get("location") or {}
        where = ", ".join(p.strip() for p in (place.get("fullLocation") or "").split(",") if p.strip())
        if place.get("remote"):
            where = f"{where} (remote)" if where else "Remote"
        labels = [(posting.get(key) or {}).get("label") for key in ("industry", "function")]
        company = posting["company"]
        jobs.append(
            make_job(
                title=posting["name"].strip(),
                company=company["name"],
                location=where,
                url=f"https://jobs.smartrecruiters.com/{company['identifier']}/{posting['id']}",
                kind="Intern"
                if is_internship(posting)
                else (posting.get("typeOfEmployment") or {}).get("label"),
                summary=", ".join(label for label in labels if label),
                source="company career page",
            )
        )
    return Results([job for job in jobs if job], has_more=False)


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
    params = {"query": search.q or ("internship" if search.internships_only else "jobs")}
    if search.country:
        params["country"] = search.country.lower()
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
    sources = {"Company career pages": search_companies, "Himalayas": search_himalayas}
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
