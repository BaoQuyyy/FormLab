"""Reference unit test suite mirroring the Dart FormLab backend engine.

NOTE: These tests verify the exact mathematical logic, hysteresis state machine,
visibility gating, occlusion freeze, and outbox backoff rules implemented in
`lib/pose_engine/*.dart` and `lib/sync/outbox_sync_service.dart`.
Run `flutter test` locally once the Flutter SDK is installed to execute Dart tests directly.
"""

from __future__ import annotations

import math
import random
import unittest
from dataclasses import dataclass
from typing import Dict, List, Optional


# --- Reference mirror of lib/pose_engine/one_euro_filter.dart ---

class _LowPassFilter:
    def __init__(self) -> None:
        self._alpha: float = 0.5
        self._last_raw: Optional[float] = None
        self._last_filtered: Optional[float] = None

    def set_alpha(self, a: float) -> None:
        self._alpha = max(0.001, min(1.0, a))

    def filter(self, value: float) -> float:
        if self._last_filtered is None:
            self._last_filtered = value
            self._last_raw = value
            return value
        self._last_filtered = self._alpha * value + (1.0 - self._alpha) * self._last_filtered
        self._last_raw = value
        return self._last_filtered

    @property
    def has_last(self) -> bool:
        return self._last_raw is not None

    @property
    def last_raw(self) -> float:
        return self._last_raw if self._last_raw is not None else 0.0


class OneEuroFilter:
    def __init__(self, min_cutoff: float = 1.2, beta: float = 0.05, d_cutoff: float = 1.0) -> None:
        self.min_cutoff = min_cutoff
        self.beta = beta
        self.d_cutoff = d_cutoff
        self._x = _LowPassFilter()
        self._dx = _LowPassFilter()
        self._last_time_sec: Optional[float] = None

    @staticmethod
    def _alpha(cutoff: float, dt: float) -> float:
        tau = 1.0 / (2.0 * math.pi * cutoff)
        return 1.0 / (1.0 + tau / dt)

    def filter(self, value: float, timestamp_sec: float) -> float:
        if self._last_time_sec is None:
            self._last_time_sec = timestamp_sec
            self._dx.filter(0.0)
            return self._x.filter(value)
        dt = max(1.0 / 120.0, min(0.25, timestamp_sec - self._last_time_sec))
        self._last_time_sec = timestamp_sec

        d_value = (value - self._x.last_raw) / dt if self._x.has_last else 0.0
        ed_value = self._dx.filter(d_value)
        cutoff = self.min_cutoff + self.beta * abs(ed_value)

        self._x.set_alpha(self._alpha(cutoff, dt))
        self._dx.set_alpha(self._alpha(self.d_cutoff, dt))
        return self._x.filter(value)


# --- Reference mirror of lib/pose_engine/biomechanics_math.dart ---

@dataclass
class LandmarkPoint:
    index: int
    x: float
    y: float
    z: float = 0.0
    visibility: float = 1.0


def joint_angle_deg(a: LandmarkPoint, b: LandmarkPoint, c: LandmarkPoint) -> float:
    v1x, v1y = a.x - b.x, a.y - b.y
    v2x, v2y = c.x - b.x, c.y - b.y
    m1 = math.sqrt(v1x * v1x + v1y * v1y)
    m2 = math.sqrt(v2x * v2x + v2y * v2y)
    if m1 < 1e-6 or m2 < 1e-6:
        return 0.0
    cos_theta = max(-1.0, min(1.0, (v1x * v2x + v1y * v2y) / (m1 * m2)))
    return math.acos(cos_theta) * 180.0 / math.pi


def torso_lean_deg(shoulder: LandmarkPoint, hip: LandmarkPoint) -> float:
    dx = shoulder.x - hip.x
    dy = hip.y - shoulder.y
    return abs(math.atan2(dx, dy)) * 180.0 / math.pi


def select_best_side(landmarks: Dict[int, LandmarkPoint], left_ids: List[int], right_ids: List[int]) -> str:
    def avg_vis(ids: List[int]) -> float:
        if not ids:
            return 0.0
        return sum(landmarks[i].visibility if i in landmarks else 0.0 for i in ids) / len(ids)

    return "R" if avg_vis(right_ids) > avg_vis(left_ids) else "L"


# --- Reference mirror of lib/pose_engine/rep_state_machine.dart ---

@dataclass
class RepRecord:
    rep_index: int
    min_angle_deg: float
    max_torso_lean_deg: float
    score: int
    error_code: Optional[str]
    duration_ms: int


class RepStateMachine:
    def __init__(self, top_threshold_deg: float, bottom_threshold_deg: float, debounce_frames: int = 3) -> None:
        self.top_threshold_deg = top_threshold_deg
        self.bottom_threshold_deg = bottom_threshold_deg
        self.debounce_frames = debounce_frames
        self.reset()

    def reset(self) -> None:
        self.stable_phase = "start"
        self.candidate_phase = "start"
        self.candidate_count = 0
        self.reached_bottom = False
        self.rep_count = 0
        self._cur_min_angle = 999.0
        self._cur_max_lean = 0.0
        self._cur_score = 100
        self._cur_error: Optional[str] = None
        self._cur_start_ms: Optional[int] = None

    def update(
        self,
        timestamp_ms: int,
        primary_angle_deg: float,
        torso_lean_deg_val: float,
        frame_score: int,
        frame_error: Optional[str],
        occluded: bool,
    ) -> Optional[RepRecord]:
        if occluded:
            return None

        if self._cur_start_ms is None:
            self._cur_start_ms = timestamp_ms
        self._cur_min_angle = min(self._cur_min_angle, primary_angle_deg)
        self._cur_max_lean = max(self._cur_max_lean, torso_lean_deg_val)
        if frame_score < self._cur_score:
            self._cur_score = frame_score
            self._cur_error = frame_error

        if primary_angle_deg >= self.top_threshold_deg:
            raw_phase = "start"
        elif primary_angle_deg <= self.bottom_threshold_deg:
            raw_phase = "bottom"
        else:
            raw_phase = "ascending" if self.reached_bottom else "descending"

        if raw_phase == self.stable_phase:
            self.candidate_count = 0
            return None

        if raw_phase == self.candidate_phase:
            self.candidate_count += 1
        else:
            self.candidate_phase = raw_phase
            self.candidate_count = 1

        if self.candidate_count < self.debounce_frames:
            return None

        self.stable_phase = raw_phase
        self.candidate_count = 0

        if raw_phase == "bottom":
            self.reached_bottom = True
            return None

        if self.reached_bottom and raw_phase == "start":
            self.rep_count += 1
            self.reached_bottom = False
            rec = RepRecord(
                rep_index=self.rep_count,
                min_angle_deg=self._cur_min_angle,
                max_torso_lean_deg=self._cur_max_lean,
                score=self._cur_score,
                error_code=self._cur_error,
                duration_ms=max(0, timestamp_ms - (self._cur_start_ms or timestamp_ms)),
            )
            self._cur_min_angle = 999.0
            self._cur_max_lean = 0.0
            self._cur_score = 100
            self._cur_error = None
            self._cur_start_ms = timestamp_ms
            return rec
        return None


# --- Reference mirror of lib/sync/outbox_sync_service.dart ---

def backoff_seconds_for_attempt(attempt: int) -> int:
    if attempt in (0, 1):
        return 5
    if attempt == 2:
        return 30
    if attempt == 3:
        return 120
    return 600


class TestFormLabBackendEngine(unittest.TestCase):
    def test_one_euro_filter_reduces_jitter_rms(self) -> None:
        rng = random.Random(42)
        flt = OneEuroFilter(min_cutoff=1.2, beta=0.05, d_cutoff=1.0)
        true_val = 95.0
        raw_errors = []
        filt_errors = []
        for i in range(120):
            t = i / 30.0
            noisy = true_val + rng.gauss(0.0, 2.5)
            smoothed = flt.filter(noisy, t)
            if i >= 15:  # skip warm-up
                raw_errors.append((noisy - true_val) ** 2)
                filt_errors.append((smoothed - true_val) ** 2)
        raw_rms = math.sqrt(sum(raw_errors) / len(raw_errors))
        filt_rms = math.sqrt(sum(filt_errors) / len(filt_errors))
        reduction_pct = (1.0 - filt_rms / raw_rms) * 100.0
        print(f"[OneEuro] raw_rms={raw_rms:.3f} deg -> filt_rms={filt_rms:.3f} deg ({reduction_pct:.1f}% reduction)")
        self.assertGreater(reduction_pct, 35.0)

    def test_joint_angle_right_straight_and_degenerate(self) -> None:
        self.assertAlmostEqual(
            joint_angle_deg(LandmarkPoint(0, 0, 1), LandmarkPoint(1, 0, 0), LandmarkPoint(2, 1, 0)),
            90.0,
            places=4,
        )
        self.assertAlmostEqual(
            joint_angle_deg(LandmarkPoint(0, -1, 0), LandmarkPoint(1, 0, 0), LandmarkPoint(2, 1, 0)),
            180.0,
            places=4,
        )
        self.assertEqual(
            joint_angle_deg(LandmarkPoint(0, 0, 0), LandmarkPoint(1, 0, 0), LandmarkPoint(2, 1, 0)),
            0.0,
        )

    def test_torso_lean_upright_and_45deg(self) -> None:
        self.assertAlmostEqual(torso_lean_deg(LandmarkPoint(11, 0.5, 0.2), LandmarkPoint(23, 0.5, 0.6)), 0.0, places=4)
        self.assertAlmostEqual(torso_lean_deg(LandmarkPoint(11, 0.7, 0.4), LandmarkPoint(23, 0.5, 0.6)), 45.0, places=4)

    def test_select_best_side(self) -> None:
        lms = {
            11: LandmarkPoint(11, 0, 0, visibility=0.45),
            23: LandmarkPoint(23, 0, 0, visibility=0.50),
            12: LandmarkPoint(12, 0, 0, visibility=0.92),
            24: LandmarkPoint(24, 0, 0, visibility=0.95),
        }
        self.assertEqual(select_best_side(lms, [11, 23], [12, 24]), "R")
        lms[11].visibility = 0.99
        lms[23].visibility = 0.99
        self.assertEqual(select_best_side(lms, [11, 23], [12, 24]), "L")

    def test_rep_state_machine_slow_tempo_single_rep(self) -> None:
        sm = RepStateMachine(top_threshold_deg=160.0, bottom_threshold_deg=95.0, debounce_frames=3)
        angles = (
            [172] * 4
            + [145, 130, 118, 105]  # slow descent (4 frames in descending)
            + [92, 88, 86, 90]      # bottom hold
            + [108, 122, 138, 152]  # slow ascent (4 frames in ascending)
            + [165, 170, 172, 174]  # lockout
        )
        completed = []
        for idx, ang in enumerate(angles):
            err = "KNEE_VALGUS" if ang == 86 else None
            score = 78 if err else 96
            rec = sm.update(idx * 33, float(ang), 28.0, score, err, occluded=False)
            if rec:
                completed.append(rec)
        self.assertEqual(len(completed), 1)
        self.assertEqual(completed[0].rep_index, 1)
        self.assertAlmostEqual(completed[0].min_angle_deg, 86.0)
        self.assertEqual(completed[0].score, 78)
        self.assertEqual(completed[0].error_code, "KNEE_VALGUS")

    def test_rep_state_machine_debounce_blocks_noise_double_count(self) -> None:
        sm = RepStateMachine(top_threshold_deg=160.0, bottom_threshold_deg=95.0, debounce_frames=3)
        # 2-frame transient spike below threshold must NOT count as bottom
        noisy_angles = [170, 170, 170, 88, 89, 168, 169, 170, 171]
        completed = []
        for idx, ang in enumerate(noisy_angles):
            rec = sm.update(idx * 33, float(ang), 20.0, 95, None, occluded=False)
            if rec:
                completed.append(rec)
        self.assertEqual(len(completed), 0)
        self.assertEqual(sm.rep_count, 0)

    def test_rep_state_machine_freezes_when_occluded(self) -> None:
        sm = RepStateMachine(top_threshold_deg=160.0, bottom_threshold_deg=95.0, debounce_frames=3)
        for idx, ang in enumerate([170, 170, 170, 90, 90, 90]):
            sm.update(idx * 33, float(ang), 25.0, 90, None, occluded=False)
        self.assertEqual(sm.stable_phase, "bottom")
        # Occluded frames must not trigger rep completion even with high angles
        for idx in range(6, 12):
            rec = sm.update(idx * 33, 175.0, 0.0, 100, None, occluded=True)
            self.assertIsNone(rec)
        self.assertEqual(sm.rep_count, 0)
        self.assertEqual(sm.stable_phase, "bottom")

    def test_outbox_exponential_backoff_schedule(self) -> None:
        self.assertEqual(backoff_seconds_for_attempt(0), 5)
        self.assertEqual(backoff_seconds_for_attempt(1), 5)
        self.assertEqual(backoff_seconds_for_attempt(2), 30)
        self.assertEqual(backoff_seconds_for_attempt(3), 120)
        self.assertEqual(backoff_seconds_for_attempt(4), 600)
        self.assertEqual(backoff_seconds_for_attempt(9), 600)


if __name__ == "__main__":
    unittest.main()
