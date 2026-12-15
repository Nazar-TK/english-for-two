// «+ слово» під час розмови й вибір слів після неї.
import { fill, h } from '../dom.js';
import { plural } from '../text.js';
import { PERSONAL_PER_WEEK, PICKS_PER_TALK, picksLeft } from '../core/adapt.js';
import {
  addMissing, currentWeek, forgetTyped, forgetWord, lessonKey, pickMissing, saveDraft, weekStatus,
} from '../core/flow.js';
import { button, confirmDelete, markDrawn, stepDraft } from '../steps/parts.js';

// Відкрити можна лише заняття, яке зараз на черзі, тож стан сам знає, де ми.
export function activeLesson(state) {
  const week = currentWeek(state);
  const { next: lesson } = weekStatus(state, week);
  return { week, lesson, key: lessonKey(week, lesson) };
}

export const dictionaryUrl = uk => `https://translate.google.com/?sl=uk&tl=en&text=${encodeURIComponent(uk)}`;

// id слів, узятих у цьому занятті. Лежать у його записі, тож перезавантаження ліміту не обнуляє.
const picked = state => state.lessons[activeLesson(state).key]?.drafts.picked ?? [];

// Скільки слів ще можна взяти зараз і, якщо нуль, який саме ліміт вичерпано: 'week' або 'talk'.
export function pickLimit(state, week) {
  const left = picksLeft(state.missing, week, picked(state).length);
  if (left > 0) return { left, reason: null };
  return { left, reason: picksLeft(state.missing, week, 0) === 0 ? 'week' : 'talk' };
}

// Недописане слово. Воно одне на всі заняття: не дописали в цьому – чекає в наступному.
const unfinishedWord = state => Object.values(state.lessons).map(r => r.drafts.word).find(Boolean) ?? '';
const setWord = (state, key, text) => Object.keys(state.lessons)
  .filter(k => k !== key && state.lessons[k].drafts.word)
  .reduce((s, k) => saveDraft(s, k, 'word', ''), saveDraft(state, key, 'word', text));

// Кнопка, яка на місці стає полем. Екран навколо не чіпає: таймер і розмова йдуть далі.
// onChange викликається, коли слово записано або скасовано.
function wordField(app, onChange = () => {}) {
  const status = h('p', { class: 'hint word-note', role: 'status' });
  const place = h('div', null);
  const { key } = activeLesson(app.state);

  function closed(note = '') {
    const open = button('+ слово', () => opened().focus(), 'btn-quiet');
    fill(place, open);
    status.textContent = note;
    markDrawn();
    return open;
  }

  function opened() {
    const error = h('p', { class: 'error', role: 'alert' });
    const input = h('input', {
      id: 'word', type: 'text', value: unfinishedWord(app.state), maxlength: 200, autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'done',
      oninput: () => app.update(setWord(app.state, key, input.value), { render: false }),
    });
    function save(e) {
      e.preventDefault();
      const uk = input.value.trim();
      if (!uk) {
        error.textContent = 'Впиши слово або скасуй.';
        input.focus();
        return;
      }
      // Слово й порожня чернетка одним збереженням: перезавантаження не запише його двічі.
      const { week } = activeLesson(app.state);
      app.update(setWord(addMissing(app.state, uk, week, app.today()), key, ''), { render: false });
      closed(app.saveFailed ? `«${uk}» додано, але телефон не зберіг. Дивись попередження вгорі.` : `Записано: ${uk}`).focus();
      onChange();
    }
    status.textContent = '';
    fill(place, h('form', { class: 'word-form', onsubmit: save },
      h('label', { for: 'word' }, 'Чого бракує? Впиши українською'),
      input, error,
      h('div', { class: 'marks' },
        h('button', { class: 'btn', type: 'submit' }, 'Записати'),
        button('Скасувати', () => {
          app.update(setWord(app.state, key, ''), { render: false });
          closed().focus();
          onChange();
        }, 'btn-quiet'))));
    markDrawn();
    return input;
  }

  if (unfinishedWord(app.state)) opened();
  else closed();
  return h('div', { class: 'word' }, status, place);
}

// Лежить унизу екрана, під великим пальцем. Став останнім у кроці.
export const missingButton = app => h('div', { class: 'word-bar' }, wordField(app));

const LIMITS = {
  talk: `За це заняття вже взято ${plural(PICKS_PER_TALK, 'слово', 'слова', 'слів')}. Це межа, щоб повторень не стало забагато.`,
  week: `На цьому тижні вже взято ${plural(PERSONAL_PER_WEEK, 'слово', 'слова', 'слів')}. Це межа, щоб повторень не стало забагато.`,
};

// Переклад, початий у попередньому занятті, теж не губимо.
const typedBefore = (state, id) => Object.values(state.lessons).map(r => r.drafts.pick?.texts?.[id]).filter(Boolean).at(-1) ?? '';

// Записані слова: вибрати найпотрібніші, знайти переклад, сказати речення. week – файл тижня цього заняття.
export function pickMissingPanel(app, week) {
  const { key } = activeLesson(app.state);
  const draft = stepDraft(app, key, 'pick', { open: null, texts: {} });
  const el = h('section', { class: 'words', tabindex: '-1' });
  // Слово, не дописане під час розмови.
  let unfinished = Boolean(unfinishedWord(app.state));
  let asking = null;
  let input = null;
  let error = '';

  const typed = id => draft.get().texts[id] ?? typedBefore(app.state, id);

  function redraw(target = () => el) {
    draw();
    markDrawn();
    target()?.focus({ preventScroll: true });
  }

  function pick(id) {
    const en = typed(id).trim();
    if (!/[a-z]/i.test(en)) {
      error = 'Впиши переклад англійською: без нього слово не зможе повернутися в повтореннях.';
      redraw(() => input);
      return;
    }
    error = '';
    if (pickLimit(app.state, week.week).left > 0 && !picked(app.state).includes(id)) {
      // Переклад тепер живе в самому записі, у чернетках він більше не потрібен.
      const next = pickMissing(app.state, id, en, app.today(), week.week);
      app.update(saveDraft(forgetTyped(next, id), key, 'picked', [...picked(next), id]), { render: false });
    }
    redraw();
  }

  const openEntry = ({ id, uk }) => {
    input = h('input', {
      id: `pick-${id}`, type: 'text', lang: 'en', value: typed(id), maxlength: 200, autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'done',
      oninput: e => draft.set({ texts: { ...draft.get().texts, [id]: e.target.value } }),
      // Enter лише ховає клавіатуру: спершу речення вголос, тоді зберігати.
      onkeydown: e => { if (e.key === 'Enter') e.target.blur(); },
    });
    return [
      h('a', { class: 'link', href: dictionaryUrl(uk), target: '_blank', rel: 'noopener noreferrer' }, 'Знайти переклад у словнику'),
      h('label', { for: `pick-${id}` }, 'Англійською'),
      input,
      h('p', { class: 'error', role: 'alert' }, error),
      h('p', null, 'Тепер скажи з цим одне речення вголос.'),
      button('Речення сказано, зберегти', () => pick(id), 'btn-quiet'),
    ];
  };

  const askDelete = ({ id }) => confirmDelete('Видалити? Повернути не вийде.', () => {
    asking = null;
    app.update(forgetWord(app.state, id), { render: false });
    redraw();
  }, () => {
    asking = null;
    redraw();
  });

  function row(entry, left) {
    const { id, uk } = entry;
    const open = left > 0 && draft.get().open === id;
    return h('li', { class: 'word-row' },
      h('p', { class: 'word-uk' }, uk),
      asking === id ? askDelete(entry) : [
        open && openEntry(entry),
        h('div', { class: 'word-acts' },
          left > 0 && !open && button('Взяти', () => {
            error = '';
            draft.set({ open: id });
            redraw(() => input);
          }, 'btn-quiet btn-small'),
          h('button', { class: 'link', type: 'button', onclick: () => {
            asking = id;
            redraw();
          } }, 'Видалити')),
      ]);
  }

  function draw() {
    const { missing } = app.state;
    const waiting = missing.filter(m => m.status === 'new');
    const taken = picked(app.state).map(id => missing.find(m => m.id === id)).filter(Boolean);
    const { left, reason } = pickLimit(app.state, week.week);
    const advice = reason
      ? `${LIMITS[reason]}${waiting.length > 0 ? ` Решта почекає тут до наступного ${reason === 'week' ? 'тижня' : 'разу'}.` : ''}`
      : `Вибери найпотрібніші. Зараз можна взяти ще ${plural(left, 'слово', 'слова', 'слів')}, решта почекає.`;
    fill(el,
      h('h2', null, 'Слова, яких бракувало'),
      unfinished && wordField(app, () => {
        unfinished = false;
        redraw();
      }),
      taken.length > 0 && h('ul', { class: 'word-list' }, taken.map(({ uk, en }) => h('li', { class: 'word-row is-taken' },
        h('p', { class: 'say-line', lang: 'en' }, en),
        h('p', { class: 'hint' }, `${uk}. Повернеться в повтореннях.`)))),
      waiting.length + taken.length === 0 && !unfinished
        ? h('p', { class: 'hint' }, 'Записаних слів немає.')
        : (waiting.length > 0 || reason) && h('p', { class: 'hint' }, advice),
      waiting.length > 0 && h('ul', { class: 'word-list' }, waiting.map(entry => row(entry, left))));
  }

  draw();
  return el;
}
