from fastapi import FastAPI

from .api.routes import router as eligibility_router

app = FastAPI(
    title="VaniNyaya Eligibility Engine",
    description="Deterministic rule-based welfare eligibility verification for MP farmers.",
    version="0.1.0",
)

app.include_router(eligibility_router)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "module": "eligibility_module"}
