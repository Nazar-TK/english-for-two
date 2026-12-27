import { h } from '../dom.js';
import { askPersist } from '../platform.js';
import { emptyState } from '../core/store.js';
import { nameFields } from '../parts/names.js';
import { restorePanel } from '../parts/restore.js';
import { trackPick } from '../parts/track-pick.js';

// Лінія часу: про що весь курс. Колір часу завжди підписано словом.
const TIMES = [
  ['past', 'було', 'We ', 'studied', ' English at school.'],
  ['now', 'зараз', 'We', '\'re learning', ' it together.'],
  ['future', 'буде', 'We', '\'ll speak', ' it on our next trip.'],
];
const axis = () => h('ol', { class: 'axis', 'aria-label': 'Три часи на одній лінії' }, TIMES.map(([id, label, before, verb, after]) =>
  h('li', { class: `is-${id}` },
    h('p', { class: 'axis-say', lang: 'en' }, before, h('strong', null, verb), after),
    h('p', { class: 'axis-name' }, label))));

// Перший екран: два імені й доріжка, і курс починається.
export function welcome(app) {
  const names = nameFields(null);
  const tracks = trackPick();
  const submit = event => {
    event.preventDefault();
    // Імена читаємо другими: якщо бракує всього, фокус лишається в першому порожньому полі.
    const track = tracks.read();
    const value = names.read();
    if (!value || !track) return;
    if (app.update(emptyState(value.name, value.partner, app.today(), track), { render: false }) === 'stale') return;
    askPersist();
    app.go('#/');
  };

  const start = h('button', { class: 'btn btn-main', type: 'submit' }, 'Почати');
  // Головна дія на екрані одна: коли копію знайдено, це «Відновити прогрес».
  const onFound = found => {
    start.classList.toggle('btn-main', !found);
    start.classList.toggle('btn-quiet', found);
  };

  return h('div', { class: 'welcome' },
    h('main', { class: 'welcome-sheet' },
      h('h1', null, 'Англійська удвох'),
      h('p', { class: 'lead' }, '20 тижнів розмовної англійської: щотижня три уроки окремо й одна розмова разом.'),
      app.broken && h('div', { class: 'caution', role: 'alert' },
        h('p', null, h('strong', null, 'Збережений прогрес не відкрився')),
        h('p', null, 'Дані курсу в цьому браузері пошкоджено. Якщо є копія, віднови прогрес із неї. Якщо немає, спершу скажи тому, хто веде курс: можливо, дані ще вдасться врятувати.')),
      h('form', { class: 'start', novalidate: true, onsubmit: submit },
        names.el,
        tracks.el,
        start),
      h('p', { class: 'note' }, 'Імена й прогрес лежать лише в цьому браузері, сайт нікуди їх не надсилає.'),
      h('p', { class: 'note only-phone' }, 'На телефоні зручно читати граматику. Прогрес тут окремий від ноутбука.'),
      h('details', { class: 'fold', open: Boolean(app.broken) },
        h('summary', null, 'Відновити прогрес із копії'),
        restorePanel(app, { onFound }))),
    axis());
}
