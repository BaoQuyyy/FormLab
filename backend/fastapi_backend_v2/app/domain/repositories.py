"""Repository Protocol contracts (Dependency Inversion — easily swappable for Postgres/Supabase)."""
from __future__ import annotations

from typing import Optional, Protocol

from app.domain.models import TrainingPlan, WorkoutLog


class LogRepository(Protocol):
    def list_logs(
        self,
        *,
        lift: Optional[str] = None,
        source: Optional[str] = None,
        only_flagged: bool = False,
    ) -> list[WorkoutLog]: ...

    def get_by_id(self, log_id: str) -> Optional[WorkoutLog]: ...

    def get_by_sync_key(self, sync_key: str) -> Optional[WorkoutLog]: ...

    def has_plan_log_today(self, *, date: str, day_tag: str) -> bool: ...

    def create(self, entry: WorkoutLog) -> WorkoutLog: ...

    def update(self, entry: WorkoutLog) -> WorkoutLog: ...

    def delete(self, log_id: str) -> bool: ...


class PlanRepository(Protocol):
    def get_active_plan(self, owner_id: str = "default") -> Optional[TrainingPlan]: ...

    def upsert_plan(self, plan: TrainingPlan) -> TrainingPlan: ...
