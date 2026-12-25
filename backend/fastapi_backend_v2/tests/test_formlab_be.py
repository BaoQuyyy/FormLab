"""Comprehensive unit + API integration tests for FormLab Backend v2."""
from __future__ import annotations

import math
import os
import tempfile
import unittest

from fastapi.testclient import TestClient

from app.domain.biomechanics.adaptive_rep_counter import AdaptiveRepCounter
from app.domain.biomechanics.one_euro_filter import OneEuroFilter
from app.domain.biomechanics.standards import resolve_ai_lift_id
from app.main import create_app


class TestBiomechanicsCore(unittest.TestCase):
    def test_one_euro_filter_damps_68fps_jitter(self) -> None:
        f = OneEuroFilter(min_cutoff=1.0, beta=0.007, d_cutoff=1.0)
        outs = [f.filter(160.0 + (4.0 if i % 2 == 0 else -4.0), i / 68.0) for i in range(68)]
        max_err = max(abs(v - 160.0) for v in outs[10:])
        self.assertLess(max_err, 1.5)

    def test_adaptive_rep_counter_counts_squat_and_deadlift(self) -> None:
        sq = AdaptiveRepCounter(mode="min", min_prominence_deg=25.0, min_duration_sec=0.5)
        reps = 0
        # 3 simulated squat reps (170 -> 85 -> 170) at 25 fps, 3s/rep
        for i in range(25 * 9):
            t = i / 25.0
            phase = (t % 3.0) / 3.0
            ang = 170.0 - 85.0 * math.sin(math.pi * phase)
            if sq.update(ang, t) is not None:
                reps += 1
        self.assertEqual(reps, 3)

        dl = AdaptiveRepCounter(mode="max", min_prominence_deg=20.0, min_duration_sec=0.5)
        dl_reps = 0
        for i in range(25 * 6):
            t = i / 25.0
            phase = (t % 3.0) / 3.0
            ang = 95.0 + 75.0 * math.sin(math.pi * phase)
            if dl.update(ang, t) is not None:
                dl_reps += 1
        self.assertEqual(dl_reps, 2)

    def test_resolve_ai_lift_id(self) -> None:
        self.assertEqual(resolve_ai_lift_id("barbell-bench-press"), "bench")
        self.assertEqual(resolve_ai_lift_id("romanian-deadlift"), "deadlift")
        self.assertEqual(resolve_ai_lift_id("wide-lat-pulldown"), "lat")
        self.assertEqual(resolve_ai_lift_id("goblet-squat"), "squat")


class TestApiIntegration(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self._tmp.name, "test_formlab.db")
        self.client_ctx = TestClient(create_app(db_path=self.db_path))
        self.client = self.client_ctx.__enter__()

    def tearDown(self) -> None:
        self.client_ctx.__exit__(None, None, None)
        self._tmp.cleanup()

    def test_health_and_standards(self) -> None:
        r = self.client.get("/api/v1/health")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["status"], "ok")

        stds = self.client.get("/api/v1/standards")
        self.assertEqual(stds.status_code, 200)
        by_id = {x["id"]: x for x in stds.json()}
        self.assertEqual(set(by_id.keys()), {"squat", "deadlift", "bench", "lat"})
        self.assertTrue(by_id["lat"]["science"]["is_angle_heuristic"])
        self.assertFalse(by_id["squat"]["science"]["is_angle_heuristic"])

    def test_analyze_series_endpoint(self) -> None:
        samples = [
            {"t_sec": round(i / 25.0, 3), "angle_deg": round(170.0 - 88.0 * math.sin(math.pi * ((i / 25.0) % 3.0) / 3.0), 2)}
            for i in range(25 * 6)
        ]
        r = self.client.post("/api/v1/analyze/series", json={"lift_id": "squat", "samples": samples})
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertEqual(data["resolved_lift_id"], "squat")
        self.assertEqual(data["rep_count"], 2)
        self.assertGreaterEqual(data["avg_ai_form_score"], 85)

    def test_logs_crud_idempotency_filter_and_csv(self) -> None:
        # Empty CSV returns 404 clean error
        self.assertEqual(self.client.get("/api/v1/logs/export.csv").status_code, 404)

        # Idempotent create via sync_key
        p1 = {
            "date": "2026-12-24", "lift": "Squat", "weight_kg": 80, "rpe": 8,
            "ai_form_score": 92, "pain": "Không", "note": "=SUM(A1:A2)", "source": "Video", "sync_key": "k-1",
        }
        r1 = self.client.post("/api/v1/logs", json=p1)
        r2 = self.client.post("/api/v1/logs", json=p1)
        self.assertEqual(r1.status_code, 201)
        self.assertEqual(r1.json()["id"], r2.json()["id"])

        # Add low score flagged set
        self.client.post("/api/v1/logs", json={
            "date": "2026-12-24", "lift": "Deadlift", "weight_kg": 100, "rpe": 9,
            "ai_form_score": 55, "pain": "Lưng dưới", "note": "Hông lên sớm", "source": "Video",
        })

        # Flagged filter
        fl = self.client.get("/api/v1/logs?only_flagged=true").json()
        self.assertEqual(len(fl["logs"]), 1)
        self.assertEqual(fl["logs"][0]["lift"], "Deadlift")
        self.assertEqual(fl["avg_ai_form_score"], 74)  # round((92+55)/2)

        # CSV honors filter + BOM + formula injection escape
        csv_res = self.client.get("/api/v1/logs/export.csv?lift=Squat")
        self.assertEqual(csv_res.status_code, 200)
        text = csv_res.content.decode("utf-8")
        self.assertTrue(text.startswith("\ufeff"))
        self.assertIn("'=SUM(A1:A2)", text)
        self.assertNotIn("Deadlift", text)

        # Patch & delete
        lid = r1.json()["id"]
        pr = self.client.patch(f"/api/v1/logs/{lid}", json={"weight_kg": 85, "note": "Đã tăng tạ"})
        self.assertEqual(pr.status_code, 200)
        self.assertEqual(pr.json()["weight_kg"], 85.0)
        self.assertEqual(self.client.delete(f"/api/v1/logs/{lid}").status_code, 204)
        self.assertEqual(self.client.delete(f"/api/v1/logs/{lid}").status_code, 404)

    def test_plan_upsert_rest_day_guard_honest_score_and_duplicate_guard(self) -> None:
        days = [
            {"day_index": 0, "focus": "Legs", "done": False, "items": [{"ex_id": "squat", "sets": 4, "reps": "8-10", "weight_kg": 80}]},
            {"day_index": 1, "focus": "Nghỉ", "done": True, "items": []},  # should auto-reset done=False
            {"day_index": 2, "focus": "Push", "done": False, "items": [{"ex_id": "bench", "sets": 4, "reps": "8", "weight_kg": 60}]},
            {"day_index": 3, "focus": "Nghỉ", "done": False, "items": []},
            {"day_index": 4, "focus": "Pull", "done": False, "items": [{"ex_id": "lat", "sets": 4, "reps": "10", "weight_kg": 50}]},
            {"day_index": 5, "focus": "Nghỉ", "done": False, "items": []},
            {"day_index": 6, "focus": "Nghỉ", "done": False, "items": []},
        ]
        up = self.client.put("/api/v1/plans/active", json={"title": "Upper/Lower", "goal": "hypertrophy", "equipment": "gym", "pains": [], "days": days})
        self.assertEqual(up.status_code, 200)
        self.assertFalse(up.json()["days"][1]["done"])  # rest day guard

        # Rest day cannot be logged to journal
        self.assertEqual(self.client.post("/api/v1/plans/active/days/1/log-to-journal").status_code, 400)

        # Log Monday -> honest ai_form_score is None!
        lg = self.client.post("/api/v1/plans/active/days/0/log-to-journal")
        self.assertEqual(lg.status_code, 200)
        self.assertEqual(lg.json()["added_count"], 1)
        self.assertIsNone(lg.json()["created_logs"][0]["ai_form_score"])
        self.assertEqual(lg.json()["total_volume_kg"], 4 * 9 * 80)

        # Duplicate same-day guard returns 409 Conflict
        dup = self.client.post("/api/v1/plans/active/days/0/log-to-journal")
        self.assertEqual(dup.status_code, 409)

        # AI score average must remain None (NOT polluted by planned workout!)
        summary = self.client.get("/api/v1/logs").json()
        self.assertEqual(summary["total_sets"], 1)
        self.assertIsNone(summary["avg_ai_form_score"])



    def test_qc_validation_guards_be_v2(self):
        # 1. Invalid calendar date rejected with 422
        r_bad_date = self.client.post("/api/v1/logs", json={
            "date": "2026-99-99", "lift": "Squat", "weight_kg": 60, "rpe": 8
        })
        self.assertEqual(r_bad_date.status_code, 422)

        # 2. Non-monotonic timestamps in analyze/series rejected with 422
        r_bad_ts = self.client.post("/api/v1/analyze/series", json={
            "lift_id": "squat",
            "samples": [{"t_sec": 1.0, "angle_deg": 160}, {"t_sec": 0.5, "angle_deg": 120}]
        })
        self.assertEqual(r_bad_ts.status_code, 422)

        # 3. Duplicate day_index in PUT /plans/active rejected with 422
        dup_days = [{"day_index": 0, "focus": "Push", "done": False, "items": []} for _ in range(7)]
        r_dup_plan = self.client.put("/api/v1/plans/active", json={
            "title": "Bad Plan", "goal": "hypertrophy", "equipment": "gym", "pains": [], "days": dup_days
        })
        self.assertEqual(r_dup_plan.status_code, 422)

        # 4. Local date honored in log-to-journal & duplicate blocked per that date
        good_days = [
            {"day_index": i, "focus": "Push" if i == 0 else "Nghỉ", "done": False,
             "items": [{"ex_id": "bench", "sets": 3, "reps": "8-10", "weight_kg": 60}] if i == 0 else []}
            for i in range(7)
        ]
        self.assertEqual(self.client.put("/api/v1/plans/active", json={
            "title": "Valid Plan", "goal": "hypertrophy", "equipment": "gym", "pains": [], "days": good_days
        }).status_code, 200)
        r_log_day = self.client.post("/api/v1/plans/active/days/0/log-to-journal", json={"date": "2026-12-24"})
        self.assertEqual(r_log_day.status_code, 200)
        self.assertEqual(r_log_day.json()["created_logs"][0]["date"], "2026-12-24")
        self.assertIsNone(r_log_day.json()["created_logs"][0]["ai_form_score"])
        r_log_dup = self.client.post("/api/v1/plans/active/days/0/log-to-journal", json={"date": "2026-12-24"})
        self.assertEqual(r_log_dup.status_code, 409)

        # 5. CSV formula injection escaped & empty filter returns 404
        self.client.post("/api/v1/logs", json={
            "date": "2026-12-24", "lift": "Squat", "weight_kg": 80, "rpe": 8, "note": "=CMD|' /C calc'!A0"
        })
        r_csv = self.client.get("/api/v1/logs/export.csv?lift=Squat")
        self.assertEqual(r_csv.status_code, 200)
        self.assertIn("'=CMD", r_csv.text)
        r_csv_empty = self.client.get("/api/v1/logs/export.csv?lift=NoSuchLift")
        self.assertEqual(r_csv_empty.status_code, 404)


if __name__ == "__main__":
    unittest.main()
