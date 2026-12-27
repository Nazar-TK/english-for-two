// Повторення слів картками: спільне для кроку уроку й екрана «Повторення слів».
// Чернетка: { day, ids, done: { id: result }, now: { id, text, hint, result, also, before } | null }.
// now – картка на екрані; before – слово до помилки, щоб «Теж підходить» могло її скасувати.
import { fill, h } from '../dom.js';
import { plural } from '../text.js';
import { daysBetween } from '../core/days.js';
import { WEEKS, programOf } from '../core/program.js';
import { dueWords, gradeWord, refreshWords } from '../core/words.js';
import { refreshRail } from '../views/layout.js';
import { enterGuard, wordCard } from './word-card.js';

const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isResult = r => ['clean', 'hint', 'miss'].includes(r);
const isText = v => typeof v === 'string';
const validNow = n => n === null || (isObj(n) && isText(n.id) && (n.text === undefined || isText(n.text))
  && (n.result === undefined || n.result === null || isResult(n.result))
  && (n.before === undefined || (isObj(n.before) && n.before.id === n.id && Array.isArray(n.before.history))));
// Чернетка з хибними типами всередині – те саме, що її відсутність.
const validRun = d => (isObj(d) && isText(d.day) && Array.isArray(d.ids) && d.ids.every(isText)
  && isObj(d.done) && Object.values(d.done).every(isResult) && validNow(d.now) ? d : null);
// Усе, крім набраного тексту: за цим видно, що інша вкладка відповіла раніше.
const sig = d => JSON.stringify(d && [d.ids, d.done, d.now && [d.now.id, Boolean(d.now.hint), d.now.result ?? null, Boolean(d.now.also)]]);

const OTHER_TAB = 'Повторення тим часом змінилося на іншому екрані або в іншій вкладці. Тут уже новіше.';

const dayText = n => (n === 1 ? 'Повториться завтра.' : `Повториться через ${plural(n, 'день', 'дні', 'днів')}.`);

// «Повторено: 12 слів» і скільки яких.
function totals(done) {
  const results = Object.values(done);
  const count = result => results.filter(r => r === result).length;
  return [
    h('p', null, h('strong', null, `Повторено: ${plural(results.length, 'слово', 'слова', 'слів')}`)),
    h('p', null, `Без підказки – ${count('clean')}, з підказкою чи в іншій формі – ${count('hint')}, завтра повернуться – ${count('miss')}.`),
  ];
}

/* Виправлені тексти */

// Файли тижнів, які вже завантажено, на один день і одну доріжку: сторінка буває відкрита довго.
const loaded = new WeakMap();
function filesOf(app) {
  const day = app.today();
  const { track } = programOf(app.state);
  const now = loaded.get(app);
  if (now?.day !== day || now.track !== track) loaded.set(app, { day, track, files: new Map() });
  return loaded.get(app).files;
}

// Без мережі чи на повільній довше не чекаємо: повторюємо зі збереженими текстами.
const FILE_WAIT = 2500;
function within(promise, ms) {
  let timer;
  return Promise.race([promise, new Promise(resolve => { timer = setTimeout(resolve, ms); })]).finally(() => clearTimeout(timer));
}

// Те саме, що wordRun, але спершу виправлення з файлів тижнів доходять до слів, які чекають на повторення.
// До картки, а не під нею: текст не має мінятися, коли людина вже відповідає. file – файл тижня, який уже є.
export function freshRun(app, options, file = null) {
  const files = filesOf(app); // тиждень → { data, used }
  if (file && !files.has(file.week)) files.set(file.week, { data: file, used: false });
  const due = dueWords(app.state, app.today(), Infinity).filter(w => w.kind !== 'own');
  const differs = data => Boolean(data) && refreshWords(app.state, data) !== app.state;
  // Файл, який уже раз застосовано, удруге не записуємо, а питаємо свіжий: інакше дві вкладки з різними
  // файлами без кінця виправляли б слово одна за одною.
  const ask = [...new Set(due.map(w => w.week))].filter(n => WEEKS.some(w => w.n === n))
    .filter(n => !files.has(n) || (files.get(n).used && differs(files.get(n).data)));
  const ready = () => [...files.values()].filter(f => !f.used && differs(f.data));
  if (!ask.length && !ready().length) return wordRun(app, options);

  const root = h('div', null, h('p', { class: 'lead loading' }, 'Завантажую слова…'));
  const load = n => app.loadWeek(n).then(data => { files.set(n, { data, used: false }); }, () => {}); // не прийшло – повторюємо, як є
  within(Promise.all(ask.map(load)), FILE_WAIT).then(() => {
    if (!root.isConnected) return;
    const now = ready();
    const state = now.reduce((s, f) => refreshWords(s, f.data), app.state);
    for (const f of now) f.used = true;
    if (state !== app.state && app.update(state, { render: false }) === 'stale') return;
    fill(root, wordRun(app, options));
  }).catch(err => app.fail(err, root));
  return root;
}

// store – де лежить чернетка: { read(state), write(state, draft) }. none() – екран, коли повторювати нічого.
// pick(state, today) – слова порції; graded: false – розминка: картки ті самі, але розклад слів не змінюється.
// end(підсумок, again) – екран після останнього слова; again() починає наступну порцію.
export function wordRun(app, { store, limit, none, end, pick = (state, today) => dueWords(state, today, limit), graded = true }) {
  const guard = enterGuard();
  const root = h('div', { class: 'word-run', onkeydown: guard.onkeydown });
  const news = h('p', { class: 'run-news', role: 'status', tabindex: '-1' });
  const body = h('div');
  root.append(news, body);

  const stored = () => validRun(store.read(app.state));
  const blank = () => ({ day: app.today(), ids: pick(app.state, app.today()).map(w => w.id), done: {}, now: null });
  const wordOf = id => app.state.words[id];
  const isOpen = (d, id) => !d.done[id] && Boolean(wordOf(id)) && (!graded || wordOf(id).dueDay <= app.today()) && !app.state.known.includes(id);
  const currentOf = d => (d.now?.result && wordOf(d.now.id) ? d.now.id
    : d.now && isOpen(d, d.now.id) ? d.now.id
      : d.ids.find(id => isOpen(d, id)) ?? null);

  let draft;
  let seen; // що бачив цей екран: чернетка й саме слово
  let shown;
  let card = null;
  // Слово – це тут його розклад: виправлений текст із файлу тижня відповіді не скасовує.
  const planOf = word => (word ? [word.stage, word.dueDay, word.history] : null);
  const mark = () => JSON.stringify([sig(stored()), shown ? planOf(wordOf(shown)) : null]);

  // Учорашнє повторення вже ні про що, хіба що його почато на цьому ж екрані: тоді воно йде далі й після півночі.
  function take() {
    const d = stored();
    draft = d && (d.day === app.today() || d.day === draft?.day) ? d : blank();
    // Порцію забрав інший екран: беремо свіжу.
    if (!Object.keys(draft.done).length && currentOf(draft) === null) draft = blank();
  }

  // Інша вкладка чи екран змінили повторення: показуємо новіше, а дію не виконуємо.
  function behind(typed) {
    if (mark() === seen) return false;
    const was = shown;
    take();
    const same = typed !== undefined && currentOf(draft) === was && !draft.now?.result;
    if (same) draft = { ...draft, now: { id: was, hint: false, ...draft.now, text: typed } };
    draw();
    countDue();
    fill(news, OTHER_TAB);
    // Людина ще може дописувати: у поле іншого слова чи на кнопку це потрапити не має.
    if (same) focusHere();
    else news.focus();
    return true;
  }

  function save(changed, state = app.state) {
    const next = { ...changed, day: app.today() };
    if (app.update(store.write(state, next), { render: false }) === 'stale') return false;
    draft = next;
    seen = mark();
    fill(news);
    return true;
  }

  const now = () => (draft.now?.id === shown ? draft.now : { id: shown, text: '', hint: false });

  function onGrade(result, text, { also = false } = {}) {
    if (behind(text)) return false;
    const id = shown;
    const { before } = now();
    const word = wordOf(id);
    // До помилки вертаємо розклад, а текст лишаємо теперішній.
    const undone = also && before && { ...word, stage: before.stage, dueDay: before.dueDay, history: before.history };
    const base = undone ? { ...app.state, words: { ...app.state.words, [id]: undone } } : app.state;
    const state = graded ? gradeWord(base, id, result, app.today()) : app.state;
    if (graded && state === base) return false;
    const entry = { ...now(), text, result, also, ...(result === 'miss' ? { before: word } : {}) };
    if (also) delete entry.before;
    if (!save({ ...draft, done: { ...draft.done, [id]: result }, now: entry }, state)) return false;
    count();
    countDue();
    return true;
  }

  function next() {
    if (behind()) return;
    app.player?.stop();
    if (!save({ ...draft, now: null })) return;
    draw();
    focusHere();
  }

  function again() {
    if (!save(blank())) return;
    draw();
    focusHere();
  }

  // Число біля «Повторення слів» у меню.
  const countDue = () => refreshRail(root.closest?.('.desk') ?? null);
  const counter = h('p', { class: 'run-count' });
  const left = () => draft.ids.filter(id => isOpen(draft, id)).length;
  function count() {
    const done = Object.keys(draft.done).length;
    fill(counter, `Слово ${draft.now?.result ? done : done + 1} з ${done + left()}`);
  }

  function focusHere() {
    if (card) card.focusCard();
    else body.querySelector('button')?.focus();
    guard.moved();
  }

  function draw() {
    shown = currentOf(draft);
    card = null;
    seen = mark();
    fill(news);
    if (shown === null) {
      fill(body, Object.keys(draft.done).length ? end(totals(draft.done), again) : none());
      return;
    }
    const word = wordOf(shown);
    // Слова з різних тижнів: озвучка кожного у своїй теці.
    app.player?.load?.(word.week, programOf(app.state).track);
    const rest = draft.ids.filter(id => id !== shown && isOpen(draft, id)).length;
    card = wordCard(word, {
      card: now(), player: app.player, onGrade,
      onText: text => !behind(text) && save({ ...draft, now: { ...now(), text } }),
      onHint: () => !behind(now().text) && save({ ...draft, now: { ...now(), hint: true } }),
      about: () => dayText(Math.max(1, daysBetween(app.today(), wordOf(word.id)?.dueDay ?? app.today()))),
      next: { label: rest ? 'Далі' : 'Підсумок', go: next },
    });
    count();
    fill(body, counter, card);
  }

  take();
  draw();
  return root;
}
