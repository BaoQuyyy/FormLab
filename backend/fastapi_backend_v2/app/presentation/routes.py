"""Clean REST API routes (/api/v1/*) following Apple restraint & privacy defaults."""
from __future__ import annotations

import csv
import io
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request, Response

from app.core.errors import ConflictError, DomainError, NotFoundError
from app.domain.biomechanics.evaluator import analyze_angle_series
from app.domain.biomechanics.standards import STANDARDS, resolve_ai_lift_id
from app.domain.models import PlanDay, PlanItem, TrainingPlan, WorkoutLog
from app.infrastructure.sqlite_repos import SqliteLogRepository, SqlitePlanRepository
from app.presentation.schemas import (
    AnalyzeSeriesIn,
    AnalyzeSeriesOut,
    ExerciseStandardOut,
    LogCreateIn,
    LogDayIn,
    LogDayResultOut,
    LogPatchIn,
    LogSummaryOut,
    PlanOut,
    PlanUpsertIn,
    RepMetricOut,
    WorkoutLogOut,
)

DAY_FULL = ("Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật")

router = APIRouter()


def get_log_repo(request: Request) -> SqliteLogRepository:
    return SqliteLogRepository(request.app.state.db_path)


def get_plan_repo(request: Request) -> SqlitePlanRepository:
    return SqlitePlanRepository(request.app.state.db_path)


def _csv_safe(value: object) -> str:
    s = "" if value is None else str(value)
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        s = "'" + s
    return s


def _avg_reps(reps_str: str) -> float:
    import re
    nums = [int(n) for n in re.findall(r"\d+", reps_str or "")]
    if not nums:
        return 10.0
    if len(nums) == 1:
        return float(nums[0])
    return (nums[0] + nums[1]) / 2.0


@router.get("/health", tags=["System"])
def health_check() -> dict[str, object]:
    return {
        "status": "ok",
        "service": "formlab-be",
        "version": "2.0.0",
        "video_storage": "local_only (zero server retention)",
    }


@router.get("/standards", response_model=list[ExerciseStandardOut], tags=["Biomechanics"])
def list_standards() -> list[ExerciseStandardOut]:
    return [ExerciseStandardOut.model_validate(s) for s in STANDARDS.values()]


@router.get("/standards/{lift_id}", response_model=ExerciseStandardOut, tags=["Biomechanics"])
def get_standard(lift_id: str) -> ExerciseStandardOut:
    resolved = resolve_ai_lift_id(lift_id)
    return ExerciseStandardOut.model_validate(STANDARDS[resolved])


@router.post("/analyze/series", response_model=AnalyzeSeriesOut, tags=["Biomechanics"])
def analyze_series(payload: AnalyzeSeriesIn) -> AnalyzeSeriesOut:
    """Analyze a numeric angle time-series (NO video ever uploaded)."""
    pairs = [(s.t_sec, s.angle_deg) for s in payload.samples]
    resolved_id, filtered, reps = analyze_angle_series(payload.lift_id, pairs)
    avg_score = round(sum(r.score for r in reps) / len(reps)) if reps else None
    return AnalyzeSeriesOut(
        resolved_lift_id=resolved_id,
        filtered_angles=filtered,
        rep_count=len(reps),
        avg_ai_form_score=avg_score,
        reps=[RepMetricOut.model_validate(r) for r in reps],
    )


@router.get("/logs", response_model=LogSummaryOut, tags=["Workout Logs"])
def list_logs(
    lift: Optional[str] = Query(None),
    source: Optional[str] = Query(None),
    only_flagged: bool = Query(False),
    repo: SqliteLogRepository = Depends(get_log_repo),
) -> LogSummaryOut:
    all_logs = repo.list_logs()
    filtered = repo.list_logs(lift=lift, source=source, only_flagged=only_flagged)
    scored = [r.ai_form_score for r in all_logs if r.ai_form_score is not None]
    flagged = [
        r for r in all_logs
        if (r.ai_form_score is not None and r.ai_form_score < 75) or (r.pain and r.pain != "Không")
    ]
    real_vid = [r for r in all_logs if r.source == "Video"]
    return LogSummaryOut(
        total_sets=len(all_logs),
        avg_ai_form_score=round(sum(scored) / len(scored)) if scored else None,
        flagged_sets=len(flagged),
        real_video_sets=len(real_vid),
        logs=[WorkoutLogOut.model_validate(r) for r in filtered],
    )


@router.post("/logs", response_model=WorkoutLogOut, status_code=201, tags=["Workout Logs"])
def create_log(
    payload: LogCreateIn,
    repo: SqliteLogRepository = Depends(get_log_repo),
) -> WorkoutLogOut:
    if payload.sync_key:
        existing = repo.get_by_sync_key(payload.sync_key)
        if existing:
            return WorkoutLogOut.model_validate(existing)
    entry = WorkoutLog(
        id=str(uuid.uuid4()),
        date=payload.date,
        lift=payload.lift,
        weight_kg=payload.weight_kg,
        rpe=payload.rpe,
        ai_form_score=payload.ai_form_score,
        pain=payload.pain or "Không",
        note=payload.note,
        source=payload.source or "Video",
        role=payload.role,
        rep_count=payload.rep_count,
        avg_rom_deg=payload.avg_rom_deg,
        sync_key=payload.sync_key,
    )
    try:
        saved = repo.create(entry)
    except sqlite3.IntegrityError:
        if payload.sync_key:
            existing = repo.get_by_sync_key(payload.sync_key)
            if existing:
                return WorkoutLogOut.model_validate(existing)
        raise ConflictError("Bản ghi trùng khóa đồng bộ hoặc vi phạm ràng buộc dữ liệu.")
    return WorkoutLogOut.model_validate(saved)


@router.patch("/logs/{log_id}", response_model=WorkoutLogOut, tags=["Workout Logs"])
def patch_log(
    log_id: str,
    payload: LogPatchIn,
    repo: SqliteLogRepository = Depends(get_log_repo),
) -> WorkoutLogOut:
    entry = repo.get_by_id(log_id)
    if not entry:
        raise NotFoundError("Không tìm thấy set tập cần sửa.")
    fields = payload.model_fields_set
    if "weight_kg" in fields and payload.weight_kg is not None:
        entry.weight_kg = payload.weight_kg
    if "rpe" in fields and payload.rpe is not None:
        entry.rpe = payload.rpe
    if "ai_form_score" in fields:
        entry.ai_form_score = payload.ai_form_score
    if "pain" in fields and payload.pain is not None:
        entry.pain = payload.pain or "Không"
    if "note" in fields and payload.note is not None:
        entry.note = payload.note
    return WorkoutLogOut.model_validate(repo.update(entry))


@router.delete("/logs/{log_id}", status_code=204, tags=["Workout Logs"])
def delete_log(
    log_id: str,
    repo: SqliteLogRepository = Depends(get_log_repo),
) -> Response:
    if not repo.delete(log_id):
        raise NotFoundError("Không tìm thấy set tập để xóa.")
    return Response(status_code=204)


@router.get("/logs/export.csv", tags=["Workout Logs"])
def export_logs_csv(
    lift: Optional[str] = Query(None),
    source: Optional[str] = Query(None),
    only_flagged: bool = Query(False),
    repo: SqliteLogRepository = Depends(get_log_repo),
) -> Response:
    rows = repo.list_logs(lift=lift, source=source, only_flagged=only_flagged)
    if not rows:
        raise DomainError("Không có dòng dữ liệu nào khớp bộ lọc để xuất CSV.", code="empty_export", status_code=404)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["date", "lift", "weight_kg", "rpe", "ai_form_score", "pain", "source", "note"])
    for r in rows:
        writer.writerow([
            _csv_safe(r.date),
            _csv_safe(r.lift),
            r.weight_kg,
            r.rpe,
            "" if r.ai_form_score is None else r.ai_form_score,
            _csv_safe(r.pain),
            _csv_safe(r.source),
            _csv_safe(r.note),
        ])
    content = "\ufeff" + buf.getvalue()
    return Response(
        content=content.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="formlab_log.csv"'},
    )


@router.get("/plans/active", response_model=Optional[PlanOut], tags=["Training Plans"])
def get_active_plan(repo: SqlitePlanRepository = Depends(get_plan_repo)) -> Optional[PlanOut]:
    plan = repo.get_active_plan()
    if not plan:
        return None
    return PlanOut(
        id=plan.id,
        owner_id=plan.owner_id,
        title=plan.title,
        goal=plan.goal,
        equipment=plan.equipment,
        pains=plan.pains,
        days=[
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
        ],
        updated_at=plan.updated_at,
    )


@router.put("/plans/active", response_model=PlanOut, tags=["Training Plans"])
def upsert_active_plan(
    payload: PlanUpsertIn,
    repo: SqlitePlanRepository = Depends(get_plan_repo),
) -> PlanOut:
    existing = repo.get_active_plan()
    plan = TrainingPlan(
        id=existing.id if existing else str(uuid.uuid4()),
        owner_id="default",
        title=payload.title,
        goal=payload.goal,
        equipment=payload.equipment,
        pains=payload.pains,
        days=[
            PlanDay(
                day_index=d.day_index,
                focus=d.focus,
                done=False if not d.items else d.done,  # Rest day cannot be marked done
                items=[
                    PlanItem(ex_id=it.ex_id, sets=it.sets, reps=it.reps, weight_kg=it.weight_kg)
                    for it in d.items
                ],
            )
            for d in sorted(payload.days, key=lambda x: x.day_index)
        ],
    )
    saved = repo.upsert_plan(plan)
    return PlanOut(
        id=saved.id,
        owner_id=saved.owner_id,
        title=saved.title,
        goal=saved.goal,
        equipment=saved.equipment,
        pains=saved.pains,
        days=[
            {
                "day_index": d.day_index,
                "focus": d.focus,
                "done": d.done,
                "items": [
                    {"ex_id": it.ex_id, "sets": it.sets, "reps": it.reps, "weight_kg": it.weight_kg}
                    for it in d.items
                ],
            }
            for d in saved.days
        ],
        updated_at=saved.updated_at,
    )


@router.post("/plans/active/days/{day_index}/log-to-journal", response_model=LogDayResultOut, tags=["Training Plans"])
def log_plan_day_to_journal(
    day_index: int,
    payload: Optional[LogDayIn] = None,
    plan_repo: SqlitePlanRepository = Depends(get_plan_repo),
    log_repo: SqliteLogRepository = Depends(get_log_repo),
) -> LogDayResultOut:
    if day_index < 0 or day_index > 6:
        raise DomainError("Chỉ số ngày phải từ 0 (Thứ 2) đến 6 (Chủ nhật).", status_code=422)
    plan = plan_repo.get_active_plan()
    if not plan:
        raise NotFoundError("Chưa có lịch tập đang áp dụng.")
    day = next((d for d in plan.days if d.day_index == day_index), None)
    if not day or not day.items:
        raise DomainError("Ngày nghỉ chưa có bài tập để lưu vào Nhật ký.", code="rest_day", status_code=400)

    today = (payload.date if payload and payload.date else datetime.now(timezone.utc).date().isoformat())
    day_tag = f"Từ lịch {DAY_FULL[day_index]}:"
    if log_repo.has_plan_log_today(date=today, day_tag=day_tag):
        raise ConflictError(f"{DAY_FULL[day_index]} đã được lưu vào Nhật ký ngày {today}.", code="duplicate_plan_log")

    entries: list[WorkoutLog] = []
    total_vol = 0.0
    for it in day.items:
        total_vol += it.sets * _avg_reps(it.reps) * it.weight_kg
        entries.append(WorkoutLog(
            id=str(uuid.uuid4()),
            date=today,
            lift=it.ex_id,
            weight_kg=it.weight_kg,
            rpe=8,
            ai_form_score=None,  # Honest scoring: NEVER invent 88 before an AI scan!
            pain="Không",
            note=f"{day_tag} {it.sets}×{it.reps}",
            source="Lịch tập",
            role="client",
        ))

    day.done = True
    created = log_repo.create_many_and_mark_plan_done(entries, plan)

    return LogDayResultOut(
        day_index=day_index,
        added_count=len(created),
        total_volume_kg=round(total_vol, 1),
        created_logs=[WorkoutLogOut.model_validate(c) for c in created],
    )
