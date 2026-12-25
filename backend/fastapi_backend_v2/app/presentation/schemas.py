"""Strict Pydantic v2 input/output schemas (separated cleanly per layer)."""
from __future__ import annotations

import math
from datetime import date as _date
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class BaseInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class BaseOutput(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Standards ---
class ScienceRefOut(BaseOutput):
    title: str
    measured: str
    hysteresis_note: str
    citations: list[str]
    url: str
    is_angle_heuristic: bool


class RepRuleOut(BaseOutput):
    mode: Literal["min", "max"]
    down_deg: float
    up_deg: float
    target_min_deg: float
    target_max_deg: float
    min_rom_deg: float
    min_dur_ms: int
    opt_max_dur_ms: int
    slow_warn_ms: int
    cooldown_sec: float


class ExerciseStandardOut(BaseOutput):
    id: str
    name: str
    short: str
    joint_label: str
    required_joints: list[str]
    upper_body: bool
    rep_rule: RepRuleOut
    science: ScienceRefOut


# --- Biomechanics Analysis ---
class AngleSampleIn(BaseInput):
    t_sec: float = Field(..., ge=0.0, allow_inf_nan=False)
    angle_deg: float = Field(..., ge=0.0, le=220.0, allow_inf_nan=False)


class AnalyzeSeriesIn(BaseInput):
    lift_id: str = Field(..., min_length=1, max_length=64)
    samples: list[AngleSampleIn] = Field(..., min_length=2, max_length=20000)

    @model_validator(mode="after")
    def check_monotonic_timestamps(self) -> "AnalyzeSeriesIn":
        prev = -1.0
        for s in self.samples:
            if not math.isfinite(s.t_sec) or not math.isfinite(s.angle_deg):
                raise ValueError("Timestamps and angles must be finite numbers.")
            if s.t_sec < prev:
                raise ValueError("Timestamps (t_sec) must be non-decreasing.")
            prev = s.t_sec
        return self


class RepMetricOut(BaseOutput):
    rep_index: int
    min_angle: float
    max_angle: float
    rom_deg: float
    duration_sec: float
    score: int
    label: str
    cue: str
    is_very_slow: bool


class AnalyzeSeriesOut(BaseOutput):
    resolved_lift_id: str
    filter_name: str = "1€ Filter (Casiez et al., ACM CHI 2012)"
    filtered_angles: list[float]
    rep_count: int
    avg_ai_form_score: Optional[int]
    reps: list[RepMetricOut]


# --- Workout Logs ---
class LogCreateIn(BaseInput):
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    lift: str = Field(..., min_length=1, max_length=80)
    weight_kg: float = Field(0.0, ge=0.0, le=400.0, allow_inf_nan=False)
    rpe: int = Field(8, ge=1, le=10)
    ai_form_score: Optional[int] = Field(None, ge=0, le=100)
    pain: str = Field("Không", max_length=40)
    note: str = Field("", max_length=300)
    source: str = Field("Video", max_length=30)
    role: Literal["client", "pt"] = "client"
    rep_count: Optional[int] = Field(None, ge=0, le=500)
    avg_rom_deg: Optional[float] = Field(None, ge=0.0, le=220.0, allow_inf_nan=False)
    sync_key: Optional[str] = Field(None, max_length=120)

    @field_validator("date")
    @classmethod
    def check_real_date(cls, v: str) -> str:
        _date.fromisoformat(v)
        return v


class LogPatchIn(BaseInput):
    weight_kg: Optional[float] = Field(None, ge=0.0, le=400.0)
    rpe: Optional[int] = Field(None, ge=1, le=10)
    ai_form_score: Optional[int] = Field(None, ge=0, le=100)
    pain: Optional[str] = Field(None, max_length=40)
    note: Optional[str] = Field(None, max_length=300)


class WorkoutLogOut(BaseOutput):
    id: str
    date: str
    lift: str
    weight_kg: float
    rpe: int
    ai_form_score: Optional[int]
    pain: str
    note: str
    source: str
    role: str
    rep_count: Optional[int]
    avg_rom_deg: Optional[float]
    sync_key: Optional[str]
    created_at: str


class LogSummaryOut(BaseOutput):
    total_sets: int
    avg_ai_form_score: Optional[int]
    flagged_sets: int
    real_video_sets: int
    logs: list[WorkoutLogOut]


# --- 7-Day Training Plan ---
class PlanItemIn(BaseInput):
    ex_id: str = Field(..., min_length=1, max_length=80)
    sets: int = Field(..., ge=1, le=10)
    reps: str = Field("8–12", min_length=1, max_length=20)
    weight_kg: float = Field(0.0, ge=0.0, le=400.0)


class PlanDayIn(BaseInput):
    day_index: int = Field(..., ge=0, le=6)
    focus: str = Field("Nghỉ", max_length=60)
    done: bool = False
    items: list[PlanItemIn] = Field(default_factory=list)


class PlanUpsertIn(BaseInput):
    title: str = Field(..., min_length=1, max_length=100)
    goal: str = Field("hypertrophy", max_length=40)
    equipment: str = Field("gym", max_length=40)
    pains: list[str] = Field(default_factory=list)
    days: list[PlanDayIn] = Field(..., min_length=7, max_length=7)

    @model_validator(mode="after")
    def check_unique_week_days(self) -> "PlanUpsertIn":
        indices = {d.day_index for d in self.days}
        if indices != {0, 1, 2, 3, 4, 5, 6}:
            raise ValueError("days must contain each day_index from 0 to 6 exactly once.")
        return self


class PlanOut(BaseOutput):
    id: str
    owner_id: str
    title: str
    goal: str
    equipment: str
    pains: list[str]
    days: list[PlanDayIn]
    updated_at: str


class LogDayIn(BaseInput):
    date: Optional[str] = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")

    @field_validator("date")
    @classmethod
    def check_real_date(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            _date.fromisoformat(v)
        return v


class LogDayResultOut(BaseOutput):
    day_index: int
    added_count: int
    total_volume_kg: float
    ai_form_score_policy: str = "null (honest — never fabricated before AI scan)"
    created_logs: list[WorkoutLogOut]
