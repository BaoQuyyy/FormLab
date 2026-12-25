"""Peer-reviewed biomechanics standards (PMC / PubMed) — single source of truth.

Every threshold clearly distinguishes measured peer-reviewed literature ranges
from hysteresis engineering margins and relative heuristics.
"""
from __future__ import annotations

from app.domain.models import ExerciseStandard, LiftId, RepRule, ScienceReference

# Schoenfeld et al., 2015 (Sports Medicine, PubMed 25601394)
TEMPO_MIN_SEC = 0.5
TEMPO_OPT_MAX_SEC = 8.0
TEMPO_SLOW_WARN_SEC = 10.0

STANDARDS: dict[LiftId, ExerciseStandard] = {
    "squat": ExerciseStandard(
        id="squat",
        name="Barbell Back Squat",
        short="Squat",
        joint_label="Góc gối trong (180° = thẳng)",
        required_joints=("hip", "knee", "ankle"),
        upper_body=False,
        rep_rule=RepRule(
            mode="min",
            down_deg=100.0,
            up_deg=155.0,
            target_min_deg=60.0,
            target_max_deg=100.0,
            min_rom_deg=50.0,
        ),
        science=ScienceReference(
            title="Back Squat — góc gối trong",
            measured="Quarter 110–140° · Half 80–100° · Parallel 60–70° · Deep 25° (−59% lực nén gối).",
            hysteresis_note="Đáy ≤ 100° (ranh giới Half/Parallel), đứng dậy ≥ 155° (biên trễ chống nhiễu).",
            citations=("PMC10143703 (2023)", "PMC10987311 (2024)", "PubMed 25601394 (2015)"),
            url="https://pmc.ncbi.nlm.nih.gov/articles/PMC10143703/",
            is_angle_heuristic=False,
        ),
    ),
    "deadlift": ExerciseStandard(
        id="deadlift",
        name="Barbell Deadlift",
        short="Deadlift",
        joint_label="Góc hông",
        required_joints=("shoulder", "hip", "knee"),
        upper_body=False,
        rep_rule=RepRule(
            mode="max",
            down_deg=115.0,
            up_deg=155.0,
            target_min_deg=155.0,
            target_max_deg=185.0,
            min_rom_deg=38.0,  # Grounded in 38.3 ± 6.1° CDL phase 1 hip sagittal ROM
        ),
        science=ScienceReference(
            title="Deadlift — ROM hông & khóa đỉnh",
            measured="ROM hông pha kéo 1: 38.3 ± 6.1° · ROM gối: 33.4 ± 6.9° · Khóa thân ~144–155°.",
            hysteresis_note="min ROM 38° bám sát trung bình y văn; hạ ≤ 115° ↔ khóa ≥ 155°.",
            citations=("PMC12148905 (2025)", "PMC9282110 (2022)", "PubMed 25601394 (2015)"),
            url="https://pmc.ncbi.nlm.nih.gov/articles/PMC12148905/",
            is_angle_heuristic=False,
        ),
    ),
    "bench": ExerciseStandard(
        id="bench",
        name="Barbell Bench Press",
        short="Bench Press",
        joint_label="Góc khuỷu",
        required_joints=("shoulder", "elbow", "wrist"),
        upper_body=True,
        rep_rule=RepRule(
            mode="min",
            down_deg=95.0,
            up_deg=150.0,
            target_min_deg=75.0,
            target_max_deg=95.0,
            min_rom_deg=50.0,
        ),
        science=ScienceReference(
            title="Bench Press — góc khuỷu chạm ngực",
            measured="Tay rộng chuẩn 165–200% BAD → khuỷu ≈ 90° chạm ngực. ≥ 200% BAD tăng rủi ro vai.",
            hysteresis_note="Đáy ≤ 95° (vào vùng ~90°), khóa tay ≥ 150° (biên trễ kỹ thuật).",
            citations=("PMC5968970 (2017)", "PubMed 25601394 (2015)"),
            url="https://pmc.ncbi.nlm.nih.gov/articles/PMC5968970/",
            is_angle_heuristic=False,
        ),
    ),
    "lat": ExerciseStandard(
        id="lat",
        name="Lat Pulldown",
        short="Lat Pulldown",
        joint_label="Góc khuỷu",
        required_joints=("shoulder", "elbow", "wrist"),
        upper_body=True,
        rep_rule=RepRule(
            mode="min",
            down_deg=95.0,
            up_deg=140.0,
            target_min_deg=45.0,
            target_max_deg=85.0,
            min_rom_deg=40.0,
        ),
        science=ScienceReference(
            title="Lat Pulldown — giới hạn y văn",
            measured="Y văn tập trung độ rộng tay (1.0–1.5× BAD), ngả lưng 30° (EMG vai sau p=0.011), góc tham chiếu 120°.",
            hysteresis_note="Chưa có 1 góc khuỷu đỉnh cố định duy nhất — 95°↔140° là ngưỡng tương đối theo biên độ cá nhân.",
            citations=("PMC12452428 (2025)", "PMC11667758 (2024)", "PubMed 25601394 (2015)"),
            url="https://pmc.ncbi.nlm.nih.gov/articles/PMC12452428/",
            is_angle_heuristic=True,
        ),
    ),
}


def resolve_ai_lift_id(raw_id: str) -> LiftId:
    """Normalize exercise aliases (e.g. 'barbell-back-squat') to one of 4 supported AI lifts."""
    s = (raw_id or "").lower().strip()
    if s in STANDARDS:
        return s  # type: ignore[return-value]
    if "deadlift" in s or "rdl" in s or "hinge" in s:
        return "deadlift"
    if "bench" in s or "press" in s or "push" in s:
        return "bench"
    if "lat" in s or "pull" in s or "row" in s:
        return "lat"
    return "squat"
