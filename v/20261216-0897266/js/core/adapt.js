import { daysBetween } from './days.js';

const MIN_GRADED = 5;
export const PERSONAL_PER_WEEK = 5;
export const PICKS_PER_TALK = 3;
const BREAK_DAYS = 7;
const STALE_WEEK_DAYS = 14;

// Частка фраз тижня, що в останній раз пройшли без підказки; з менш ніж 5 оціненими навантаження не змінюється.
export function nextLoad(items, week, currentLoad) {
  const lastResults = items
    .map(i => i.history.filter(h => h.week === week).at(-1))
    .filter(Boolean);
  if (lastResults.length < MIN_GRADED) return currentLoad;
  const share = lastResults.filter(h => h.result === 'clean').length / lastResults.length;
  if (share >= 0.8) return 25;
  if (share >= 0.6) return 20;
  return 15;
}

// Назад на 'less' автоматично не повертаємо.
export function nextSupport(current, hintsOpened, hintTasks) {
  return hintsOpened * 2 > hintTasks ? 'more' : current;
}

export function initialSupport(results) {
  const clean = results.filter(r => r === 'clean').length;
  return clean * 2 < results.length ? 'more' : 'less';
}

export function ruleRepeatWeeks(week, ruleResults) {
  const failed = ruleResults.filter(ok => !ok).length;
  return failed >= 2 ? [week + 1, week + 2] : [];
}

// Особисті слова входять у загальну кількість нових і витісняють найменш важливі.
export function newItemCount(load, lesson, personalSinceLast) {
  const share = lesson === 1 ? Math.ceil(load / 2) : Math.floor(load / 2);
  return Math.max(0, share - Math.min(personalSinceLast, PERSONAL_PER_WEEK));
}

export function picksLeft(missing, week, pickedInTalk) {
  const pickedInWeek = missing.filter(m => m.week === week && m.status === 'picked').length;
  return Math.max(0, Math.min(PERSONAL_PER_WEEK - pickedInWeek, PICKS_PER_TALK - pickedInTalk));
}

export function needsLightReturn(lastActiveDay, today) {
  return daysBetween(lastActiveDay, today) > BREAK_DAYS;
}

export function isWeekStale(startedDay, today) {
  return daysBetween(startedDay, today) > STALE_WEEK_DAYS;
}
