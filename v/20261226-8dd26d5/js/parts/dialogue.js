// Діалог: озвучка з підсвіткою поточної репліки, запитання до нього, текст і переклад за бажанням.
import { fill, h } from '../dom.js';
import { markPhrases } from '../core/words.js';
import { SLOW, sayDialogue } from './say.js';

// Чи є в діалозі що слухати.
export const canHear = (app, { lines }, voices) => Boolean(app.player && sayDialogue(app.player, lines, voices));

// phrases – вирази уроку: де вони стоять дослівно, там позначені. questions – елемент між кнопками й текстом.
// open – чи текст відкрито (без озвучки він відкритий завжди); onOpen() – натиснуто «Показати текст».
// view.openText() відкриває текст ззовні: звук, якщо він іде, не переривається.
export function dialogueView(app, { lines }, voices, phrases = [], { open = true, onOpen = () => {}, questions = null } = {}) {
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
  const say = look => app.player && sayDialogue(app.player, lines, voices, { onLine, ...look });
  const text = h('div');
  const actions = h('div', { class: 'actions' }, say(), say({ rate: SLOW, label: 'Повільніше' }));
  const peek = h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => {
    onOpen();
    view.openText();
  } }, 'Показати текст');
  const show = () => fill(text, h('div', { class: 'actions' }, toggle), h('ol', { class: 'lines' }, items));
  if (open || !canHear(app, { lines }, voices)) show();
  else actions.append(peek);
  const view = h('div', { class: 'dialogue' }, actions, questions, text);
  view.openText = () => {
    if (toggle.isConnected) return;
    peek.remove();
    show();
    toggle.focus();
  };
  return view;
}
