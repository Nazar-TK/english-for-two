// Хід уроку: чисті функції над станом, кожна повертає новий об'єкт.
import { WEEKS, isRepeat } from './program.js';

export const lessonKey = (week, lesson) => `w${week}-l${lesson}`;

export const SOLO_STEPS = [
  { id: 'review', title: 'Слова на повторення', minutes: 3 },
  { id: 'recap', title: 'Повторення правила', minutes: 5 },
  { id: 'words', title: 'Слова теми', minutes: 11 },
  { id: 'check', title: 'Перевірка', minutes: 2 },
  { id: 'rule', title: 'Правило', minutes: 8 },
  { id: 'practice', title: 'Вправи', minutes: 24 },
  { id: 'speak', title: 'Скажи вголос', minutes: 5 },
];

export const PAIR_STEPS = [
  { id: 'warmup', title: 'Розминка', minutes: 5 },
  { id: 'infogap', title: 'Різна інформація', minutes: 10 },
  { id: 'roleplay', title: 'Рольова гра', minutes: 12 },
  { id: 'retell', title: 'Переказ', minutes: 4 },
  { id: 'retry', title: 'Друга спроба', minutes: 5 },
  { id: 'missing', title: 'Слова, яких бракувало', minutes: 3 },
];

// Тижні закріплення: з кроку слів лишається діалог, рольова гра довша.
const REPEAT_SOLO = SOLO_STEPS.filter(s => !['recap', 'check', 'rule'].includes(s.id)).map(s => (s.id === 'words' ? { ...s, title: 'Діалог на слух', minutes: 5 } : s));
const REPEAT_PAIR = PAIR_STEPS.map(s => (s.id === 'roleplay' ? { ...s, minutes: 20 } : s));

// Хвилини кроку: у доріжці next наприкінці говоріння ще й розповідь; після «Я це знаю» з вправ лишаються завдання на слух.
// У тижні 1 вправ 24, далі 30.
export function minutesFor(step, track, rec = null, week = 2) {
  if (step.id === 'speak' && track === 'next') return 7;
  if (step.id !== 'practice') return step.minutes;
  if (rec?.known) return week === 1 ? 5 : 8;
  return week === 1 ? 18 : step.minutes;
}

const SKIPPED_WHEN_KNOWN = ['rule'];

// Завдання на слух: правила вони не судять, рахунок у них окремий.
export const HEARD = new Set(['dictate', 'hear', 'heard']);

// Скільки завдань на аркуші: 30 вправ – шість аркушів по п'ять, у тижні 1 – по чотири.
export const sheetSizeOf = data => (data.practice.length === 30 ? 5 : 4);

// Вправи цього уроку: після «Я це знаю» лише на слух, бо слухати треба й тому, хто правило знає.
export const practiceTasks = (data, rec) => (rec?.known ? data.practice.filter(t => HEARD.has(t.type)) : data.practice);
const lessonOf = key => Number(/-l(\d+)$/.exec(key)?.[1]);
const weekOf = key => Number(/^w(\d+)-/.exec(key)?.[1]);

// recap є лише в уроці, де його записав startLesson: advance не бачить файлу тижня.
export function stepsFor(rec, lesson, week) {
  if (isRepeat(week)) return lesson === 4 ? REPEAT_PAIR : REPEAT_SOLO;
  if (lesson === 4) return PAIR_STEPS;
  return SOLO_STEPS.filter(s => (s.id !== 'recap' || rec?.recap === true) && !(rec?.known && SKIPPED_WHEN_KNOWN.includes(s.id)));
}

const withLesson = (state, key, rec) => ({ ...state, lessons: { ...state.lessons, [key]: rec } });

// recap – у файлі тижня для цього уроку є «Повторення правила».
export function startLesson(state, week, lesson, today, { recap = false } = {}) {
  const w = WEEKS.find(x => x.n === week);
  if (!w || !Number.isInteger(lesson) || lesson < 1 || lesson > w.lessons.length) return state;
  const key = lessonKey(week, lesson);
  if (state.lessons[key]) return state;
  const rec = {
    status: 'active', step: stepsFor(null, lesson, week)[0].id,
    startedDay: today, doneDay: null, drafts: {}, known: false,
    ...(lesson === 4 ? {} : { recap: recap === true }),
  };
  return { ...withLesson(state, key, rec), lastActiveDay: today };
}

// Урок лише відкрито: жодної відповіді чи чернетки. Тоді доріжку ще можна змінити.
export const isUntouched = state => Object.values(state.lessons)
  .every(rec => rec.status !== 'done' && !rec.known && !Object.keys(rec.drafts ?? {}).length);

export function saveDraft(state, key, field, value) {
  const rec = state.lessons[key];
  if (!rec) return state;
  return withLesson(state, key, { ...rec, drafts: { ...rec.drafts, [field]: value } });
}

export function setKnown(state, key) {
  const rec = state.lessons[key];
  if (!rec || rec.status === 'done' || lessonOf(key) === 4) return state;
  const step = SKIPPED_WHEN_KNOWN.includes(rec.step) ? 'practice' : rec.step;
  return withLesson(state, key, { ...rec, known: true, step });
}

// fromStep: крок, з якого людина натиснула «далі»; подвійний клік не має пропускати крок.
export function advance(state, key, today, fromStep) {
  const rec = state.lessons[key];
  if (!rec || rec.status === 'done') return state;
  if (fromStep !== undefined && fromStep !== rec.step) return state;
  const lesson = lessonOf(key);
  const steps = stepsFor(rec, lesson, weekOf(key));
  const full = lesson === 4 ? PAIR_STEPS : SOLO_STEPS;
  const i = steps.findIndex(s => s.id === rec.step);
  let next;
  if (i >= 0) {
    next = steps[i + 1];
  } else {
    const j = full.findIndex(s => s.id === rec.step);
    // Крок відомий, але в цьому уроці зайвий: беремо перший дозволений після нього.
    // Невідомий крок: лишаємось на першому кроці, нічого не пропускаючи.
    next = j >= 0 ? steps.find(s => full.findIndex(f => f.id === s.id) > j) : steps[0];
  }
  const updated = next
    ? { ...rec, step: next.id }
    : { ...rec, status: 'done', doneDay: today };
  return { ...withLesson(state, key, updated), lastActiveDay: today };
}

const isDone = (state, w, l) => state.lessons[lessonKey(w, l)]?.status === 'done';

export function nextLesson(state) {
  for (const week of WEEKS) {
    for (let l = 1; l <= week.lessons.length; l++) {
      if (!isDone(state, week.n, l)) return { week: week.n, lesson: l };
    }
  }
  return null;
}

export function aheadBy(state, week) {
  const first = nextLesson(state)?.week ?? WEEKS.length + 1;
  return Math.max(0, week - first);
}

// Доріжка next: доки урок 4 чекає партнера, свої уроки можна пройти на два тижні вперед.
export const AHEAD_NEXT = 2;
export function soloAhead(state) {
  const next = nextLesson(state);
  if (state.track !== 'next' || next?.lesson !== 4) return null;
  for (const { n, lessons } of WEEKS.slice(next.week, next.week + AHEAD_NEXT)) {
    const i = lessons.findIndex((_, j) => j < 3 && !isDone(state, n, j + 1));
    if (i >= 0) return { week: n, lesson: i + 1 };
  }
  return null;
}

// Дві останні відкриті теми граматики, найновіша перша.
export function rememberTopic(state, id) {
  return { ...state, recent: [id, ...state.recent.filter(x => x !== id)].slice(0, 2) };
}
