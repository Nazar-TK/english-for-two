// Діалог: репліки, озвучка з підсвіткою поточної, переклад за бажанням. listenFirst – текст лише після кнопки, якщо є що слухати.
import { fill, h } from '../dom.js';
import { markPhrases } from '../core/words.js';
import { sayDialogue } from './say.js';

// phrases – вирази уроку: де вони стоять дослівно, там позначені.
export function dialogueView(app, { lines }, voices, phrases = [], { listenFirst = false } = {}) {
  const translations = lines.map(l => h('p', { class: 'line-uk', hidden: true }, l.uk));
  const items = lines.map((l, i) => h('li', { class: 'line' },
    h('p', { class: 'line-who', lang: 'en' }, l.who),
    h('div', null, h('p', { class: 'line-en', lang: 'en' }, markPhrases(l.en, phrases).map(s => (s.on ? h('mark', null, s.text) : s.text))), translations[i])));
  // Своя функція на кожен діалог: пізнє onLine(null) попереднього цей не зачепить.
  const onLine = now => items.forEach((item, i) => item.classList.toggle('is-on', i === now));
  const toggle = h('button', {
    type: 'button', class: 'btn btn-quiet', 'aria-pressed': 'false',
    onclick: () => {
      const on = translations[0].hidden;
      for (const t of translations) t.hidden = !on;
      toggle.setAttribute('aria-pressed', String(on));
    },
  }, 'Переклад');
  const say = app.player && sayDialogue(app.player, lines, voices, { onLine });
  const text = h('div');
  const actions = h('div', { class: 'actions' }, say);
  function show() {
    actions.append(toggle);
    fill(text, h('ol', { class: 'lines' }, items));
  }
  if (listenFirst && say) {
    const open = h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => {
      open.remove();
      show();
      toggle.focus();
    } }, 'Показати текст');
    actions.append(open);
  } else show();
  return h('div', { class: 'dialogue' }, actions, text);
}
