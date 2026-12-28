import { SOLO_STEPS, PAIR_STEPS } from './course.js';
import { TRACKS } from './program.js';

const KEY = 'english-course:v2';
const BROKEN_KEY = 'english-course:v2-broken';
// Прогрес, який людина замінила копією: одна полиця, щоб передумати.
const REPLACED_KEY = 'english-course:v2-replaced';

export const NAME_MAX = 40;
// Рахуємо цілими знаками, щоб не розрізати емодзі.
export const cleanName = (text, fallback = '') => [...text.trim()].slice(0, NAME_MAX).join('').trim() || fallback;

export function emptyState(name, partner, today, track = 'base') {
  return {
    version: 2,
    track,
    name,
    partner,
    lastActiveDay: today,
    lessons: {},
    rules: {},
    words: {},
    known: [],
    basicQueue: [],
    basicTaken: {},
    missing: [],
    answers: {},
    flags: [],
    tests: {},
    recent: [],
  };
}

// «Почати курс заново»: імена, доріжка й стартовий тест лишаються, решта – з нуля. version та сама.
export const restartState = (state, today) => ({ ...emptyState(state.name, state.partner, today, state.track), tests: state.tests ?? {} });

const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isDay = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

// Лише те, що робить значення нашим станом. Решту доводить tidy.
export function isState(value) {
  return isObj(value)
    && value.version === 2
    && typeof value.name === 'string' && typeof value.partner === 'string'
    && isObj(value.lessons) && isObj(value.rules) && isObj(value.words);
}

const OBJECT_FIELDS = ['lessons', 'rules', 'words', 'basicTaken', 'answers', 'tests'];
const ARRAY_FIELDS = ['known', 'basicQueue', 'missing', 'flags'];

function tidyLesson(key, rec) {
  const lesson = Number(/-l(\d+)$/.exec(key)?.[1]);
  const steps = lesson === 4 ? PAIR_STEPS : SOLO_STEPS;
  return {
    ...rec,
    status: rec.status === 'done' ? 'done' : 'active',
    step: typeof rec.step === 'string' ? rec.step : steps[0].id,
    startedDay: rec.startedDay ?? null,
    doneDay: rec.doneDay ?? null,
    drafts: isObj(rec.drafts) ? rec.drafts : {},
    known: typeof rec.known === 'boolean' ? rec.known : false,
    ...(lesson === 4 ? {} : { recap: rec.recap === true }),
  };
}

// Довести стан до повної форми: відсутні поля, неправильні типи, зайве лишається.
export function tidy(state) {
  const base = emptyState(state.name, state.partner, null);
  const out = { ...state, track: TRACKS.includes(state.track) ? state.track : base.track };
  for (const k of OBJECT_FIELDS) out[k] = isObj(state[k]) ? state[k] : base[k];
  for (const k of ARRAY_FIELDS) out[k] = Array.isArray(state[k]) ? state[k] : base[k];
  out.recent = Array.isArray(state.recent) ? state.recent.filter(x => typeof x === 'string') : [];
  for (const k of OBJECT_FIELDS) {
    out[k] = Object.fromEntries(Object.entries(out[k]).filter(([, v]) => k === 'basicTaken' || isObj(v)));
  }
  out.lessons = Object.fromEntries(Object.entries(out.lessons).map(([k, v]) => [k, tidyLesson(k, v)]));
  if (!isDay(state.lastActiveDay)) {
    const days = Object.values(out.lessons).flatMap(l => [l.startedDay, l.doneDay]).filter(isDay).sort();
    out.lastActiveDay = days.length ? days[days.length - 1] : null;
  }
  return out;
}

// Збережений текст → стан, або null, якщо він не наш, зіпсований чи з іншої версії.
function parse(raw) {
  try {
    const state = JSON.parse(raw);
    return isState(state) ? tidy(state) : null;
  } catch {
    return null;
  }
}

// Сховище може бути недоступним чи переповненим: назовні жодних винятків.
export function createStore(storage) {
  return {
    // Прогрес у сховищі був, але останнє load() його не прочитало.
    broken: false,
    // Сирий текст, щоб помітити чужий запис. null – порожньо або сховище недоступне.
    read() {
      try {
        return storage.getItem(KEY) ?? null;
      } catch {
        return null;
      }
    },
    load() {
      this.broken = false;
      let raw;
      try {
        raw = storage.getItem(KEY);
      } catch {
        return null;
      }
      if (raw === null || raw === undefined) return null;
      const state = parse(raw);
      if (state) return state;
      this.broken = true;
      try {
        storage.setItem(BROKEN_KEY, raw);
      } catch {
        // місця немає — нічого не вдієш
      }
      return null;
    },
    save(state) {
      try {
        storage.setItem(KEY, JSON.stringify(state));
        return true;
      } catch {
        return false;
      }
    },
    // Відкладає прогрес, який зараз замінять. false – не вдалося.
    keep(state) {
      try {
        storage.setItem(REPLACED_KEY, JSON.stringify(state));
        return true;
      } catch {
        return false;
      }
    },
    kept() {
      try {
        return parse(storage.getItem(REPLACED_KEY));
      } catch {
        return null;
      }
    },
    clear() {
      try {
        storage.removeItem(KEY);
      } catch {
        // нічого стирати
      }
    },
  };
}

/* Дві вкладки */

// Зміна лише цих полів в іншій вкладці – не конфлікт: там просто відкрили сторінку граматики.
const SOFT = ['recent', 'lastActiveDay'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const onlySoftDiffers = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])]
  .every(key => SOFT.includes(key) || same(a[key], b[key]));

// base – що вкладка бачила востаннє. Спершу сторінки, які відкрили після цього: свої, тоді чужі.
function mergeSoft(own, other, base) {
  const opened = list => list.filter(id => !base.recent.includes(id));
  const recent = same(own.recent, base.recent) ? other.recent
    : [...new Set([...opened(own.recent), ...opened(other.recent), ...own.recent, ...other.recent])].slice(0, 2);
  const days = [own.lastActiveDay, other.lastActiveDay].filter(Boolean).sort();
  return { ...own, recent, lastActiveDay: days.at(-1) ?? null };
}

// Прогрес однієї відкритої вкладки. Пам'ятає, який текст сама прочитала чи записала востаннє:
// якщо у сховищі вже інший, його записала інша вкладка, і старий стан поверх нього не пишемо.
// Так само з текстом, якого не прочитати: то може бути новіша версія курсу.
// Порожнє сховище чужим прогресом не вважаємо: у пам'яті є кращий.
export function createSession(store) {
  let seen = store.read();

  // null – чужого запису немає; інакше { raw, state, base }, де base є лише тоді, коли різниця несуттєва.
  const foreign = () => {
    const raw = store.read();
    if (raw === null || raw === seen) return null;
    const state = parse(raw);
    const base = state && parse(seen);
    return { raw, state, base: base && onlySoftDiffers(state, base) ? base : null };
  };

  return {
    state: store.load(),
    // 'saved' | 'failed' | 'stale' – чуже не затерто, next відкинуто.
    save(next) {
      const other = foreign();
      if (other && !other.base) return 'stale';
      const merged = other ? mergeSoft(next, other.state, other.base) : next;
      this.state = merged;
      if (!store.save(merged)) return 'failed';
      seen = store.read();
      return 'saved';
    },
    // Бере чужий запис: 'same' – його немає, 'quiet' – різниця несуттєва, 'changed' – справжня,
    // 'unreadable' – прочитати не вдалося, стан у пам'яті лишився.
    reload() {
      const other = foreign();
      if (!other) return 'same';
      if (!other.state) return 'unreadable';
      seen = other.raw;
      this.state = other.base ? mergeSoft(this.state, other.state, other.base) : other.state;
      return other.base ? 'quiet' : 'changed';
    },
  };
}
