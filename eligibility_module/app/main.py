import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.routes import router as eligibility_router

app = FastAPI(
    title="VaniNyaya Eligibility Engine",
    description="Deterministic rule-based welfare eligibility verification for MP farmers.",
    version="0.2.0",
)

frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:8443")
allowed_origins = list(
    {frontend_origin, "http://localhost:8443", "http://localhost:5173"}
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(eligibility_router)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "module": "eligibility_module"}
