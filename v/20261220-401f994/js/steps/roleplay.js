// Крок «Рольова гра»: ситуація, своя роль, фрази; таймер, запасна гра й завдання для Claude – за бажанням.
// Чернетка: roleplay { side }, timer – у parts/talk-timer.js.
import { fill, h, mixed } from '../dom.js';
import { copyText } from '../platform.js';
import { PAIR_STEPS } from '../core/course.js';
import { sidePick, whoStarts } from '../parts/side-pick.js';
import { noteWord } from '../parts/note-word.js';
import { talkTimer } from '../parts/talk-timer.js';

const MINUTES = PAIR_STEPS.find(s => s.id === 'roleplay').minutes;

function claudeTask(text) {
  const status = h('p', { class: 'note', role: 'status' });
  const body = h('div', { class: 'claude-text' }, text);
  const copy = async () => {
    if (await copyText(text)) {
      fill(status, 'Скопійовано. Встав у Claude й увімкни голосову розмову.');
      return;
    }
    window.getSelection?.()?.selectAllChildren(body);
    fill(status, 'Браузер не дав скопіювати. Текст виділено: натисни Cmd+C або Ctrl+C.');
  };
  return h('details', { class: 'extra' },
    h('summary', null, 'Завдання для розмови з Claude'),
    h('p', null, 'Необов\'язково, для кожного окремо: ще одна розмова на ту саму тему, голосом.'),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn btn-quiet', onclick: copy }, 'Скопіювати завдання'), status),
    body);
}

export function roleplayStep(app, ctx, done) {
  const { roleplay, game, claude } = ctx.data;
  const { scene, roles } = roleplay;
  return h('div', { class: 'step step-roleplay' },
    h('p', { class: 'goal' }, mixed(scene)),
    sidePick(app, {
      key: ctx.key, field: 'roleplay', kind: 'role', options: roles,
      view: side => [h('p', { class: 'pick-start' }, whoStarts(app, side)), h('div', { class: 'cards' },
        h('section', null, h('h2', null, 'Хто ти й чого хочеш'), h('ul', { class: 'facts is-plain' }, roles[side].goals.map(g => h('li', null, mixed(g))))),
        h('section', null, h('h2', null, 'Готові фрази'), h('ul', { class: 'facts' }, roles[side].phrases.map(p => h('li', null, mixed(p))))))],
    }),
    talkTimer(app, { key: ctx.key, minutes: MINUTES }),
    noteWord(app, ctx),
    h('details', { class: 'extra' },
      h('summary', null, 'Запасна гра: ', mixed(game.title), `, близько ${game.minutes} хвилин`),
      h('ol', null, game.text.map(t => h('li', null, mixed(t))))),
    claudeTask(claude),
    h('div', { class: 'actions step-actions' },
      h('button', { type: 'button', class: 'btn btn-main', onclick: () => done() }, 'Далі: друга спроба')));
}
