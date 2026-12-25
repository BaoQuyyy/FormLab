"""FormLab Biomechanics API v2 — Clean Architecture + Apple engineering restraint."""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.core.errors import DomainError
from app.infrastructure.database import init_db
from app.presentation.routes import router


def create_app(db_path: str | None = None) -> FastAPI:
    resolved_db = db_path or settings.db_path

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_db(resolved_db)
        yield

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Local-first biomechanics & PT form-check API. "
            "No video bytes leave the device — only scientific joint-angle metrics, "
            "1€ Filter smoothing (CHI 2012), AdaptiveRepCounter, and honest nullable AI form scores."
        ),
        lifespan=lifespan,
    )
    app.state.db_path = resolved_db

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=("*" not in settings.cors_origins),
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(DomainError)
    async def domain_error_handler(_: Request, exc: DomainError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": {"code": exc.code, "message": exc.message}},
        )

    app.include_router(router, prefix=settings.api_prefix)
    return app


app = create_app()
