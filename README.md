# Masar

A web app for tracking internship and job applications. "Masar" is Arabic for "path".
The database keeps its original name, `job_tracker`. The design is in [docs/PLAN.md](docs/PLAN.md).

**Live:** https://masar-jana.netlify.app (create a free account to look inside; the first load can take about a minute).

Built by Jana Hijaz with help from Claude Code.

**Stack:** React, TypeScript, Vite, TanStack Query, dnd-kit and Lucide icons; FastAPI, SQLAlchemy, Alembic and PostgreSQL.

## Run the backend (Windows, PowerShell)

You need [uv](https://docs.astral.sh/uv/) and PostgreSQL 17.

1. From `backend`, run the one-time database setup. It asks for your `postgres` password,
   creates the user and both databases, and fills in `backend/.env`:

   ```powershell
   python scripts/setup_database.py
   ```

2. Optional: to add Google for Jobs results to **Find jobs**, subscribe to
   [JSearch](https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch) and put the key in
   `JSEARCH_API_KEY` in `backend/.env`. Without it, the search uses the
   career pages of international companies (SmartRecruiters' public API) and
   [Himalayas](https://himalayas.app) for remote jobs. Neither needs a key.

3. Optional: to send password reset emails, create a [Brevo](https://www.brevo.com) account,
   verify a sender, and set `BREVO_API_KEY` and `EMAIL_FROM` in `backend/.env`. Without
   them, the reset link is printed in the API's terminal.

4. Install the libraries, create the tables, and start the server from `backend`:

   ```powershell
   uv sync
   uv run alembic upgrade head
   uv run uvicorn app.main:app --reload
   ```

Interactive API docs are then at http://localhost:8000/docs.

If Windows reports "The filename or extension is too long", move the project to a shorter path.

## Run the frontend

You need Node.js. Keep the backend running, then in a second terminal, from `frontend`:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:5173 and create an account. Vite forwards
`/api` requests to the backend on port 8000.

`npm.cmd run build` checks the types and builds the production files into `dist`.

## Deployment

The site needs three parts, because Netlify hosts only the frontend here:

| Part | Host | Setup file |
|------|------|------------|
| Frontend | Netlify | [netlify.toml](netlify.toml) |
| API | Render | [render.yaml](render.yaml) |
| Database | Render (PostgreSQL) | [render.yaml](render.yaml) |

Password reset emails need `BREVO_API_KEY` and `EMAIL_FROM` in Render's dashboard.

The API is live on Render, and its address is in `netlify.toml`. Netlify
forwards `/api` to it, so the browser sees one site and the login cookie works without CORS.
Render creates the secrets itself, so none are in these files. Its free database expires 30 days
after creation, so this setup is for trying the site, not for keeping real data.

## Test

From `backend`:

```powershell
uv run pytest
```

The tests run on the separate `job_tracker_test` database and empty it each time.
