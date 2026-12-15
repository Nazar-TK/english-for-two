import { h } from '../dom.js';
import { clock } from '../device/timer.js';
import { button, mixed, stage } from './parts.js';

// Посилання на потрібну секунду. Час уміємо передати лише YouTube.
export function excerptUrl(url, start) {
  const link = new URL(url);
  if (!/(^|\.)(youtube\.com|youtu\.be)$/.test(link.hostname)) return url;
  link.searchParams.set('t', `${start}s`);
  return link.href;
}

export function excerpt(app, week, lesson, step, done) {
  const { el, show } = stage();
  const next = button('Далі', done, 'btn-quiet');
  const open = h('a', {
    class: 'btn', href: excerptUrl(step.url, step.start), target: '_blank', rel: 'noopener noreferrer',
    // Після перегляду головною стає кнопка «Далі».
    onclick: () => {
      open.classList.add('btn-quiet');
      next.classList.remove('btn-quiet');
    },
  }, 'Відкрити уривок');
  show(
    h('p', { class: 'task' }, `Слухай з ${clock(step.start)} до ${clock(step.end)}, двічі. Спершу просто зрозумій, про що мова, а тоді лови ці фрази:`),
    h('ul', { class: 'forms catch' }, step.listenFor.map(text => h('li', { class: 'say-line', lang: 'en' }, text))),
    h('p', null, mixed(step.about)),
    open,
    h('p', { class: 'hint' }, `Відкриється поза сайтом. Зупини на ${clock(step.end)} і повертайся сюди.`),
    next);
  return el;
}
