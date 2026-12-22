// «Додати свою фразу»: українською й англійською, перше повторення завтра. Тиждень – той, де наступний урок.
import { fill, h } from '../dom.js';
import { nextLesson } from '../core/course.js';
import { WEEKS } from '../core/program.js';
import { PHRASE_MAX, addPhrase, isPhrase, removePhrase } from '../core/words.js';

const CYRILLIC = /\p{Script=Cyrillic}/u;

export function phraseForm(app) {
  const status = h('p', { class: 'note', role: 'status', tabindex: '-1' });
  const list = h('div');
  const one = (id, label, attrs = {}) => {
    const input = h('input', { type: 'text', id, autocomplete: 'off', oninput: () => fill(status), ...attrs });
    return { input, el: h('div', { class: 'field' }, h('label', { for: id }, label), input) };
  };
  const uk = one('phrase-uk', 'Українською');
  const en = one('phrase-en', 'Англійською', { lang: 'en', autocapitalize: 'off', spellcheck: 'true' });

  function add(event) {
    event.preventDefault();
    const stop = (text, { input }) => {
      fill(status, text);
      input.focus();
    };
    const phrase = { uk: uk.input.value.trim(), en: en.input.value.trim() };
    if (!phrase.uk) return stop('Впиши фразу українською: її покаже картка.', uk);
    if (!phrase.en) return stop('Впиши фразу англійською.', en);
    if (CYRILLIC.test(phrase.en)) return stop('Схоже, увімкнено українську розкладку. Перемкни на англійську.', en);
    // Не обрізаємо мовчки: картка вчила б обрубку.
    for (const field of [uk, en]) {
      if (field.input.value.trim().length > PHRASE_MAX) return stop(`Задовга фраза: до ${PHRASE_MAX} знаків. Розділи її на дві.`, field);
    }
    const next = addPhrase(app.state, phrase, nextLesson(app.state)?.week ?? WEEKS.length, app.today());
    if (next === app.state) return stop('Ця фраза вже є в повторенні.', uk);
    if (app.update(next, { render: false }) === 'stale') return;
    draw();
    uk.input.value = '';
    en.input.value = '';
    stop(`Додано: ${phrase.en} Повториться завтра.`, uk);
  }

  function remove(word) {
    if (app.update(removePhrase(app.state, word.id), { render: false }) === 'stale') return;
    draw();
    fill(status, `Прибрано: ${word.en}`);
    status.focus();
  }

  function draw() {
    const own = Object.values(app.state.words).filter(isPhrase);
    fill(list, own.length > 0 && h('section', { class: 'miss-own' },
      h('h2', null, 'Твої фрази'),
      h('ul', null, own.map(w => h('li', null,
        h('span', null, h('strong', { lang: 'en' }, w.en), ` – ${w.uk}`),
        h('button', { type: 'button', class: 'link', 'aria-label': `Прибрати: ${w.en}`, onclick: () => remove(w) }, 'Прибрати'))))));
  }

  draw();
  return h('details', { class: 'extra' },
    h('summary', null, 'Додати свою фразу'),
    h('p', null, 'Те, що тобі справді треба казати: фраза, яку виправив Claude, або вираз із роботи. Картка покаже українською, англійською згадуєш ти.'),
    h('form', { class: 'phrase-form', novalidate: true, onsubmit: add },
      h('div', { class: 'names' }, uk.el, en.el),
      h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'btn btn-quiet' }, 'Додати в повторення'))),
    status, list);
}
