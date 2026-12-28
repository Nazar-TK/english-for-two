// «+ слово»: під час розмови записати українською, чого бракувало. Записи лежать у state.missing до кроку «Слова, яких бракувало».
// Недописане – в drafts.note, спільне для кроків, тож теж переживає перезавантаження.
import { fill, h } from '../dom.js';
import { saveDraft } from '../core/course.js';
import { addMissing, removeMissing } from '../core/words.js';

const MAX = 80;

// list – показувати записане з кнопками «Прибрати»; onAdd() – після нового запису.
export function noteWord(app, ctx, { list = true, onAdd = () => {} } = {}) {
  const { key, week } = ctx;
  const stored = () => {
    const text = app.state.lessons[key]?.drafts?.note;
    return typeof text === 'string' ? text : '';
  };
  let seen = stored();
  const status = h('p', { class: 'note', role: 'status' });
  const items = h('ul', { class: 'note-list' });
  const input = h('input', {
    type: 'text', id: 'note-word', value: seen, maxlength: MAX, autocomplete: 'off',
    oninput: event => {
      fill(status);
      // В іншій вкладці теж щось пишуть: її текст не затираємо, свій тут лишається в полі.
      if (stored() !== seen) return;
      if (app.update(saveDraft(app.state, key, 'note', event.target.value), { render: false }) !== 'stale') seen = stored();
    },
  });

  function add(event) {
    event.preventDefault();
    const text = input.value.trim();
    input.focus();
    if (!text) {
      fill(status, 'Впиши слово або вираз українською.');
      return;
    }
    const next = addMissing(app.state, text, week, app.today());
    if (next === app.state) {
      fill(status, 'Це вже записано.');
      return;
    }
    const mine = stored() === seen;
    if (app.update(mine ? saveDraft(next, key, 'note', '') : next, { render: false }) === 'stale') return;
    if (mine) seen = '';
    input.value = '';
    draw();
    fill(status, `Записано: ${text}`);
    onAdd();
  }

  function remove(id) {
    if (app.update(removeMissing(app.state, id), { render: false }) === 'stale') return;
    draw();
    fill(status, 'Запис прибрано.');
    input.focus();
  }

  function draw() {
    if (!list) return;
    fill(items, app.state.missing.filter(m => m.week === week).map(m => h('li', null,
      h('span', null, m.uk),
      h('button', { type: 'button', class: 'link', 'aria-label': `Прибрати: ${m.uk}`, onclick: () => remove(m.id) }, 'Прибрати'))));
  }

  draw();
  return h('section', { class: 'note-word' },
    h('form', { novalidate: true, onsubmit: add },
      h('label', { for: 'note-word' }, 'Бракує слова? Запиши українською й говори далі'),
      h('div', { class: 'note-row' }, input, h('button', { type: 'submit', class: 'btn btn-quiet' }, '+ слово'))),
    status,
    list && items);
}
