// Крок «Правило»: пояснення по кроках, після кожного приклади й коротке питання.
// Якщо в перевірці все правильно, пояснення згорнуте, але його можна відкрити.
import { fill, h, mixed } from '../dom.js';
import { saveDraft } from '../core/course.js';
import { firstResults } from '../core/practice.js';
import { marked } from '../parts/marked.js';
import { timeline } from '../parts/timeline.js';
import { sayButton } from '../parts/say.js';
import { lexiconFor } from '../parts/task.js';
import { readSheet, sheetDone, sheetSettled, sheetView } from '../parts/sheet.js';

const questionField = q => `q-${q.id}`;

export function ruleStep(app, ctx, done) {
  const { key, data } = ctx;
  const steps = data.rule;
  const lexicon = ctx.lexicon ?? lexiconFor(ctx.file);
  const root = h('div', { class: 'step step-rule' });
  const drafts = () => app.state.lessons[key]?.drafts ?? {};
  const answered = i => sheetSettled(readSheet(app.state, key, questionField(steps[i].question), [steps[i].question]));
  const opened = () => Math.min(Math.max(Number(drafts().rule?.open) || 1, 1), steps.length);

  const check = readSheet(app.state, key, 'check', data.check);
  // «Я це знаю» не вдалося: пояснення потрібне повністю, навіть після 3 з 3.
  const knownFailed = sheetDone(readSheet(app.state, key, 'known', data.hard)) && !app.state.lessons[key]?.known;
  const collapsed = !knownFailed && sheetSettled(check) && firstResults(check.run).filter(r => r.ok).length === data.check.length;

  function part(step, i, { last }) {
    const q = step.question;
    return h('section', { class: 'rule-part' },
      h('h2', { tabindex: '-1' }, `${i + 1}. `, mixed(step.title)),
      step.text.map(t => h('p', null, marked(t))),
      h('ul', { class: 'examples' }, step.examples.map(ex => h('li', null,
        h('p', { lang: 'en' }, h('span', null, marked(ex.en)), app.player ? sayButton(app.player, ex.en, 'f') : null),
        h('p', null, mixed(ex.uk))))),
      step.timeline && h('div', { class: 'rule-line' }, timeline(step.timeline)),
      h('div', { class: 'rule-q' },
        h('h3', null, 'Перевір себе'),
        sheetView(app, {
          key, field: questionField(q), tasks: [q], retry: true, oneSheet: true, lexicon,
          onDone: () => {
            if (collapsed) return;
            draw();
            root.querySelector(last ? '.rule-done .btn-main' : '.rule-more')?.focus();
          },
        })));
  }

  function more() {
    const open = opened();
    if (open >= steps.length || !answered(open - 1)) return;
    if (app.update(saveDraft(app.state, key, 'rule', { open: open + 1 }), { render: false }) === 'stale') return;
    draw();
    const titles = root.querySelectorAll?.('.rule-part h2');
    titles?.[open]?.focus();
  }

  const finish = () => h('div', { class: 'actions rule-done' },
    h('button', { type: 'button', class: 'btn btn-main', onclick: () => done() }, 'До вправ'));

  function draw() {
    if (collapsed) {
      fill(root,
        h('p', { class: 'lead' }, 'У перевірці все правильно, тож пояснення згорнуте. Відкрий його, якщо хочеш освіжити правило.'),
        h('details', { class: 'rule-fold' },
          h('summary', null, 'Пояснення правила'),
          steps.map((s, i) => part(s, i, { last: i === steps.length - 1 }))),
        finish());
      return;
    }
    const open = opened();
    const ready = answered(open - 1);
    fill(root,
      h('p', { class: 'lead' }, 'Крок за кроком: пояснення, приклади й коротке питання після кожного кроку.'),
      steps.slice(0, open).map((s, i) => part(s, i, { last: i === steps.length - 1 })),
      ready && (open < steps.length
        ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn btn-main rule-more', onclick: more }, 'Далі'))
        : finish()));
  }

  draw();
  return root;
}
