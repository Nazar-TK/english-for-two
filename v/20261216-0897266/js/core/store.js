const KEY = 'english-course:v1';
const BROKEN_KEY = 'english-course:broken';
const DEFAULT_LOAD = 20;

export function emptyState(profile, name, today) {
  return {
    version: 1,
    profile,
    name,
    support: 'more',
    lastActiveDay: today,
    weeks: { 1: { startedDay: null, load: DEFAULT_LOAD } },
    lessons: {},
    items: {},
    missing: [],
    checks: [],
    diagnostic: null,
    ruleRepeats: [],
    personalSinceLast: 0,
  };
}

const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

// Дешева перевірка форми, не повна валідація.
export function isState(value) {
  return isObj(value)
    && value.version === 1
    && (value.profile === 'a' || value.profile === 'b')
    && isObj(value.weeks) && isObj(value.lessons) && isObj(value.items)
    && Array.isArray(value.missing) && Array.isArray(value.checks)
    && Array.isArray(value.ruleRepeats)
    && (value.diagnostic === null || isObj(value.diagnostic));
}

// Сховище може бути недоступним чи переповненим: назовні жодних винятків.
export function createStore(storage) {
  return {
    // Прогрес у сховищі був, але останнє load() його не прочитало.
    broken: false,
    load() {
      this.broken = false;
      let raw;
      try {
        raw = storage.getItem(KEY);
      } catch {
        return null;
      }
      if (raw === null || raw === undefined) return null;
      try {
        const state = JSON.parse(raw);
        if (isState(state)) return state;
      } catch {
        // пошкоджений JSON — нижче збережемо сирий рядок
      }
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
    clear() {
      try {
        storage.removeItem(KEY);
      } catch {
        // нічого стирати
      }
    },
  };
}
