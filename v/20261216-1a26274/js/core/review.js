import { addDays } from './days.js';

export const LESSON_LIMIT = 12;
export const FREE_LIMIT = 20;

// Інтервали (дні) після «сказав сам» залежно від стадії; остання повторюється.
const CLEAN_GAPS = [7, 14, 30];
const HINT_GAP = 3;
const MISS_GAP = 1;

export function createItem({ id, uk, en, week, personal }, today) {
  return { id, uk, en, week, personal, stage: 0, dueDay: addDays(today, 1), history: [] };
}

export function grade(item, result, today, week) {
  let stage = 0;
  let gap = MISS_GAP;
  if (result === 'clean') {
    gap = CLEAN_GAPS[Math.min(item.stage, CLEAN_GAPS.length - 1)];
    stage = item.stage + 1;
  } else if (result === 'hint') {
    gap = HINT_GAP;
  }
  return {
    ...item,
    stage,
    dueDay: addDays(today, gap),
    history: [...item.history, { day: today, week, result }],
  };
}

function forgetRate({ history }) {
  if (history.length === 0) return 0;
  const score = history.reduce((s, h) => s + (h.result === 'miss' ? 1 : h.result === 'hint' ? 0.5 : 0), 0);
  return score / history.length;
}

// Спершу фрази, яких ще жодного разу не повторювали: інакше важкі старі фрази забирали б усі місця й нові не поверталися б.
// Далі ті, що забуваються найчастіше. Дні — ISO-рядки, тож порівняння рядків збігається з порівнянням дат.
export function dueItems(items, today, limit) {
  return items
    .filter(i => i.dueDay <= today)
    .map(i => ({ i, fresh: i.history.length === 0, rate: forgetRate(i) }))
    .sort((a, b) => b.fresh - a.fresh
      || b.rate - a.rate
      || (a.i.dueDay < b.i.dueDay ? -1 : a.i.dueDay > b.i.dueDay ? 1 : 0)
      || (a.i.id < b.i.id ? -1 : a.i.id > b.i.id ? 1 : 0))
    .slice(0, limit)
    .map(x => x.i);
}
