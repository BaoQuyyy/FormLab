"""Decoupled rep quality evaluator & full time-series analysis pipeline."""
from __future__ import annotations

from app.domain.biomechanics.adaptive_rep_counter import AdaptiveRepCounter
from app.domain.biomechanics.one_euro_filter import OneEuroFilter
from app.domain.biomechanics.standards import (
    STANDARDS,
    TEMPO_SLOW_WARN_SEC,
    resolve_ai_lift_id,
)
from app.domain.models import LiftId, RepMetric


def evaluate_rep(lift_id: LiftId, min_angle: float, max_angle: float, duration_sec: float) -> tuple[int, str, str, bool]:
    """Grade one completed rep WITHOUT ever deleting or rejecting the physical rep."""
    std = STANDARDS[lift_id]
    r = std.rep_rule
    is_very_slow = duration_sec > TEMPO_SLOW_WARN_SEC
    rom = max_angle - min_angle

    if r.mode == "max":
        if max_angle >= r.target_min_deg and rom >= r.min_rom_deg:
            score, label, cue = 92, "Đạt chuẩn", "Khóa hông gọn và giữ lưng phẳng tốt."
        elif max_angle >= r.target_min_deg - 15.0:
            score, label, cue = 74, "Thiếu khóa", "Đứng thẳng và siết mông rõ hơn ở đỉnh."
        else:
            score, label, cue = 58, "Chưa đủ biên độ", "Kiểm soát tách tạ và kéo hết biên độ hông."
    else:
        if min_angle <= r.target_max_deg and rom >= r.min_rom_deg:
            score, label, cue = 92, "Đạt chuẩn", "Độ sâu tốt, kiểm soát nhịp đều."
        elif min_angle <= r.target_max_deg + 15.0:
            score, label, cue = 73, "Hơi nông", "Hạ sâu hơn một chút để đủ biên độ chuẩn."
        else:
            score, label, cue = 56, "Chưa sâu", "Giảm nhẹ tạ và tập trung mở đủ biên độ khớp."

    if is_very_slow:
        cue += " (Lưu ý: >10s/rep rất chậm theo Schoenfeld 2015)."
    return score, label, cue, is_very_slow


def analyze_angle_series(lift_raw: str, samples: list[tuple[float, float]]) -> tuple[LiftId, list[float], list[RepMetric]]:
    """Run 1€ Filter -> AdaptiveRepCounter -> evaluate_rep on (t_sec, raw_angle_deg) pairs."""
    lift_id = resolve_ai_lift_id(lift_raw)
    std = STANDARDS[lift_id]
    filt = OneEuroFilter(min_cutoff=1.0, beta=0.007, d_cutoff=1.0)
    counter = AdaptiveRepCounter(
        mode=std.rep_rule.mode,
        min_prominence_deg=max(20.0, std.rep_rule.min_rom_deg * 0.5),
        min_duration_sec=std.rep_rule.min_dur_ms / 1000.0,
        cooldown_sec=std.rep_rule.cooldown_sec,
    )

    filtered: list[float] = []
    reps: list[RepMetric] = []
    for t_sec, raw_ang in samples:
        ang = filt.filter(raw_ang, t_sec)
        filtered.append(round(ang, 2))
        done = counter.update(ang, t_sec)
        if done is not None:
            score, label, cue, is_slow = evaluate_rep(
                lift_id, done.min_angle, done.max_angle, done.duration_sec
            )
            reps.append(
                RepMetric(
                    rep_index=len(reps) + 1,
                    min_angle=done.min_angle,
                    max_angle=done.max_angle,
                    rom_deg=done.rom_deg,
                    duration_sec=done.duration_sec,
                    score=score,
                    label=label,
                    cue=cue,
                    is_very_slow=is_slow,
                )
            )
    return lift_id, filtered, reps
