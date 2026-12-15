import { h } from '../dom.js';
import { button, line, mixed, stage } from './parts.js';

// Єдине місце, де партнери виправляють одне одного: лише правило тижня й лише однією фразою.
export function retry(app, week, lesson, step, done) {
  const { el, show } = stage();
  const { title, card } = week.rule;
  show(
    h('p', { class: 'task' }, 'Поверніться до розмови на кілька реплік. Почуєш помилку на правило тижня, скажи лише:'),
    line('Try that again?'),
    h('p', { class: 'hint' }, 'Інших помилок не чіпаємо.'),
    h('section', { class: 'fix' },
      h('h2', null, 'Що слухати'),
      h('p', { class: 'hint' }, mixed(title)),
      h('p', null, mixed(card.listenFor)),
      h('ul', { class: 'forms' }, card.examples.map(({ wrong, right }) => h('li', null,
        h('p', { class: 'fix-wrong', lang: 'en' }, h('del', null, wrong)),
        h('p', { class: 'say-line', lang: 'en' }, right))))),
    h('div', { class: 'cue' },
      h('p', null, 'Сьогодні без виправлень? Кожен може сказати, пояснювати не треба:'),
      h('p', { class: 'say-line', lang: 'en' }, 'No corrections today.')),
    button('Далі', done));
  return el;
}
