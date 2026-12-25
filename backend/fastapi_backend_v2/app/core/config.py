"""Application configuration (env-driven, local-first privacy defaults)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Settings:
    app_name: str = "FormLab Biomechanics API"
    app_version: str = "2.0.0"
    api_prefix: str = "/api/v1"
    db_path: str = field(default_factory=lambda: os.getenv("FORMLAB_DB_PATH", "formlab.db"))
    cors_origins: tuple[str, ...] = field(
        default_factory=lambda: tuple(
            o.strip() for o in os.getenv("FORMLAB_CORS_ORIGINS", "*").split(",") if o.strip()
        )
    )
    # Privacy by default: video bytes are NEVER persisted server-side.
    allow_video_upload_storage: bool = False


settings = Settings()
