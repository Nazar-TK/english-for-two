import { fill, h, onLeave } from '../dom.js';
import { backLink, halves } from '../ui.js';
import { formatDay, plural } from '../text.js';
import { currentWeek } from '../core/flow.js';
import { FREE_LIMIT, dueItems } from '../core/review.js';
import { stopSpeaking } from '../device/speech.js';
import { button, guardTaps, markDrawn, stage } from '../steps/parts.js';
import { phrase, recallLeft } from '../steps/recall.js';

const due = app => dueItems(Object.values(app.state.items), app.today(), Infinity);
const home = () => h('a', { class: 'btn', href: '#/' }, 'На головну');

// Повторення поза заняттям. Кожна оцінка зберігається одразу, тож вийти можна будь-коли.
// Фраза з «Не вийшло» повернеться завтра, а не тут-таки.
export function review(app) {
  const screen = h('section', { class: 'screen lesson-screen' });
  const { el, show } = stage();
  guardTaps(screen);
  onLeave(screen, stopSpeaking);

  function start() {
    const place = { ids: due(app).slice(0, FREE_LIMIT).map(i => i.id), at: 0, hint: false };
    const draft = {
      get: () => ({ ...place }),
      set(patch, change) {
        // Та сама фраза вдруге (подвійний дотик) не оцінюється.
        if (patch.at <= place.at) return;
        Object.assign(place, patch);
        if (change) app.update(change(app.state), { render: false });
      },
    };
    function next() {
      const [id] = recallLeft(app.state, draft.get(), app.today());
      if (id) phrase(app, show, { id, week: currentWeek(app.state), draft }, next);
      else end();
    }
    next();
  }

  function end() {
    const left = due(app).length;
    const more = plural(Math.min(left, FREE_LIMIT), 'фразу', 'фрази', 'фраз');
    show(
      h('div', { class: 'cover' }, halves(app.state.profile)),
      h('h2', null, left > 0 ? 'Цю частину повторено' : 'На сьогодні все'),
      h('p', null, left > 0
        ? `Ще ${plural(left, 'фраза чекає', 'фрази чекають', 'фраз чекають')}. Можна зараз, можна іншим разом.`
        : 'Кожна фраза повернеться тоді, коли її саме час згадати.'),
      home(),
      left > 0 && button(`Повторити ще ${more}`, start, 'btn-quiet'));
  }

  function empty() {
    const days = Object.values(app.state.items).map(i => i.dueDay).sort();
    return [
      h('p', { class: 'task' }, 'На сьогодні повторень немає.'),
      h('p', null, days.length > 0
        ? `Найближчі фрази повернуться ${formatDay(days[0])}.`
        : 'Фрази з\'являться тут після першого заняття.'),
      home(),
    ];
  }

  fill(screen, backLink(), h('h1', { class: 'step-name' }, 'Повторення'), el);
  markDrawn();
  if (due(app).length > 0) start();
  else show(empty());
  return screen;
}
