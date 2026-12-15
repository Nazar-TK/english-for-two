import { h } from '../dom.js';
import { choice } from '../ui.js';
import { finishLesson, lessonKey, saveDraft } from '../core/flow.js';
import { button, stage } from './parts.js';

// Останній крок окремого заняття: сам завершує заняття й веде на головну.
export function summary(app, week, lesson) {
  const key = lessonKey(week.week, lesson);
  const { el, show } = stage();
  const { drafts } = app.state.lessons[key];
  const save = (field, value) => app.update(saveDraft(app.state, key, field, value), { render: false });
  const error = h('p', { class: 'error', role: 'alert' });

  function finish() {
    const rec = app.state.lessons[key];
    if (rec?.status !== 'active') return;
    const { ease = null, summary: text = '' } = rec.drafts;
    if (!ease) {
      error.textContent = 'Обери число від 1 до 5, тоді завершуй.';
      return;
    }
    app.update(finishLesson(app.state, week, lesson, { ease, summary: text.trim() }, app.today()), { render: false });
    app.go('#/');
  }

  show(
    h('div', { class: 'field' },
      h('p', { class: 'task' }, 'Наскільки легко було говорити?'),
      choice('ease', 'Легкість від 1 до 5', [1, 2, 3, 4, 5].map(n => [n, String(n)]), drafts.ease, n => {
        error.textContent = '';
        save('ease', n);
      }),
      h('p', { class: 'hint' }, '1 – дуже важко, 5 – легко')),
    h('div', { class: 'field' },
      h('label', { class: 'task', for: 'summary' }, 'Що наступного разу скажеш інакше?'),
      h('textarea', {
        id: 'summary', rows: 3, value: drafts.summary ?? '', oninput: e => save('summary', e.target.value),
      }),
      h('p', { class: 'hint' }, 'Вистачить одного речення. Можна пропустити.')),
    error,
    button('Завершити заняття', finish));
  return el;
}
