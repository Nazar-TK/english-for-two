import { h } from '../dom.js';
import { LETTER, partnerOf } from '../ui.js';
import { finishLesson, lessonKey } from '../core/flow.js';
import { pickMissingPanel } from '../views/missing.js';
import { button, roleCard, stage, stepDraft } from './parts.js';

// Останній крок парного заняття: обмін ролями, тоді слова. Сам завершує заняття й веде на головну.
export function again(app, week, lesson) {
  const key = lessonKey(week.week, lesson);
  const { el, show } = stage();
  const draft = stepDraft(app, key, 'again', { words: false });
  // Єдине місце, де показуємо дані іншої сторони: ролями помінялися.
  const other = partnerOf(app.state.profile);
  const talk = week.lessons.find(l => l.lesson === lesson).steps.find(s => s.type === 'roleplay');

  function open() {
    if (draft.get().words) words();
    else swapped();
  }

  const to = words => {
    draft.set({ words });
    open();
  };

  const swapped = () => show(
    h('p', { class: 'task' }, 'Поміняйтеся ролями й зіграйте ще раз місце, яке було найважчим.'),
    talk && roleCard(other, talk[other], `Тепер ти за ${LETTER[other]}`),
    button('До слів', () => to(true)));

  const words = () => show(
    pickMissingPanel(app, week),
    button('Завершити заняття', finish),
    button('Назад до ролей', () => to(false), 'btn-quiet'));

  function finish() {
    if (app.state.lessons[key]?.status !== 'active') return;
    app.update(finishLesson(app.state, week, lesson, { ease: null, summary: '' }, app.today()), { render: false });
    app.go('#/');
  }

  open();
  return el;
}
