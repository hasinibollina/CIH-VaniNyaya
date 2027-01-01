import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.routes import app_router, router as eligibility_router

app = FastAPI(
    title="VaniNyaya Eligibility & Application Workflow API",
    description="Deterministic rule-based welfare eligibility, application prep, and portal OTP workflow.",
    version="0.3.0",
)

frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:8443")
extra_origins = [
    o.strip()
    for o in os.getenv("FRONTEND_ORIGINS", "").split(",")
    if o.strip()
]
allowed_origins = list(
    {frontend_origin, "http://localhost:8443", "http://localhost:5173", *extra_origins}
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(eligibility_router)
app.include_router(app_router)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "module": "eligibility_module"}
