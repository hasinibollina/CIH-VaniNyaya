from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as extraction_router


app = FastAPI(
    title="VaniNyaya Land Record Extraction API",
    description=(
        "Extracts structured metadata and landholder records from "
        "Madhya Pradesh Khasra and B-1 land-record PDFs and images."
    ),
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8443",
        "http://127.0.0.1:8443",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(extraction_router, prefix="/api", tags=["Land Record Extraction"])


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok"}
