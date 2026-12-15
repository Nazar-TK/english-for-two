const pad2 = n => String(n).padStart(2, '0');

// Немає зв'язку: єдиний збій, коли можна показати копію з пам'яті.
const noNetwork = (text, err) => Object.assign(new Error(`${text}: ${err.message}`), { offline: true });

// Завантажує content/week-NN.json (0 – діагностика). null для 404; інакше помилка.
// Перевіряє лише номер тижня: чужий файл під цією назвою зламав би заняття.
export async function loadWeek(week, fetchFn = fetch) {
  const url = `content/week-${pad2(week)}.json`;
  const failed = `Не вдалося завантажити тиждень ${week} (${url})`;
  let res;
  try {
    // Щоразу питаємо, чи є новіший файл: на двох телефонах має бути той самий тиждень.
    res = await fetchFn(url, { cache: 'no-cache' });
  } catch (err) {
    throw noNetwork(failed, err);
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${failed}: відповідь ${res.status}`);
  let data;
  try {
    data = await res.json();
  } catch (err) {
    // Не SyntaxError – це обірване посеред файлу з'єднання.
    if (!(err instanceof SyntaxError)) throw noNetwork(failed, err);
    throw new Error(`${failed}: це не правильний JSON (${err.message})`);
  }
  if (data?.week !== week) {
    throw new Error(`${failed}: у файлі week: ${JSON.stringify(data?.week)}`);
  }
  return data;
}

// Тижні для екранів. Щоразу свіжий файл, а вже бачений – лише тоді, коли немає мережі: екран з іконки живе днями.
export function createWeeks(fetchFn) {
  const seen = new Map();
  return async n => {
    try {
      const week = await loadWeek(n, fetchFn);
      seen.set(n, week);
      return week;
    } catch (err) {
      if (err.offline && seen.get(n)) return seen.get(n);
      // Екран скаже лише «не завантажився», тож причину лишаємо в консолі: так видно зіпсований файл.
      if (!err.offline) console.error(err);
      throw err;
    }
  };
}

const isObj = v => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = v => typeof v === 'string' && v.trim() !== '';
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const CYRILLIC = /\p{Script=Cyrillic}/u;
const isStrList = v => Array.isArray(v) && v.length > 0 && v.every(isStr);

const MODES = ['solo', 'pair', 'solo', 'pair'];
const SOLO_1 = ['recall', 'listen', 'rule', 'take', 'talk3', 'summary'];
const SOLO_3 = ['recall', 'excerpt', 'take', 'claude', 'errors', 'summary'];
const PAIR_TAIL = ['roleplay', 'retry', 'again'];

// Усі перевірки пишуть повідомлення в out; path – шлях до поля, як його бачить автор.
function validator(out) {
  const bad = (path, msg) => out.push(`${path}: ${msg}`);
  const str = (o, key, path) => { if (!isStr(o[key])) bad(`${path}.${key}`, 'потрібен непорожній рядок'); };
  const obj = (o, key, path) => {
    if (isObj(o[key])) return o[key];
    bad(`${path}.${key}`, 'потрібен об\'єкт');
    return null;
  };
  const list = (o, key, path) => {
    if (isStrList(o[key])) return;
    bad(`${path}.${key}`, 'потрібен непорожній список рядків');
  };
  const objList = (o, key, path, fields) => {
    const arr = o[key];
    if (!Array.isArray(arr) || arr.length === 0) { bad(`${path}.${key}`, 'потрібен непорожній список'); return; }
    arr.forEach((el, i) => {
      const p = `${path}.${key}[${i}]`;
      if (!isObj(el)) { bad(p, 'потрібен об\'єкт'); return; }
      fields.forEach(f => str(el, f, p));
    });
  };
  return { bad, str, obj, list, objList };
}

// Опора: обидва варіанти непорожні, у more допомоги більше, ніж у less.
function checkSupport(v, o, path) {
  const s = v.obj(o, 'support', path);
  if (!s) return;
  const p = `${path}.support`;
  v.list(s, 'more', p);
  v.list(s, 'less', p);
  if (isStrList(s.more) && isStrList(s.less) && s.more.length <= s.less.length) {
    v.bad(p, 'у more має бути більше підказок, ніж у less');
  }
}

function checkTalk(v, o, path) {
  v.str(o, 'question', path);
  v.str(o, 'model', path);
  checkSupport(v, o, path);
}

function checkSide(v, o, key, path) {
  const s = v.obj(o, key, path);
  if (!s) return;
  const p = `${path}.${key}`;
  v.str(s, 'intro', p);
  v.list(s, 'facts', p);
  v.list(s, 'ask', p);
}

function checkRoleSide(v, o, key, path) {
  const s = v.obj(o, key, path);
  if (!s) return;
  const p = `${path}.${key}`;
  v.str(s, 'role', p);
  v.list(s, 'goals', p);
}

const STEP_CHECKS = {
  recall() {},
  rule() {},
  take() {},
  errors() {},
  summary() {},
  retry() {},
  again() {},
  listen: (v, s, p) => v.objList(s, 'lines', p, ['who', 'en', 'uk']),
  talk3: checkTalk,
  excerpt(v, s, p) {
    if (!isStr(s.url) || !/^https:\/\/\S+$/.test(s.url)) v.bad(`${p}.url`, 'потрібне посилання https://…');
    if (!isNum(s.start) || s.start < 0) v.bad(`${p}.start`, 'потрібне число секунд, не менше 0');
    if (!isNum(s.end)) v.bad(`${p}.end`, 'потрібне число секунд');
    else if (isNum(s.start) && s.end <= s.start) v.bad(`${p}.end`, 'end має бути більший за start');
    v.str(s, 'about', p);
    v.list(s, 'listenFor', p);
  },
  claude(v, s, p) {
    v.str(s, 'topic', p);
    const fb = v.obj(s, 'fallback', p);
    if (fb) checkTalk(v, fb, `${p}.fallback`);
  },
  warmup(v, s, p) {
    if (!isStrList(s.questions) || s.questions.length < 2) v.bad(`${p}.questions`, 'потрібно щонайменше 2 питання (рядки)');
  },
  describe(v, s, p) {
    v.objList(s, 'a', p, ['en', 'uk']);
    v.objList(s, 'b', p, ['en', 'uk']);
  },
  infogap(v, s, p) {
    v.str(s, 'goal', p);
    checkSide(v, s, 'a', p);
    checkSide(v, s, 'b', p);
  },
  roleplay(v, s, p) {
    v.str(s, 'scene', p);
    checkRoleSide(v, s, 'a', p);
    checkRoleSide(v, s, 'b', p);
    checkSupport(v, s, p);
  },
};

function checkSteps(v, lesson, path, types, englishOnly) {
  const steps = lesson.steps;
  if (!Array.isArray(steps)) { v.bad(`${path}.steps`, 'потрібен список кроків'); return; }
  let sum = 0;
  steps.forEach((s, i) => {
    const p = `${path}.steps[${i}]`;
    if (!isObj(s)) { v.bad(p, 'потрібен об\'єкт'); return; }
    if (isNum(s.minutes) && s.minutes > 0) sum += s.minutes;
    else v.bad(`${p}.minutes`, 'потрібне додатне число хвилин');
    const want = types[i];
    if (s.type !== want) v.bad(`${p}.type`, `тут має бути «${want}», а є ${JSON.stringify(s.type)}`);
    else STEP_CHECKS[s.type](v, s, p);
    if (s.type === 'roleplay' && isNum(s.minutes) && isNum(englishOnly) && englishOnly > s.minutes) {
      v.bad(`${p}.minutes`, `розмова лише англійською триває ${englishOnly} хв (englishOnly), а цей крок – лише ${s.minutes}`);
    }
  });
  if (steps.length !== types.length) {
    v.bad(`${path}.steps`, `має бути ${types.length} кроків, а є ${steps.length}`);
  }
  if (sum < 25 || sum > 30) v.bad(path, `сума хвилин усіх кроків ${sum}, має бути від 25 до 30`);
}

// Очікувані типи кроків заняття за позицією; length – скільки кроків потрібно.
function expectedTypes(lesson, mode) {
  if (mode === 'pair') {
    const second = lesson.steps?.[1]?.type === 'infogap' ? 'infogap' : 'describe';
    return ['warmup', second, ...PAIR_TAIL];
  }
  return lesson.lesson === 3 ? SOLO_3 : SOLO_1;
}

function checkLesson(v, lesson, i, englishOnly) {
  const path = `lessons[${i}]`;
  if (!isObj(lesson)) { v.bad(path, 'потрібен об\'єкт'); return; }
  if (lesson.lesson !== i + 1) v.bad(`${path}.lesson`, `номер має бути ${i + 1}`);
  v.str(lesson, 'title', path);
  if (lesson.mode !== MODES[i]) v.bad(`${path}.mode`, `для заняття ${i + 1} потрібен режим «${MODES[i]}» (порядок solo, pair, solo, pair)`);
  const types = expectedTypes({ ...lesson, lesson: i + 1 }, MODES[i]);
  checkSteps(v, lesson, path, types, englishOnly);
}

function checkRule(v, rule) {
  const p = 'rule';
  ['id', 'title', 'when'].forEach(k => v.str(rule, k, p));
  v.objList(rule, 'how', p, ['pattern', 'example']);
  const m = v.obj(rule, 'mistake', p);
  if (m) ['wrong', 'right', 'why'].forEach(k => v.str(m, k, `${p}.mistake`));
  const exact = (key, count) => {
    if (!Array.isArray(rule[key]) || rule[key].length !== count) {
      v.bad(`${p}.${key}`, `має бути рівно ${count}`);
      return;
    }
    v.objList(rule, key, p, ['uk', 'sample']);
  };
  exact('prompts', 3);
  exact('checks', 2);
  const card = v.obj(rule, 'card', p);
  if (card) {
    v.str(card, 'listenFor', `${p}.card`);
    v.objList(card, 'examples', `${p}.card`, ['wrong', 'right']);
  }
}

function checkItems(v, week) {
  const items = week.items;
  if (!Array.isArray(items) || items.length !== 25) {
    v.bad('items', `має бути рівно 25 фраз і слів, а є ${Array.isArray(items) ? items.length : 'не список'}`);
    if (!Array.isArray(items)) return;
  }
  const ids = new Map();
  const ranks = new Map();
  const texts = new Map();
  const weekOk = Number.isInteger(week.week) && week.week >= 1;
  const idRe = weekOk ? new RegExp(`^w${week.week}-(\\d{2})$`) : null;
  items.forEach((it, i) => {
    const p = `items[${i}]`;
    if (!isObj(it)) { v.bad(p, 'потрібен об\'єкт'); return; }
    const m = isStr(it.id) && idRe ? idRe.exec(it.id) : null;
    // Без правильного номера тижня префікс id не перевіряємо: помилку вже названо в week.
    if (!isStr(it.id)) v.bad(`${p}.id`, 'потрібен непорожній рядок');
    else if (idRe && (!m || Number(m[1]) < 1 || Number(m[1]) > 25)) v.bad(`${p}.id`, `id має мати вигляд w${week.week}-NN (NN від 01 до 25)`);
    else if (ids.has(it.id)) v.bad(`${p}.id`, `id ${it.id} уже є в items[${ids.get(it.id)}]`);
    else ids.set(it.id, i);
    if (!Number.isInteger(it.rank) || it.rank < 1 || it.rank > 25) v.bad(`${p}.rank`, 'rank має бути цілим числом від 1 до 25');
    else if (ranks.has(it.rank)) v.bad(`${p}.rank`, `rank ${it.rank} уже є в items[${ranks.get(it.rank)}]`);
    else ranks.set(it.rank, i);
    if (it.kind !== 'phrase' && it.kind !== 'word') v.bad(`${p}.kind`, 'має бути «phrase» або «word»');
    if (it.register !== undefined && it.register !== 'informal') v.bad(`${p}.register`, 'може бути лише «informal» або відсутнім');
    ['uk', 'en', 'example'].forEach(k => v.str(it, k, p));
    if (isStr(it.en)) {
      const found = CYRILLIC.exec(it.en);
      if (found) v.bad(`${p}.en`, `кирилична літера «${found[0]}» в англійському тексті`);
      const same = it.en.trim().replace(/\s+/g, ' ').toLowerCase();
      if (texts.has(same)) v.bad(`${p}.en`, `«${it.en}» уже є в items[${texts.get(same)}]`);
      else texts.set(same, i);
    }
    if (isStr(it.uk) && !CYRILLIC.test(it.uk)) v.bad(`${p}.uk`, 'немає жодної української літери');
  });
  const ranked = items.filter(it => isObj(it) && Number.isInteger(it.rank)).sort((a, b) => a.rank - b.rank);
  if (ranked.length === 25 && ranks.size === 25) {
    const top = ranked.slice(0, 20);
    const phrases = top.filter(it => it.kind === 'phrase').length;
    const words = top.filter(it => it.kind === 'word').length;
    if (phrases !== 10 || words !== 10) {
      v.bad('items', `серед 20 найвищих за rank має бути по 10 phrase і word, а є ${phrases} phrase і ${words} word`);
    }
  }
}

// Перевіряє тиждень за lesson-format.md. Повертає список повідомлень українською; не кидає.
export function validateWeek(week) {
  const out = [];
  if (!isObj(week)) return ['(корінь): тиждень має бути об\'єктом'];
  const v = validator(out);
  if (!Number.isInteger(week.week) || week.week < 1) v.bad('week', 'потрібне ціле число від 1');
  ['title', 'topic'].forEach(k => { if (!isStr(week[k])) v.bad(k, 'потрібен непорожній рядок'); });
  if (!isNum(week.englishOnly) || week.englishOnly <= 0 || week.englishOnly > 15) {
    v.bad('englishOnly', 'потрібне число хвилин розмови лише англійською: більше 0 і не більше 15 (5, 10 або 15)');
  }
  if (isObj(week.small)) {
    const small = week.small;
    v.str(small, 'title', 'small');
    v.str(small, 'text', 'small');
    v.list(small, 'examples', 'small');
  } else v.bad('small', 'потрібен об\'єкт');
  if (isObj(week.rule)) checkRule(v, week.rule);
  else v.bad('rule', 'потрібен об\'єкт');
  checkItems(v, week);
  if (!Array.isArray(week.lessons) || week.lessons.length !== 4) {
    v.bad('lessons', 'має бути рівно 4 заняття');
  }
  if (Array.isArray(week.lessons)) week.lessons.slice(0, 4).forEach((l, i) => checkLesson(v, l, i, week.englishOnly));
  return out;
}
