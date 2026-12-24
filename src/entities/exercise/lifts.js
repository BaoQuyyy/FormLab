export const LIFTS_SCIENCE = {
  squat: {
    id: 'squat',
    name: 'Barbell Back Squat',
    joint: 'Góc gối trong (180° = thẳng)',
    repRule: { down: 100, up: 155, mode: 'min', targetMin: 60, targetMax: 100, minRom: 50, minDurMs: 500, optMaxDurMs: 8000, slowWarnMs: 10000, holdFrames: 3, isAngleHeuristic: false },
    cite: 'PMC10143703 (2023) · PMC10987311 (2024)'
  },
  deadlift: {
    id: 'deadlift',
    name: 'Barbell Deadlift',
    joint: 'Góc hông',
    repRule: { down: 115, up: 155, mode: 'max', targetMin: 155, targetMax: 185, minRom: 38, minDurMs: 500, optMaxDurMs: 8000, slowWarnMs: 10000, holdFrames: 3, isAngleHeuristic: false },
    cite: 'PMC12148905 (2025) · PMC9282110 (2022)'
  },
  bench: {
    id: 'bench',
    name: 'Barbell Bench Press',
    joint: 'Góc khuỷu',
    repRule: { down: 95, up: 150, mode: 'min', targetMin: 75, targetMax: 95, minRom: 50, minDurMs: 500, optMaxDurMs: 8000, slowWarnMs: 10000, holdFrames: 3, isAngleHeuristic: false },
    cite: 'PMC5968970 (2017)'
  },
  lat: {
    id: 'lat',
    name: 'Lat Pulldown',
    joint: 'Góc khuỷu',
    repRule: { down: 95, up: 140, mode: 'min', targetMin: 45, targetMax: 85, minRom: 40, minDurMs: 500, optMaxDurMs: 8000, slowWarnMs: 10000, holdFrames: 3, isAngleHeuristic: true },
    cite: 'PMC12452428 (2025) · PMC11667758 (2024)'
  }
};
