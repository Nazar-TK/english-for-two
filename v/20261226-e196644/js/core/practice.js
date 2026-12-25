// Прогін вправ: аркуші, друга спроба, повернення помилок. Чиста логіка, без DOM.
// Прогін – звичайний JSON, його можна класти в drafts і діставати назад у будь-який момент.
//
// Run: { ids, size, retry, page, back, backIds, done, entries, backEntries }
// Entry: { tries, first, last, text, shown, settled, firstText, firstSelf, skipped? }
//   first/last – вердикт першої/останньої спроби ('right' | 'typo' | 'wrong').
// Вердикт 'compare' сюди не приходить: екран сам перетворює його на 'right' чи 'wrong' із self: true.

import { normalize } from './answers.js';

const PASSING = new Set(['right', 'typo']);

export function createRun(ids, sheetSize = 4, { retry = true } = {}) {
  const size = Number.isInteger(sheetSize) && sheetSize > 0 ? sheetSize : 4;
  return {
    ids: [...ids], size, retry: Boolean(retry),
    page: 0, back: false, backIds: [], done: ids.length === 0,
    entries: {}, backEntries: {},
  };
}

const roundIds = run => (run.back ? run.backIds : run.ids);
const roundEntries = run => (run.back ? run.backEntries : run.entries);

export function sheet(run) {
  if (run.done) return [];
  return roundIds(run).slice(run.page * run.size, (run.page + 1) * run.size);
}

export function entry(run, id) {
  const e = roundEntries(run)[id];
  if (!e) return null;
  return { tries: e.tries, first: e.first, last: e.last, text: e.text, shown: e.shown };
}

export function submit(run, id, { verdict, text = '', self = false, skipped = false } = {}) {
  if (run.done || !sheet(run).includes(id)) return run;
  // Порожнє, розкладка й compare спробу не витрачають.
  if (verdict !== 'right' && verdict !== 'typo' && verdict !== 'wrong') return run;
  const prev = roundEntries(run)[id];
  if (prev?.settled) return run;

  let next;
  if (PASSING.has(verdict)) {
    next = { shown: false, settled: true };
  } else {
    // Самооцінка «помилка»: зразок уже на екрані, другої спроби немає.
    const settleNow = self === true;
    // Той самий текст удруге – людина ще не виправила, спроба не витрачається.
    if (!settleNow && prev && prev.last === 'wrong' && normalize(prev.text) === normalize(text)) return run;
    const tries = (prev?.tries ?? 0) + 1;
    const shown = settleNow || !run.retry || tries >= 2;
    next = { shown, settled: shown };
  }
  const e = {
    tries: (prev?.tries ?? 0) + 1,
    first: prev?.first ?? verdict,
    last: verdict,
    text,
    ...next,
    firstText: prev?.firstText ?? text,
    firstSelf: prev?.firstSelf ?? Boolean(self),
    ...(skipped ? { skipped } : {}),
  };
  const key = run.back ? 'backEntries' : 'entries';
  return { ...run, [key]: { ...run[key], [id]: e } };
}

export function canTurn(run) {
  if (run.done) return false;
  const ids = sheet(run);
  const entries = roundEntries(run);
  return ids.length > 0 && ids.every(id => entries[id]?.settled);
}

export function turn(run) {
  if (!canTurn(run)) return run;
  if ((run.page + 1) * run.size < roundIds(run).length) return { ...run, page: run.page + 1 };
  // Помилки повертаються один раз, лише з основного круга. Пропущене без звуку – ні.
  if (!run.back && run.retry) {
    const backIds = run.ids.filter(id => run.entries[id]?.first === 'wrong' && !run.entries[id].skipped);
    if (backIds.length) return { ...run, back: true, backIds, page: 0 };
  }
  return { ...run, done: true };
}

export const isDone = run => run.done;

// Лише основний круг, у вихідному порядку; повернення першого результату не міняє.
export function firstResults(run) {
  return run.ids.filter(id => run.entries[id]).map(id => {
    const e = run.entries[id];
    return { id, ok: PASSING.has(e.first), text: e.firstText, self: e.firstSelf };
  });
}
