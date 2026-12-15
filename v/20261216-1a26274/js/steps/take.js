import { h } from '../dom.js';
import { introduce, lessonKey } from '../core/flow.js';
import { button, count, line, mixed, speakButton, stage, stepDraft } from './parts.js';

export function take(app, week, lesson, step, done) {
  const key = lessonKey(week.week, lesson);
  const { el, show } = stage();
  const draft = stepDraft(app, key, 'take', { at: 0 });

  app.update(introduce(app.state, week, lesson, app.today()), { render: false });
  const ids = app.state.lessons[key].introduced ?? [];

  function next() {
    const { at } = draft.get();
    const id = ids[at];
    if (!id) {
      show(
        h('p', { class: 'task' }, ids.length > 0 ? 'Усі нові фрази взято.' : 'Нових фраз на сьогодні немає.'),
        button('Далі', done));
      return;
    }
    const item = week.items.find(i => i.id === id) ?? app.state.items[id];
    show(
      count('Нове', at + 1, ids.length),
      h('div', { class: 'answer' }, line(item.en), speakButton(item.example ? `${item.en} ${item.example}` : item.en)),
      h('p', null, mixed(item.uk)),
      item.example && h('p', { class: 'say-line', lang: 'en' }, item.example),
      item.register === 'informal' && h('p', { class: 'hint' }, 'Розмовне: для друзів і знайомих, не для офіційного листа.'),
      h('p', null, 'Скажи з цим одне речення про себе.'),
      button('Сказано про себе', () => {
        draft.set({ at: at + 1 });
        if (at + 1 < ids.length) next();
        else done();
      }));
  }

  next();
  return el;
}
