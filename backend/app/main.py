from fastapi import FastAPI

from app.routers import applications, auth, jobs, stats

app = FastAPI(title="Masar API")
app.include_router(auth.router)
app.include_router(applications.router)
app.include_router(stats.router)
app.include_router(jobs.router)
