import assert from 'node:assert/strict';
import { OneEuroFilter } from '../src/shared/filters/one-euro-filter.js';
import { ang3 } from '../src/shared/geometry/angle.js';
import { getVideoDrawRect } from '../src/shared/geometry/video-rect.js';
import { csvCell, csvNum, isFlaggedLogRow } from '../src/shared/utils/escape.js';
import { sanitizePlanState } from '../src/features/workout-plan/sanitize-plan.js';
import { LIFTS_SCIENCE } from '../src/entities/exercise/lifts.js';

// 1. OneEuroFilter @ 68fps
const f = new OneEuroFilter(1.0, 0.007, 1.0);
const noisy = Array.from({ length: 68 }, (_, i) => 160 + (i % 2 === 0 ? 4 : -4));
const outs = noisy.map((v, i) => f.filter(v, i / 68));
const maxErr = Math.max(...outs.slice(10).map(v => Math.abs(v - 160)));
assert.ok(maxErr < 1.5, `Expected jitter err < 1.5, got ${maxErr}`);

// 2. Joint angle calculation
assert.equal(ang3({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }), 90);
assert.equal(ang3({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }), 180);

// 3. Video projection contain/cover
const rContain = getVideoDrawRect(1280, 720, 390, 780, 'contain');
assert.ok(Math.round(rContain.dw) === 390 && Math.round(rContain.dy) > 250);
const rCover = getVideoDrawRect(1280, 720, 390, 780, 'cover');
assert.ok(Math.round(rCover.dh) === 780 && rCover.dx < 0);

// 4. CSV formula-injection & null-safe helpers
assert.equal(csvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
assert.equal(csvNum(null), '');
assert.equal(csvNum(0), '0');
assert.equal(isFlaggedLogRow({ score: null, pain: null }), false);
assert.equal(isFlaggedLogRow({ score: 70, pain: 'Không' }), true);
assert.equal(isFlaggedLogRow({ score: 90, pain: 'Lưng dưới' }), true);

// 5. sanitizePlanState edge cases
assert.equal(sanitizePlanState(null).stage, 'wizard');
const bad = sanitizePlanState({
  stage: 'active',
  activeDay: 99,
  quiz: { pains: 'not-array' },
  days: [null, { items: [{ exId: 'squat', sets: '99', weight: -50, reps: '' }] }, {}, {}, {}, {}, {}]
});
assert.equal(bad.activeDay, 0);
assert.deepEqual(bad.quiz.pains, []);
assert.equal(bad.days[1].items[0].sets, 10);
assert.equal(bad.days[1].items[0].weight, 0);
assert.equal(bad.days[1].items[0].reps, '8–12');

// 6. Science metadata integrity
assert.equal(LIFTS_SCIENCE.lat.repRule.isAngleHeuristic, true);
assert.equal(LIFTS_SCIENCE.squat.repRule.minDurMs, 500);

console.log('ALL 6 FORMLAB SRC TEST SUITES PASSED');
