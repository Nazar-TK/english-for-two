// Крок «Різна інформація»: кожен бачить лише свою сторону. Чернетка: { side: 0 | 1 | null, open }, open – відповідь відкрито.
// Фактів другої сторони на сторінці немає взагалі, відповіді – доки її не відкрили.
import { fill, h, mixed } from '../dom.js';
import { sidePick, whoStarts } from '../parts/side-pick.js';
import { noteWord } from '../parts/note-word.js';

const CYRILLIC = /\p{Script=Cyrillic}/u;

// «Ryan: dogs – yes» – про кого, тоді факт. Англійське – те, що кажуть уголос.
function fact(text) {
  if (CYRILLIC.test(text)) return h('li', null, mixed(text));
  const [, who, rest] = /^([^:]{1,30}:)( .+)$/.exec(text) ?? [];
  return h('li', { class: 'is-en', lang: 'en' }, who ? [h('strong', null, who), rest] : text);
}

export function infogapStep(app, ctx, done) {
  const { goal, sides, answer } = ctx.data.infogap;
  const next = h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => done() }, 'Далі: рольова гра');
  // Головна дія на екрані одна: спершу відповідь, потім «Далі».
  const lead = on => {
    next.classList.toggle('btn-main', on);
    next.classList.toggle('btn-quiet', !on);
  };

  function answerView(draft, save) {
    const box = h('section', { class: 'gap-answer' });
    const button = (main, text, onclick) => h('button', { type: 'button', class: `btn ${main ? 'btn-main' : 'btn-quiet'}`, onclick }, text);
    const focus = () => box.querySelector('h2')?.focus();
    const shown = () => fill(box,
      h('h2', { tabindex: '-1' }, 'Відповідь'),
      h('ul', null, answer.map(a => h('li', null, mixed(a)))));
    const closed = () => fill(box, button(true, 'Показати відповідь', () => {
      ask();
      focus();
    }));
    const ask = () => fill(box,
      h('h2', { tabindex: '-1' }, 'Ви обоє вже домовилися про відповідь?'),
      h('div', { class: 'actions' },
        button(false, 'Так, показати', () => {
          if (!save({ open: true })) return;
          shown();
          lead(true);
          focus();
        }),
        button(false, 'Ще ні', () => {
          closed();
          box.querySelector('button')?.focus();
        })));
    lead(draft.open === true);
    if (draft.open === true) shown();
    else closed();
    return box;
  }

  return h('div', { class: 'step step-infogap' },
    h('p', { class: 'goal' }, mixed(goal)),
    sidePick(app, {
      key: ctx.key, field: 'infogap', kind: 'side', options: sides,
      view: (side, draft, save) => [
        h('p', { class: 'pick-start' }, whoStarts(app, side), ' Візьми папір: записуй, що каже партнер.'),
        h('div', { class: 'cards' },
          h('section', null, h('h2', null, 'Що знаєш ти'), h('ul', { class: 'facts' }, sides[side].facts.map(fact))),
          h('section', null, h('h2', null, 'Як питати'), h('ul', { class: 'facts' }, sides[side].ask.map(fact)))),
        answerView(draft, save),
      ],
    }),
    noteWord(app, ctx),
    h('div', { class: 'actions step-actions' },
      next));
}
