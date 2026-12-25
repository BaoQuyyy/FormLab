"""Framework-free domain entities for FormLab."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal, Optional

LiftId = Literal["squat", "deadlift", "bench", "lat"]
Role = Literal["client", "pt"]
LogSource = Literal["Mẫu", "Video", "Live", "Lịch tập", "PT"]


@dataclass(frozen=True)
class ScienceReference:
    title: str
    measured: str
    hysteresis_note: str
    citations: tuple[str, ...]
    url: str
    is_angle_heuristic: bool = False


@dataclass(frozen=True)
class RepRule:
    mode: Literal["min", "max"]  # "min" = start extended -> dip -> extend; "max" = hinge -> lockout -> lower
    down_deg: float
    up_deg: float
    target_min_deg: float
    target_max_deg: float
    min_rom_deg: float
    min_dur_ms: int = 500        # Schoenfeld et al., 2015 floor (0.5 s)
    opt_max_dur_ms: int = 8000   # Schoenfeld et al., 2015 optimal upper bound (8.0 s)
    slow_warn_ms: int = 10000    # Schoenfeld et al., 2015 very slow warning (>10 s)
    cooldown_sec: float = 0.35


@dataclass(frozen=True)
class ExerciseStandard:
    id: LiftId
    name: str
    short: str
    joint_label: str
    required_joints: tuple[str, ...]
    upper_body: bool
    rep_rule: RepRule
    science: ScienceReference


@dataclass(frozen=True)
class RepMetric:
    rep_index: int
    min_angle: float
    max_angle: float
    rom_deg: float
    duration_sec: float
    score: int
    label: str
    cue: str
    is_very_slow: bool = False


@dataclass
class WorkoutLog:
    id: str
    date: str                     # YYYY-MM-DD
    lift: str
    weight_kg: float
    rpe: int
    ai_form_score: Optional[int]  # None when NEVER analyzed by AI (honest scoring!)
    pain: str = "Không"
    note: str = ""
    source: str = "Video"
    role: str = "client"
    rep_count: Optional[int] = None
    avg_rom_deg: Optional[float] = None
    sync_key: Optional[str] = None
    created_at: str = ""


@dataclass
class PlanItem:
    ex_id: str
    sets: int
    reps: str
    weight_kg: float = 0.0


@dataclass
class PlanDay:
    day_index: int                # 0..6 (Thứ 2..CN)
    focus: str = "Nghỉ"
    done: bool = False
    items: list[PlanItem] = field(default_factory=list)


@dataclass
class TrainingPlan:
    id: str
    owner_id: str
    title: str
    goal: str
    equipment: str
    pains: list[str]
    days: list[PlanDay]
    updated_at: str = ""
