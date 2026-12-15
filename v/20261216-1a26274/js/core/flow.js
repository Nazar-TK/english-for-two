import { createItem, grade } from './review.js';
import { initialSupport, nextLoad, nextSupport, ruleRepeatWeeks, newItemCount, isWeekStale } from './adapt.js';

const DEFAULT_LOAD = 20;
const LESSONS = [1, 2, 3, 4];

export const lessonKey = (week, lesson) => `w${week}-l${lesson}`;

const isClosed = rec => Boolean(rec) && (rec.status === 'done' || rec.status === 'skipped');

function newRecord(today) {
  return {
    status: 'active', step: 0, startedDay: today, doneDay: null, drafts: {},
    ease: null, summary: '', ruleResults: [], hintsOpened: 0, hintTasks: 0,
    claudeErrors: '', introduced: null,
  };
}

const touch = (state, today) => ({ ...state, lastActiveDay: today });

function putLesson(state, key, rec) {
  return { ...state, lessons: { ...state.lessons, [key]: rec } };
}

// Змінює наявний запис заняття; без запису нічого не робить.
function updateLesson(state, key, change) {
  const rec = state.lessons[key];
  return rec ? putLesson(state, key, change(rec)) : state;
}

export function startLesson(state, week, lesson, today) {
  const key = lessonKey(week.week, lesson);
  let next = state.lessons[key] ? state : putLesson(state, key, newRecord(today));
  const w = next.weeks[week.week] ?? { startedDay: null, load: DEFAULT_LOAD };
  if (!w.startedDay) {
    next = { ...next, weeks: { ...next.weeks, [week.week]: { ...w, startedDay: today } } };
  }
  return touch(next, today);
}

export function saveDraft(state, key, field, value) {
  return updateLesson(state, key, rec => ({ ...rec, drafts: { ...rec.drafts, [field]: value } }));
}

export function advance(state, key) {
  return updateLesson(state, key, rec => ({ ...rec, step: rec.step + 1 }));
}

export function recordHintTask(state, key, opened) {
  return updateLesson(state, key, rec => ({
    ...rec,
    hintTasks: rec.hintTasks + 1,
    hintsOpened: rec.hintsOpened + (opened ? 1 : 0),
  }));
}

export function recordRuleResult(state, key, index, passed) {
  return updateLesson(state, key, rec => {
    const ruleResults = [...rec.ruleResults];
    ruleResults[index] = passed;
    return { ...rec, ruleResults };
  });
}

// Без today: lastActiveDay не чіпає, щоб skipStaleSolo не ховав перерву.
function introduceQuiet(state, week, lesson, today) {
  if (lesson !== 1 && lesson !== 3) return state;
  const key = lessonKey(week.week, lesson);
  const rec = state.lessons[key] ?? newRecord(today);
  if (rec.introduced) return state;
  const load = state.weeks[week.week]?.load ?? DEFAULT_LOAD;
  const count = newItemCount(load, lesson, state.personalSinceLast);
  const picked = [...week.items]
    .sort((a, b) => a.rank - b.rank)
    .filter(p => !state.items[p.id])
    .slice(0, count);
  const items = { ...state.items };
  for (const p of picked) {
    items[p.id] = createItem({ id: p.id, uk: p.uk, en: p.en, week: week.week, personal: false }, today);
  }
  return putLesson({ ...state, items, personalSinceLast: 0 }, key, { ...rec, introduced: picked.map(p => p.id) });
}

export function introduce(state, week, lesson, today) {
  const next = introduceQuiet(state, week, lesson, today);
  return next === state ? state : touch(next, today);
}

export function gradeItem(state, id, result, today, week) {
  const item = state.items[id];
  if (!item) return state;
  return touch({ ...state, items: { ...state.items, [id]: grade(item, result, today, week) } }, today);
}

export function addMissing(state, uk, week, today) {
  const text = uk.trim();
  if (!text) return state;
  // Id не повторюємо навіть після видалення слова: фраза в items живе під тим самим id.
  const ids = [...state.missing.map(m => m.id), ...Object.keys(state.items)];
  const last = ids.reduce((max, id) => Math.max(max, id.startsWith('my-') ? Number(id.slice(3)) || 0 : 0), 0);
  const entry = { id: `my-${last + 1}`, uk: text, en: '', addedDay: today, week, status: 'new' };
  return touch({ ...state, missing: [...state.missing, entry] }, today);
}

export function pickMissing(state, id, en, today, week) {
  const text = en.trim();
  const entry = state.missing.find(m => m.id === id);
  if (!text || !entry || entry.status === 'picked') return state;
  const missing = state.missing.map(m => (m === entry ? { ...m, status: 'picked', en: text, week } : m));
  const item = createItem({ id, uk: entry.uk, en: text, week, personal: true }, today);
  return touch({
    ...state,
    missing,
    items: { ...state.items, [id]: item },
    personalSinceLast: state.personalSinceLast + 1,
  }, today);
}

export function removeMissing(state, id) {
  return { ...state, missing: state.missing.filter(m => m.id !== id) };
}

// Прибирає все, що друкували для слова, з чернеток усіх занять. Без цього нове слово, якому дістався id видаленого,
// показало б чужий переклад, а сам переклад лишався б у повній копії.
export const forgetTyped = (state, id) => Object.entries(state.lessons).reduce((s, [key, { drafts }]) => {
  const { pick } = drafts;
  if (!pick || (pick.open !== id && !(id in (pick.texts ?? {})))) return s;
  const { [id]: gone, ...texts } = pick.texts ?? {};
  return saveDraft(s, key, 'pick', { ...pick, open: pick.open === id ? null : pick.open, texts });
}, state);

// Видаляє «+ слово» без сліду: сам запис, його фразу в повтореннях, надруковане й позначку, що його взяли.
export function forgetWord(state, id) {
  if (!state.missing.some(m => m.id === id)) return state;
  const { [id]: gone, ...items } = state.items;
  return Object.entries(state.lessons).reduce(
    (s, [key, { drafts }]) => (drafts.picked?.includes(id) ? saveDraft(s, key, 'picked', drafts.picked.filter(p => p !== id)) : s),
    { ...forgetTyped(removeMissing(state, id), id), items });
}

const weekClosed = (state, week) => LESSONS.every(l => isClosed(state.lessons[lessonKey(week, l)]));

// Підсумок тижня: лише в момент, коли тиждень став закритим (4 заняття зроблені або пропущені).
function closeWeek(before, state, week) {
  if (weekClosed(before, week.week) || !weekClosed(state, week.week)) return state;
  const recs = LESSONS.map(l => state.lessons[lessonKey(week.week, l)]);
  const nextWeek = week.week + 1;
  const current = state.weeks[week.week]?.load ?? DEFAULT_LOAD;
  const load = nextLoad(Object.values(state.items), week.week, current);
  const sum = field => recs.reduce((s, r) => s + r[field], 0);
  const support = nextSupport(state.support, sum('hintsOpened'), sum('hintTasks'));
  const repeatWeeks = ruleRepeatWeeks(week.week, [...recs[0].ruleResults, ...recs[2].ruleResults]);
  const ruleRepeats = repeatWeeks.length
    ? [...state.ruleRepeats, { ruleId: week.rule.id, weeks: repeatWeeks }]
    : state.ruleRepeats;
  const upcoming = state.weeks[nextWeek] ?? { startedDay: null };
  return {
    ...state,
    support,
    ruleRepeats,
    weeks: { ...state.weeks, [nextWeek]: { ...upcoming, load } },
  };
}

// Вставлені помилки від Claude виходять із чернеток у сам запис: звідти їх беруть результати.
function settleErrors(rec) {
  const { claudeErrors, ...drafts } = rec.drafts;
  return { ...rec, drafts, claudeErrors: claudeErrors ?? rec.claudeErrors };
}

export function finishLesson(state, week, lesson, { ease, summary }, today) {
  const key = lessonKey(week.week, lesson);
  const rec = state.lessons[key] ?? newRecord(today);
  const done = {
    ...settleErrors(rec),
    status: 'done',
    doneDay: today,
    ease,
    summary,
  };
  return touch(closeWeek(state, putLesson(state, key, done), week), today);
}

export function skipStaleSolo(state, week, today) {
  const startedDay = state.weeks[week.week]?.startedDay;
  if (!startedDay || !isWeekStale(startedDay, today)) return state;
  let next = state;
  for (const lesson of [1, 3]) {
    const key = lessonKey(week.week, lesson);
    if (isClosed(next.lessons[key])) continue;
    next = introduceQuiet(next, week, lesson, today);
    const rec = next.lessons[key] ?? newRecord(today);
    const items = { ...next.items };
    for (const id of rec.introduced ?? []) {
      if (items[id] && items[id].history.length === 0) items[id] = { ...items[id], dueDay: today };
    }
    next = putLesson({ ...next, items }, key, { ...settleErrors(rec), status: 'skipped' });
  }
  return closeWeek(state, next, week);
}

// Замір розповіді: { week, day, words, seconds, wpm, pauses, ease, phrasesUsed, transcript }, невиміряне – null.
export function addCheck(state, check, today) {
  return touch({ ...state, checks: [...state.checks, check] }, today);
}

// Змінює незавершену діагностику; завершену не чіпає.
function updateDiagnostic(state, today, change) {
  const diagnostic = state.diagnostic ?? { results: [], doneDay: null };
  return diagnostic.doneDay ? state : touch({ ...state, diagnostic: change(diagnostic) }, today);
}

// Місце й недописане в діагностиці. Текст розповіді тримай під ключем transcript: його прибирає перемикач експорту.
export function saveDiagnostic(state, patch, today) {
  return updateDiagnostic(state, today, d => ({ ...d, draft: { ...d.draft, ...patch } }));
}

// Відповідь на ситуацію чи речення номер at. Не на своє місце (подвійний дотик) не додається.
export function addDiagnosticResult(state, at, result, today) {
  if ((state.diagnostic?.results.length ?? 0) !== at) return state;
  return updateDiagnostic(state, today, d => ({ ...d, results: [...d.results, result], draft: { ...d.draft, hint: false } }));
}

export const diagnosticCheck = state => state.checks.find(c => c.week === 0) ?? null;

// Розповідь пройдено: замір збережено, чернетки розповіді більше немає.
export function finishDiagnosticSpeech(state, check, today) {
  if (state.diagnostic?.doneDay || diagnosticCheck(state)) return state;
  return updateDiagnostic(addCheck(state, check, today), today, ({ draft, ...d }) => d);
}

export function finishDiagnostic(state, today) {
  if (!state.diagnostic?.results.length) return state;
  const support = initialSupport(state.diagnostic.results);
  const next = updateDiagnostic(state, today, ({ draft, ...d }) => ({ ...d, doneDay: today }));
  return next === state ? state : { ...next, support };
}

export function setProfile(state, profile) {
  return { ...state, profile };
}

// Перший незавершений тиждень (пропущені заняття теж закривають тиждень).
export function currentWeek(state) {
  let week = 1;
  while (weekClosed(state, week)) week += 1;
  return week;
}

// Номери розпочатих тижнів, найновіший перший.
export const startedWeeks = state => Object.keys(state.weeks).map(Number)
  .filter(week => state.weeks[week]?.startedDay).sort((a, b) => b - a);

// Змінює лише передані поля. load діє на поточний тиждень.
export function setPrefs(state, { name, support, load }) {
  const next = { ...state };
  if (name !== undefined) next.name = name;
  if (support !== undefined) next.support = support;
  if (load !== undefined) {
    const week = currentWeek(state);
    next.weeks = { ...state.weeks, [week]: { startedDay: null, ...state.weeks[week], load } };
  }
  return next;
}

export function weekStatus(state, week) {
  const closed = LESSONS.map(l => isClosed(state.lessons[lessonKey(week, l)]));
  const first = closed.indexOf(false);
  return {
    done: closed.filter(Boolean).length,
    next: first === -1 ? null : LESSONS[first],
    complete: first === -1,
  };
}
