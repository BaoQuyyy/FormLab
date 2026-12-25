"""Adaptive Peak/Valley Reversal Rep Counter (ZERO deadlock, decoupled from grading).

Grounded in:
- Adaptive prominence cycle detection (does not lock out valid reps with rigid angle gates).
- Schoenfeld et al., 2015 tempo floor (0.5 s minimum valid rep duration).
- Explicit had_valid_start guard and cooldown (0.35 s) to prevent double counts.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Optional

from app.domain.biomechanics.standards import TEMPO_MIN_SEC


@dataclass(frozen=True)
class CompletedCycle:
    min_angle: float
    max_angle: float
    rom_deg: float
    duration_sec: float


class AdaptiveRepCounter:
    def __init__(
        self,
        mode: Literal["min", "max"] = "min",
        *,
        min_prominence_deg: float = 22.0,
        min_duration_sec: float = TEMPO_MIN_SEC,
        cooldown_sec: float = 0.35,
    ):
        self.mode = mode
        self.min_prominence_deg = float(min_prominence_deg)
        self.min_duration_sec = float(min_duration_sec)
        self.cooldown_sec = float(cooldown_sec)
        self.reset()

    def reset(self) -> None:
        self.phase: Literal["ready", "active"] = "ready"
        self.extreme: Optional[float] = None
        self.rep_start_t: float = -1.0
        self.rep_min: float = 999.0
        self.rep_max: float = -999.0
        self.last_rep_t: float = -999.0
        self.had_valid_start: bool = False

    def update(self, angle_deg: float, t_sec: float) -> Optional[CompletedCycle]:
        a = float(angle_deg)
        t = float(t_sec)
        if self.extreme is None:
            self.extreme = a
            self.rep_min = a
            self.rep_max = a
            self.rep_start_t = t
            return None

        if self.mode == "min":
            # Extended -> descend (valley) -> ascend back near top
            if self.phase == "ready":
                if a > self.extreme:
                    self.extreme = a
                elif (self.extreme - a) >= self.min_prominence_deg:
                    self.phase = "active"
                    self.had_valid_start = True
                    self.rep_start_t = t
                    self.rep_max = self.extreme
                    self.rep_min = a
                    self.extreme = a
            else:
                if a < self.rep_min:
                    self.rep_min = a
                    self.extreme = a
                elif a > self.rep_max:
                    self.rep_max = a
                if (a - self.rep_min) >= self.min_prominence_deg:
                    dur = t - self.rep_start_t
                    rom = self.rep_max - self.rep_min
                    if (
                        self.had_valid_start
                        and self.rep_start_t >= 0.0
                        and dur >= self.min_duration_sec
                        and (t - self.last_rep_t) >= self.cooldown_sec
                    ):
                        cycle = CompletedCycle(
                            min_angle=round(self.rep_min, 1),
                            max_angle=round(self.rep_max, 1),
                            rom_deg=round(rom, 1),
                            duration_sec=round(dur, 2),
                        )
                        self.last_rep_t = t
                        self.phase = "ready"
                        self.extreme = a
                        self.had_valid_start = False
                        return cycle
                    self.phase = "ready"
                    self.extreme = a
                    self.had_valid_start = False
        else:
            # Deadlift ("max"): hinged -> ascend (lockout peak) -> descend back down
            if self.phase == "ready":
                if a < self.extreme:
                    self.extreme = a
                elif (a - self.extreme) >= self.min_prominence_deg:
                    self.phase = "active"
                    self.had_valid_start = True
                    self.rep_start_t = t
                    self.rep_min = self.extreme
                    self.rep_max = a
                    self.extreme = a
            else:
                if a > self.rep_max:
                    self.rep_max = a
                    self.extreme = a
                elif a < self.rep_min:
                    self.rep_min = a
                if (self.rep_max - a) >= self.min_prominence_deg:
                    dur = t - self.rep_start_t
                    rom = self.rep_max - self.rep_min
                    if (
                        self.had_valid_start
                        and self.rep_start_t >= 0.0
                        and dur >= self.min_duration_sec
                        and (t - self.last_rep_t) >= self.cooldown_sec
                    ):
                        cycle = CompletedCycle(
                            min_angle=round(self.rep_min, 1),
                            max_angle=round(self.rep_max, 1),
                            rom_deg=round(rom, 1),
                            duration_sec=round(dur, 2),
                        )
                        self.last_rep_t = t
                        self.phase = "ready"
                        self.extreme = a
                        self.had_valid_start = False
                        return cycle
                    self.phase = "ready"
                    self.extreme = a
                    self.had_valid_start = False

        return None
