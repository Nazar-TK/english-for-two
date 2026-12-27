// Крок «Слова на повторення»: до 15 слів, час яких настав. Якщо таких немає, а сьогодні вже були нові слова
// іншого уроку, – розминка з ними без оцінки: розклад повторень вона не змінює.
import { h } from '../dom.js';
import { isRepeat } from '../core/program.js';
import { LESSON_LIMIT, warmupWords } from '../core/words.js';
import { lessonStore } from '../parts/sheet.js';
import { freshRun, wordRun } from '../parts/word-run.js';

// Початок id слів цього уроку (w1-l2-, n1-l2-): їх додає крок «Слова теми» цього ж уроку.
const prefixOf = data => (data.words?.[0]?.id ?? '').replace(/[^-]*$/, '') || '\u0000';

export function reviewStep(app, ctx, done) {
  const next = isRepeat(ctx.week) ? 'Далі: діалог на слух'
    : app.state.lessons[ctx.key]?.recap ? 'Далі: повторення правила' : 'Далі: слова теми';
  const go = () => h('button', { type: 'button', class: 'btn btn-main', onclick: () => done() }, next);
  const prefix = prefixOf(ctx.data);
  const warmup = () => h('div', null,
    h('p', { class: 'lead' }, h('strong', null, 'Розминка без оцінки. '), 'Сьогодні вже були нові слова. Пробіжи їх ще раз: на розклад повторень це не впливає.'),
    wordRun(app, {
      store: lessonStore(ctx.key, 'warmupWords'),
      limit: LESSON_LIMIT,
      graded: false,
      pick: (state, today) => warmupWords(state, today, prefix, LESSON_LIMIT),
      none: () => h('div', { class: 'next' }, h('p', null, 'Розминку пройдено.'), go()),
      end: totals => h('div', { class: 'next' }, h('div', null, totals), go()),
    }));
  return h('div', { class: 'step step-review' }, freshRun(app, {
    store: lessonStore(ctx.key, 'review'),
    limit: LESSON_LIMIT,
    none: () => (warmupWords(app.state, app.today(), prefix, LESSON_LIMIT).length || app.state.lessons[ctx.key]?.drafts?.warmupWords
      ? warmup()
      : h('div', { class: 'next' },
        h('p', null, 'Нових слів на повторення ще немає: слово з\'являється тут наступного дня після уроку.'),
        go())),
    end: totals => h('div', { class: 'next' }, h('div', null, totals), go()),
  }, ctx.file));
}
