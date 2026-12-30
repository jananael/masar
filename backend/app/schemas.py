from datetime import date, datetime
from typing import Annotated

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    EmailStr,
    Field,
    HttpUrl,
    StringConstraints,
    TypeAdapter,
    field_validator,
)

from app.models import Status

_http_url = TypeAdapter(HttpUrl)


def _no_nul(value: str) -> str:
    # PostgreSQL text cannot hold this character; reject it here instead of failing there.
    if "\x00" in value:
        raise ValueError("Text must not contain null characters")
    return value


def _check_url(value: str) -> str:
    # Only http and https: a saved "javascript:" link would run code when clicked.
    _http_url.validate_python(value)
    return value


def _blank_to_none(value: object) -> object:
    return None if isinstance(value, str) and not value.strip() else value


SafeText = Annotated[str, AfterValidator(_no_nul)]
# StringConstraints must come right after str: the text is then stripped before its
# length is checked, so a name made only of spaces is rejected.
RequiredText = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
    AfterValidator(_no_nul),
]
OptionalText = Annotated[
    Annotated[
        str,
        StringConstraints(strip_whitespace=True, max_length=200),
        AfterValidator(_no_nul),
    ]
    | None,
    BeforeValidator(_blank_to_none),
]
OptionalUrl = Annotated[
    Annotated[
        str,
        StringConstraints(strip_whitespace=True, max_length=2048),
        AfterValidator(_no_nul),
        AfterValidator(_check_url),
    ]
    | None,
    BeforeValidator(_blank_to_none),
]
Notes = Annotated[str, StringConstraints(max_length=10_000), AfterValidator(_no_nul)]


class EmailRequest(BaseModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def lowercase_email(cls, value: str) -> str:
        return value.lower()


class LoginRequest(EmailRequest):
    password: str = Field(max_length=128)


NewPassword = Annotated[str, Field(min_length=8, max_length=128)]


class RegisterRequest(EmailRequest):
    password: NewPassword


class ResetPasswordRequest(BaseModel):
    token: str = Field(max_length=200)
    password: NewPassword


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str


class ApplicationCreate(BaseModel):
    company: RequiredText
    title: RequiredText
    url: OptionalUrl = None
    location: OptionalText = None
    deadline: date | None = None
    notes: Notes = ""
    status: Status = Status.SAVED


class ApplicationUpdate(BaseModel):
    """Every field may be left out. Only url, location and deadline may be cleared with null.

    The None defaults are never saved: the endpoint reads only the fields that were sent.
    """

    company: RequiredText = None  # type: ignore[assignment]
    title: RequiredText = None  # type: ignore[assignment]
    url: OptionalUrl = None
    location: OptionalText = None
    deadline: date | None = None
    notes: Notes = None  # type: ignore[assignment]
    status: Status = None  # type: ignore[assignment]


class ApplicationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company: str
    title: str
    url: str | None
    location: str | None
    deadline: date | None
    notes: str
    status: Status
    created_at: datetime
    updated_at: datetime


class StatusChangeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    from_status: Status | None
    to_status: Status
    changed_at: datetime


class ApplicationDetail(ApplicationOut):
    history: list[StatusChangeOut]


class JobOut(BaseModel):
    title: str
    company: str
    location: str | None
    url: str
    employment_type: str | None
    summary: str
    source: str


class JobSearchOut(BaseModel):
    jobs: list[JobOut]
    has_more: bool
    # Sources that could not be reached this time.
    failed_sources: list[str]


class StatsOut(BaseModel):
    total: int
    by_status: dict[Status, int]
    # Between 0 and 1, or null when nothing has been applied to yet.
    response_rate: float | None
    upcoming_deadlines: list[ApplicationOut]
