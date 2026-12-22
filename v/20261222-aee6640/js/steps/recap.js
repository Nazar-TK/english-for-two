// Крок «Повторення правила»: шість нових речень на правило попереднього заняття.
// Перша відповідь іде в статистику того правила, але не судить його: це роблять «Вправи» його уроку.
import { fill, h, mixed } from '../dom.js';
import { firstResults } from '../core/practice.js';
import { programOf } from '../core/program.js';
import { recordAnswers } from '../core/rules.js';
import { lexiconFor, tenseLine } from '../parts/task.js';
import { readSheet, sheetDone, sheetView } from '../parts/sheet.js';

export function recapStep(app, ctx, done) {
  const { key, data } = ctx;
  const tasks = data.recap ?? [];
  const lexicon = ctx.lexicon ?? lexiconFor(ctx.file);
  const root = h('div', { class: 'step step-recap' });
  const topic = programOf(app.state).topicTitle(tasks[0]?.topic) ?? '';
  const next = () => h('div', { class: 'next' },
    h('p', null, h('strong', null, 'Правило минулого уроку повторено.')),
    h('button', { type: 'button', class: 'btn btn-main', onclick: () => done() }, 'Далі: слова теми'));

  function draw() {
    if (sheetDone(readSheet(app.state, key, 'recap', tasks))) {
      fill(root, next());
      return;
    }
    fill(root,
      h('p', { class: 'lead' }, 'Шість речень на правило минулого уроку: «', mixed(topic), '». Спершу згадай сам, потім перевір.'),
      sheetView(app, {
        key, field: 'recap', tasks, retry: true, lexicon, grammar: ctx.grammar, lineOf: task => tenseLine(ctx.topics, task),
        finish: (state, run) => recordAnswers(state, firstResults(run), app.today()),
        onDone: () => { draw(); root.querySelector('.next .btn')?.focus(); },
      }));
  }

  draw();
  return root;
}
