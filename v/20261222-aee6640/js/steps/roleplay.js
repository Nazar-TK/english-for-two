// Крок «Рольова гра»: ситуація, своя роль, фрази; таймер, запасна гра й завдання для Claude – за бажанням.
// Чернетка: roleplay { side }, timer – у parts/talk-timer.js.
import { h, mixed } from '../dom.js';
import { PAIR_STEPS } from '../core/course.js';
import { claudeTask } from '../parts/claude-task.js';
import { helpCard, sideOf, sidePick, whoStarts } from '../parts/side-pick.js';
import { noteWord } from '../parts/note-word.js';
import { talkTimer } from '../parts/talk-timer.js';

const MINUTES = PAIR_STEPS.find(s => s.id === 'roleplay').minutes;

// Запасна гра: тут і на сторінці пройденого уроку.
export const spareGame = (game, note = null) => h('details', { class: 'extra' },
  h('summary', null, 'Запасна гра: ', mixed(game.title), `, близько ${game.minutes} хвилин`),
  note && h('p', null, note),
  h('ol', null, game.text.map(t => h('li', null, mixed(t)))));

export function roleplayStep(app, ctx, done) {
  const { roleplay, game, claude } = ctx.data;
  const { scene, roles } = roleplay;
  return h('div', { class: 'step step-roleplay' },
    h('p', { class: 'goal' }, mixed(scene)),
    sidePick(app, {
      key: ctx.key, field: 'roleplay', kind: 'role', options: roles,
      view: side => [h('p', { class: 'pick-start' }, whoStarts(app, side)), h('div', { class: 'cards' },
        h('section', null, h('h2', null, 'Хто ти й чого хочеш'), h('ul', { class: 'facts is-plain' }, roles[side].goals.map(g => h('li', null, mixed(g))))),
        helpCard(side, 'Готові фрази', roles[side].phrases.map(p => h('li', null, mixed(p)))))],
    }),
    talkTimer(app, { key: ctx.key, minutes: MINUTES }),
    noteWord(app, ctx),
    spareGame(game),
    claudeTask(claude, 'Завдання для розмови з Claude', 'Необов\'язково, для кожного окремо: ще одна розмова на ту саму тему, голосом.',
      sideOf(app) === 1 && [' Хочеш складніше – скажи на початку: ', h('span', { lang: 'en' }, 'Harder, please.')]),
    h('div', { class: 'actions step-actions' },
      h('button', { type: 'button', class: 'btn btn-main', onclick: () => done() }, 'Далі: переказ')));
}
