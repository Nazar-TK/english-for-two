import { fill, h } from '../dom.js';
import { plural } from '../text.js';
import { lessonKey, recordHintTask } from '../core/flow.js';
import { buzz, countdown, remaining } from '../device/timer.js';
import { missingButton } from '../views/missing.js';
import { clockFace } from './clockface.js';
import { button, markDrawn, mixed, roleCard, stage, stepDraft, supportPanel } from './parts.js';

// Розмова за ролями. Час «лише англійська» запускають один раз: ні скинути, ні почати знову не можна.
export function roleplay(app, week, lesson, step, done) {
  const { profile, support } = app.state;
  const key = lessonKey(week.week, lesson);
  const { el, show } = stage();
  const draft = stepDraft(app, key, 'roleplay', { endsAt: null, hint: false });
  const total = week.englishOnly * 60;
  const face = clockFace('both', total);
  const status = h('p', { role: 'status' });
  const actions = h('div', { class: 'stack' });
  // Сцену читають перед початком, а під час розмови одразу під годинником потрібні роль і цілі.
  const scene = h('p', null, mixed(step.scene));
  const before = h('div', { class: 'stack' }, status, scene);
  const after = h('div', { class: 'stack' });
  let left = false;

  function finish() {
    if (left) return;
    left = true;
    // Підказки рахуємо як одне завдання на всю розмову.
    draft.set({}, s => recordHintTask(s, key, draft.get().hint));
    done();
  }

  function act(text, action) {
    status.textContent = text;
    fill(actions, action);
    markDrawn();
  }

  const over = () => {
    face.set(0);
    act('Час «лише англійська» вийшов. Договоріть спокійно, далі буде друга спроба.', button('Розмову закінчено', finish));
  };

  function run(endsAt) {
    fill(before, status);
    fill(after, scene);
    if (remaining(endsAt, Date.now()) === 0) {
      over();
      return;
    }
    act('Зірвались на українську? Просто повертайтеся, час іде далі.', button('Розмову закінчено', finish, 'btn-quiet'));
    countdown({
      el: face.el,
      endsAt,
      onTick: face.set,
      onEnd: () => {
        buzz();
        over();
      },
    });
  }

  function start() {
    if (draft.get().endsAt) return;
    const endsAt = Date.now() + total * 1000;
    draft.set({ endsAt });
    run(endsAt);
    // Кнопка стоїть під ролями, а годинник нагорі.
    window.scrollTo(0, 0);
    el.focus({ preventScroll: true });
  }

  face.note('лише англійська');
  show(
    face.el, before,
    roleCard(profile, step[profile], 'Твоя роль'),
    supportPanel(step.support[support] ?? step.support.more, () => {
      if (!draft.get().hint) draft.set({ hint: true });
    }),
    after, actions,
    missingButton(app));

  const { endsAt } = draft.get();
  if (endsAt) run(endsAt);
  else {
    act('Прочитайте ролі, тоді почніть разом, кожен на своєму телефоні.',
      button(`Почати ${plural(week.englishOnly, 'хвилину', 'хвилини', 'хвилин')}`, start));
  }
  return el;
}
