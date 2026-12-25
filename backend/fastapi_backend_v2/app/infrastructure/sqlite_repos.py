"""Concrete SQLite implementations of domain repository Protocols."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from typing import Optional

from app.domain.models import PlanDay, PlanItem, TrainingPlan, WorkoutLog
from app.infrastructure.database import get_conn


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _row_to_log(row: sqlite3.Row) -> WorkoutLog:
    return WorkoutLog(
        id=row["id"],
        date=row["date"],
        lift=row["lift"],
        weight_kg=float(row["weight_kg"]),
        rpe=int(row["rpe"]),
        ai_form_score=None if row["ai_form_score"] is None else int(row["ai_form_score"]),
        pain=row["pain"],
        note=row["note"],
        source=row["source"],
        role=row["role"],
        rep_count=row["rep_count"],
        avg_rom_deg=row["avg_rom_deg"],
        sync_key=row["sync_key"],
        created_at=row["created_at"],
    )


class SqliteLogRepository:
    def __init__(self, db_path: str):
        self.db_path = db_path

    def list_logs(
        self,
        *,
        lift: Optional[str] = None,
        source: Optional[str] = None,
        only_flagged: bool = False,
    ) -> list[WorkoutLog]:
        clauses: list[str] = []
        params: list[object] = []
        if lift and lift != "ALL":
            clauses.append("lift = ?")
            params.append(lift)
        if source and source != "ALL":
            clauses.append("source = ?")
            params.append(source)
        if only_flagged:
            clauses.append("((ai_form_score IS NOT NULL AND ai_form_score < 75) OR (pain != '' AND pain != 'Không'))")

        where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        sql = f"SELECT * FROM workout_logs {where} ORDER BY date DESC, created_at DESC"
        with get_conn(self.db_path) as conn:
            rows = conn.execute(sql, params).fetchall()
        return [_row_to_log(r) for r in rows]

    def get_by_id(self, log_id: str) -> Optional[WorkoutLog]:
        with get_conn(self.db_path) as conn:
            row = conn.execute("SELECT * FROM workout_logs WHERE id = ?", (log_id,)).fetchone()
        return _row_to_log(row) if row else None

    def get_by_sync_key(self, sync_key: str) -> Optional[WorkoutLog]:
        with get_conn(self.db_path) as conn:
            row = conn.execute("SELECT * FROM workout_logs WHERE sync_key = ?", (sync_key,)).fetchone()
        return _row_to_log(row) if row else None

    def has_plan_log_today(self, *, date: str, day_tag: str) -> bool:
        with get_conn(self.db_path) as conn:
            row = conn.execute(
                "SELECT 1 FROM workout_logs WHERE date = ? AND source = 'Lịch tập' AND note LIKE ? LIMIT 1",
                (date, f"{day_tag}%"),
            ).fetchone()
        return row is not None

    def create_many_and_mark_plan_done(self, entries: list[WorkoutLog], plan: TrainingPlan) -> list[WorkoutLog]:
        now = _now_iso()
        days_payload = [
            {
                "day_index": d.day_index,
                "focus": d.focus,
                "done": d.done,
                "items": [
                    {"ex_id": it.ex_id, "sets": it.sets, "reps": it.reps, "weight_kg": it.weight_kg}
                    for it in d.items
                ],
            }
            for d in plan.days
        ]
        with get_conn(self.db_path) as conn:
            for entry in entries:
                entry.created_at = entry.created_at or now
                conn.execute(
                    """
                    INSERT INTO workout_logs
                    (id, date, lift, weight_kg, rpe, ai_form_score, pain, note, source, role, rep_count, avg_rom_deg, sync_key, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        entry.id, entry.date, entry.lift, entry.weight_kg, entry.rpe,
                        entry.ai_form_score, entry.pain, entry.note, entry.source, entry.role,
                        entry.rep_count, entry.avg_rom_deg, entry.sync_key, entry.created_at,
                    ),
                )
            plan.updated_at = now
            conn.execute(
                "UPDATE training_plans SET days_json = ?, updated_at = ? WHERE id = ?",
                (json.dumps(days_payload, ensure_ascii=False), now, plan.id),
            )
        return entries

    def create(self, entry: WorkoutLog) -> WorkoutLog:
        entry.created_at = entry.created_at or _now_iso()
        with get_conn(self.db_path) as conn:
            conn.execute(
                """
                INSERT INTO workout_logs
                (id, date, lift, weight_kg, rpe, ai_form_score, pain, note, source, role, rep_count, avg_rom_deg, sync_key, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    entry.id,
                    entry.date,
                    entry.lift,
                    entry.weight_kg,
                    entry.rpe,
                    entry.ai_form_score,
                    entry.pain,
                    entry.note,
                    entry.source,
                    entry.role,
                    entry.rep_count,
                    entry.avg_rom_deg,
                    entry.sync_key,
                    entry.created_at,
                ),
            )
        return entry

    def update(self, entry: WorkoutLog) -> WorkoutLog:
        with get_conn(self.db_path) as conn:
            conn.execute(
                """
                UPDATE workout_logs
                SET weight_kg = ?, rpe = ?, ai_form_score = ?, pain = ?, note = ?
                WHERE id = ?
                """,
                (entry.weight_kg, entry.rpe, entry.ai_form_score, entry.pain, entry.note, entry.id),
            )
        return entry

    def delete(self, log_id: str) -> bool:
        with get_conn(self.db_path) as conn:
            cur = conn.execute("DELETE FROM workout_logs WHERE id = ?", (log_id,))
        return cur.rowcount > 0


class SqlitePlanRepository:
    def __init__(self, db_path: str):
        self.db_path = db_path

    def get_active_plan(self, owner_id: str = "default") -> Optional[TrainingPlan]:
        with get_conn(self.db_path) as conn:
            row = conn.execute(
                "SELECT * FROM training_plans WHERE owner_id = ?", (owner_id,)
            ).fetchone()
        if not row:
            return None
        raw_days = json.loads(row["days_json"])
        days = [
            PlanDay(
                day_index=int(d["day_index"]),
                focus=str(d.get("focus", "Nghỉ")),
                done=bool(d.get("done", False)),
                items=[
                    PlanItem(
                        ex_id=str(it["ex_id"]),
                        sets=int(it["sets"]),
                        reps=str(it["reps"]),
                        weight_kg=float(it.get("weight_kg", 0.0)),
                    )
                    for it in d.get("items", [])
                ],
            )
            for d in raw_days
        ]
        return TrainingPlan(
            id=row["id"],
            owner_id=row["owner_id"],
            title=row["title"],
            goal=row["goal"],
            equipment=row["equipment"],
            pains=json.loads(row["pains_json"]),
            days=days,
            updated_at=row["updated_at"],
        )

    def upsert_plan(self, plan: TrainingPlan) -> TrainingPlan:
        plan.updated_at = _now_iso()
        days_payload = [
            {
                "day_index": d.day_index,
                "focus": d.focus,
                "done": d.done,
                "items": [
                    {
                        "ex_id": it.ex_id,
                        "sets": it.sets,
                        "reps": it.reps,
                        "weight_kg": it.weight_kg,
                    }
                    for it in d.items
                ],
            }
            for d in plan.days
        ]
        with get_conn(self.db_path) as conn:
            conn.execute(
                """
                INSERT INTO training_plans (id, owner_id, title, goal, equipment, pains_json, days_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(owner_id) DO UPDATE SET
                    title = excluded.title,
                    goal = excluded.goal,
                    equipment = excluded.equipment,
                    pains_json = excluded.pains_json,
                    days_json = excluded.days_json,
                    updated_at = excluded.updated_at
                """,
                (
                    plan.id,
                    plan.owner_id,
                    plan.title,
                    plan.goal,
                    plan.equipment,
                    json.dumps(plan.pains, ensure_ascii=False),
                    json.dumps(days_payload, ensure_ascii=False),
                    plan.updated_at,
                ),
            )
        return plan
