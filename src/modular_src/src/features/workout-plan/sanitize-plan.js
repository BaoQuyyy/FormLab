export const DEFAULT_QUIZ = {
  goal: 'hypertrophy',
  equipment: 'gym',
  daysPerWeek: 4,
  experience: 'beginner',
  pains: []
};

export function sanitizePlanState(p) {
  const fallback = {
    stage: 'wizard',
    wizStep: 0,
    quiz: JSON.parse(JSON.stringify(DEFAULT_QUIZ)),
    selectedOptionIdx: 0,
    planTitle: '',
    planReason: '',
    activeDay: 0,
    muscleFilter: 'all',
    days: []
  };
  if (!p || typeof p !== 'object') return fallback;
  const quiz = (p.quiz && typeof p.quiz === 'object') ? {
    ...JSON.parse(JSON.stringify(DEFAULT_QUIZ)),
    ...p.quiz,
    pains: Array.isArray(p.quiz.pains) ? p.quiz.pains.filter(Boolean) : []
  } : JSON.parse(JSON.stringify(DEFAULT_QUIZ));
  const validDays = Array.isArray(p.days) && p.days.length === 7
    ? p.days.map(d => ({
        focus: (d && typeof d.focus === 'string') ? d.focus : 'Nghỉ',
        done: Boolean(d && d.done),
        items: (d && Array.isArray(d.items))
          ? d.items.filter(it => it && typeof it === 'object' && it.exId).map(it => ({
              exId: String(it.exId),
              sets: Math.max(1, Math.min(10, Number.isFinite(Number(it.sets)) ? Math.round(Number(it.sets)) : 3)),
              reps: String(it.reps || '8–12').trim().slice(0, 16) || '8–12',
              weight: Math.min(400, Math.max(0, Number.isFinite(Number(it.weight)) ? Number(it.weight) : 0))
            }))
          : []
      }))
    : [];
  const activeDay = (Number.isInteger(p.activeDay) && p.activeDay >= 0 && p.activeDay <= 6) ? p.activeDay : 0;
  const stage = (p.stage === 'active' && validDays.length === 7) ? 'active' : (p.stage === 'advice' ? 'advice' : 'wizard');
  return {
    stage,
    wizStep: (Number.isInteger(p.wizStep) && p.wizStep >= 0 && p.wizStep <= 3) ? p.wizStep : 0,
    quiz,
    selectedOptionIdx: (Number.isInteger(p.selectedOptionIdx) && p.selectedOptionIdx >= 0) ? p.selectedOptionIdx : 0,
    planTitle: typeof p.planTitle === 'string' ? p.planTitle : '',
    planReason: typeof p.planReason === 'string' ? p.planReason : '',
    activeDay,
    muscleFilter: typeof p.muscleFilter === 'string' ? p.muscleFilter : 'all',
    days: validDays
  };
}
