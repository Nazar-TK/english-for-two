// Крок «Переказ»: доріжка next розповідає за планом, друга слухає й шукає неправду серед трьох речень.
// Речень у файлі немає: розповідь щоразу інша, тож їх складає оповідач.
import { h, mixed } from '../dom.js';
import { noteWord } from '../parts/note-word.js';
import { sideOf } from '../parts/side-pick.js';

export function retellStep(app, ctx, done) {
  const { task, points } = ctx.data.retell;
  return h('div', { class: 'step step-retell' },
    sideOf(app) === 1
      ? [
        h('p', { class: 'goal' }, mixed(task)),
        h('ul', { class: 'facts is-plain' }, points.map(p => h('li', null, mixed(p)))),
        h('p', { class: 'pick-start' }, 'Говори хвилини дві, простими реченнями. Потім скажи три прості речення про свою розповідь. Одне – неправда.'),
      ]
      : [
        h('p', { class: 'goal' }, 'Слухай. Потім почуєш три речення. Яке з них неправда?'),
        h('p', { class: 'pick-start' }, 'Не розумієш – перепитай: ', h('span', { lang: 'en' }, 'Can you say that again?')),
      ],
    noteWord(app, ctx),
    h('div', { class: 'actions step-actions' },
      h('button', { type: 'button', class: 'btn btn-main', onclick: () => done() }, 'Далі: друга спроба')));
}
