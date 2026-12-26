// Крок «Слова, яких бракувало»: до 3 своїх записів із перекладом ідуть у повторення.
// Чернетка: { id запису: вписаний переклад }.
import { fill, h } from '../dom.js';
import { saveDraft } from '../core/course.js';
import { PHRASE_MAX, pickMissing, removeMissing, unpickMissing } from '../core/words.js';
import { noteWord } from '../parts/note-word.js';

const LIMIT = 3;
// Стільки мс після «Виправити» Enter у полі не відправляє: це ще другий натиск на кнопці.
const ENTER_REST = 500;
const CYRILLIC = /\p{Script=Cyrillic}/u;
const OTHER_TAB = 'Записи тим часом змінилися в іншій вкладці. Тут уже новіше.';
const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

export function missingStep(app, ctx, done) {
  const { key, week } = ctx;
  const news = h('p', { class: 'run-news', role: 'status', tabindex: '-1' });
  const body = h('div');
  const entries = () => app.state.missing.filter(m => m.week === week);
  const picked = () => Object.values(app.state.words).filter(w => w.kind === 'own' && w.id.startsWith('own-') && w.week === week);
  const typed = () => {
    const d = app.state.lessons[key]?.drafts?.missing;
    return isObj(d) ? d : {};
  };
  const textOf = id => (typeof typed()[id] === 'string' ? typed()[id] : '');
  const mark = () => JSON.stringify([entries().map(m => m.id), picked().map(w => w.id)]);
  const inputs = new Map();
  let seen = null;
  let warned = false;
  let movedAt = null;

  function tell(text) {
    fill(news, text);
    // Не на поле й не на кнопку: другий Enter не зачепить наступного запису.
    news.focus();
  }

  function behind() {
    if (mark() === seen) return false;
    draw();
    tell(OTHER_TAB);
    return true;
  }

  function onInput(id, text) {
    warned = false;
    if (behind()) return;
    fill(inputs.get(id).error);
    app.update(saveDraft(app.state, key, 'missing', { ...typed(), [id]: text }), { render: false });
  }

  function pick(item) {
    if (behind()) return;
    const { input, error } = inputs.get(item.id);
    const en = input.value.trim();
    const problem = !en ? 'Впиши переклад: без нього слово не повторити.'
      : CYRILLIC.test(en) ? 'Схоже, увімкнено українську розкладку. Перемкни на англійську.' : '';
    if (problem) {
      fill(error, problem);
      input.focus();
      return;
    }
    if (picked().length >= LIMIT) return;
    const { [item.id]: _gone, ...rest } = typed();
    const state = pickMissing(saveDraft(app.state, key, 'missing', rest), item.id, en, app.today());
    if (app.update(state, { render: false }) === 'stale') return;
    draw();
    tell(`Додано: ${en} – ${item.uk}. Повториться завтра.`);
  }

  // Одрук у перекладі: слово вертається в записи, старий переклад – у поле.
  function correct(word) {
    if (behind()) return;
    const back = unpickMissing(app.state, word.id);
    if (back === app.state) {
      // Слово тим часом уже повторили деінде.
      draw();
      tell(OTHER_TAB);
      return;
    }
    if (app.update(saveDraft(back, key, 'missing', { ...typed(), [word.id]: word.en }), { render: false }) === 'stale') return;
    warned = false;
    draw();
    fill(news, 'Виправ переклад і ще раз натисни «У повторення».');
    inputs.get(word.id)?.input.focus();
    movedAt = performance.now();
  }

  function onKey(event) {
    if (event.key !== 'Enter') return;
    if (event.repeat || (movedAt !== null && event.timeStamp - movedAt < ENTER_REST)) event.preventDefault();
  }

  function remove(item) {
    if (behind()) return;
    if (app.update(removeMissing(app.state, item.id), { render: false }) === 'stale') return;
    draw();
    tell(`Прибрано: ${item.uk}.`);
  }

  function row(item, full) {
    const error = h('p', { class: 'error', role: 'alert' });
    const input = !full && h('input', {
      type: 'text', lang: 'en', value: textOf(item.id), autocomplete: 'off', autocapitalize: 'off', spellcheck: 'true', maxlength: String(PHRASE_MAX),
      'aria-label': `Переклад англійською: ${item.uk}`, placeholder: 'Переклад англійською',
      oninput: event => onInput(item.id, event.target.value), onkeydown: onKey,
    });
    if (input) inputs.set(item.id, { input, error });
    return h('li', null, h('form', { class: full ? 'is-full' : null, novalidate: true, onsubmit: event => { event.preventDefault(); if (!full) pick(item); } },
      h('p', { class: 'miss-uk' }, item.uk),
      input,
      !full && h('button', { type: 'submit', class: 'btn btn-quiet' }, 'У повторення'),
      h('button', { type: 'button', class: 'link', 'aria-label': `Прибрати: ${item.uk}`, onclick: () => remove(item) }, 'Прибрати'),
      error));
  }

  function draw() {
    seen = mark();
    inputs.clear();
    const list = entries();
    const own = picked();
    const full = own.length >= LIMIT;
    fill(news);
    fill(body,
      own.length > 0 && h('section', { class: 'miss-own' },
        h('h2', null, `У повторенні: ${own.length} з ${LIMIT}`),
        h('ul', null, own.map(w => h('li', null, 
          h('span', null, h('strong', { lang: 'en' }, w.en), ` – ${w.uk}`),
          !w.history.length && h('button', { type: 'button', class: 'link', 'aria-label': `Виправити: ${w.en}`, onclick: () => correct(w) }, 'Виправити'))))),
      full && list.length > 0 && h('p', null, 'Трьох слів на тиждень досить. Решта буде у файлі результатів.'),
      list.length > 0 && h('ul', { class: 'miss' }, list.map(item => row(item, full))),
      !list.length && !own.length && h('p', null, 'Записів немає. Згадуєш слово, якого бракувало? Додай його нижче. Якщо ні, урок можна закінчувати.'));
  }

  function finish() {
    const waiting = !warned && picked().length < LIMIT && [...inputs.values()].some(({ input }) => input.value.trim());
    if (waiting) {
      warned = true;
      tell('Переклад вписано, але слово ще не в повторенні. Натисни «У повторення» біля нього або ще раз «Закінчити урок».');
      return;
    }
    done();
  }

  draw();
  return h('div', { class: 'step step-missing' },
    h('p', { class: 'lead' }, `Обери до ${LIMIT} записів, додай переклад, і вони підуть у твоє повторення. Переклад можна пошукати разом.`),
    news, body,
    noteWord(app, ctx, { list: false, onAdd: draw }),
    h('div', { class: 'actions step-actions' },
      h('button', { type: 'button', class: 'btn btn-main', onclick: finish }, 'Закінчити урок')));
}
