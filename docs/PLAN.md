# Masar: plan and database design

A web app for tracking internship and job applications, from "saved" to "offer".

## Architecture

```
React + TypeScript (Vite)  --JSON over HTTP-->  FastAPI  --SQLAlchemy-->  PostgreSQL
```

In production the browser sees one origin for both the frontend and `/api`.
That keeps the login cookie first-party and avoids CORS.

## Phases

| # | Phase | Done when |
|---|-------|-----------|
| 1 | Plan and database design | This document is agreed |
| 2 | Backend | Auth, applications, history and stats endpoints work; pytest passes on a PostgreSQL test database |
| 3 | Frontend | Board, details, search, filters and stats work on desktop and mobile |
| 4 | Deployment | App is live, with a README and secrets set only on the host |

## Database

```mermaid
erDiagram
    users ||--o{ applications : owns
    applications ||--o{ status_history : records
    users ||--o| password_resets : requests

    users {
        int id PK
        varchar email UK
        varchar password_hash
        int session_version
        timestamptz created_at
    }
    password_resets {
        int user_id PK, FK
        varchar token_hash UK
        timestamptz expires_at
    }
    applications {
        int id PK
        int user_id FK
        varchar company
        varchar title
        varchar url "optional"
        varchar location "optional"
        date deadline "optional"
        text notes
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    status_history {
        int id PK
        int application_id FK
        varchar from_status "null on creation"
        varchar to_status
        timestamptz changed_at
    }
```

### Rules

- `status` is one of `saved`, `applied`, `interview`, `offer`, `rejected`, enforced by a CHECK constraint.
- Emails are stored in lowercase, so the unique constraint ignores letter case.
- Deleting a user deletes their applications; deleting an application deletes its history (`ON DELETE CASCADE`).
- A status change and its history row are saved in one transaction.
- Indexes: `applications(user_id, status)`, `applications(user_id, deadline)`, `status_history(application_id, changed_at)`.

## API

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/auth/register` | Create an account and log in |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | Log out |
| POST | `/api/auth/forgot-password` | Email a reset link; same answer whether or not the account exists |
| POST | `/api/auth/reset-password` | Set a new password with the link's token and log in |
| GET | `/api/auth/me` | Current user |
| GET | `/api/applications` | List; filters: `q`, `status` (repeatable), `deadline_from`, `deadline_to` |
| POST | `/api/applications` | Create |
| GET | `/api/applications/{id}` | Details with status history |
| PATCH | `/api/applications/{id}` | Edit fields or change status |
| DELETE | `/api/applications/{id}` | Delete |
| GET | `/api/stats` | Total, count per status, response rate, upcoming deadlines; optional `today` (the user's local date) |
| GET | `/api/jobs` | Search outside job listings: `country`, `q`, `internships_only`, `page` |

## Decisions

- **Login:** a signed token (JWT) in an `HttpOnly`, `SameSite=Lax` cookie. Page JavaScript cannot read it.
- **Passwords:** hashed with Argon2. The plain password is never stored or logged.
- **Login attempts:** 10 failed logins for one email, then a 15-minute wait (429). Counted in memory, so it assumes one server process.
- **Password reset:** the emailed link holds a random token that works once, for 30 minutes. Only its SHA-256 hash is stored, one per user, so a new link replaces the old one. Each address gets at most 3 emails an hour.
- **Sessions after a reset:** the login token carries the user's `session_version`. A reset raises it, which logs out every older session.
- **Email service:** Brevo, over HTTPS. If sending fails, the API logs it without the address or the link.
- **Ownership:** every application query filters by the logged-in user's id. Another user's application returns 404, not 403, so its existence is not revealed.
- **Response rate:** (interview + offer + rejected) / (all applications except saved). With nothing applied yet, it shows no value instead of 0%.
- **Upcoming deadlines:** the next 14 days, for saved applications only, since a deadline no longer matters after applying.
- **Secrets:** kept in `.env`, which is git-ignored. `.env.example` lists the names with placeholder values.

## Job search (added after version 1)

- **Sources:** career pages of a fixed list of international companies through SmartRecruiters' public API (mostly on-site), Himalayas (remote jobs) and, with a key, JSearch (Google for Jobs results). Without a country, the search is worldwide.
- **Companies to contact:** a hand-picked list in `frontend/src/companies.ts`, shown under the results by field and country, for writing to companies that have not posted an opening.
- **Links instead of scraping:** LinkedIn, Bayt, Akhtaboot and Google Jobs offer no open search API, so the page links to the same search on each site.
- **Through the backend:** this keeps the API key secret, lets answers be cached for an hour, and turns each source's format into one. If one source fails, results from the other still show.
- **Apply:** opens the posting in a new tab and adds the job to the board as Saved. When the user returns, the app asks whether they applied; "Yes" moves it to Applied. It has to ask, because another site cannot report whether the form was sent.

## Not in version 1

File uploads, reminders, and manual card ordering inside a column.
