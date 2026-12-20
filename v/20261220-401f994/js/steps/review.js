// Крок «Слова на повторення»: до 15 слів, час яких настав.
import { h } from '../dom.js';
import { LESSON_LIMIT } from '../core/words.js';
import { lessonStore } from '../parts/sheet.js';
import { freshRun } from '../parts/word-run.js';

export function reviewStep(app, ctx, done) {
  const go = () => h('button', { type: 'button', class: 'btn btn-main', onclick: () => done() }, 'До перевірки');
  return h('div', { class: 'step step-review' }, freshRun(app, {
    store: lessonStore(ctx.key, 'review'),
    limit: LESSON_LIMIT,
    none: () => h('div', { class: 'next' },
      h('p', null, Object.keys(app.state.words).length
        ? 'На сьогодні повторювати нічого.'
        : 'Повторювати ще нічого. Слова з уроку з\'являться тут наступного дня.'),
      go()),
    end: totals => h('div', { class: 'next' }, h('div', null, totals), go()),
  }, ctx.file));
}
