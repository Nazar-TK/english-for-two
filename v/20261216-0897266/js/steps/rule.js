import { h } from '../dom.js';
import { lessonKey, recordRuleResult } from '../core/flow.js';
import { button, count, line, mixed, sayAndCheck, speakButton, stage, stepDraft } from './parts.js';

export function rule(app, week, lesson, step, done) {
  const key = lessonKey(week.week, lesson);
  const { el, show } = stage();
  const draft = stepDraft(app, key, 'rule', { read: false });
  const { title, when, how, mistake, prompts } = week.rule;
  const { small } = week;

  const explain = () => show(
    h('h2', null, mixed(title)),
    h('p', null, mixed(when)),
    h('div', { class: 'fix' },
      h('p', null, 'Часта помилка'),
      h('p', { class: 'fix-wrong', lang: 'en' }, h('del', null, mistake.wrong)),
      h('p', null, 'Правильно'),
      line(mistake.right),
      speakButton(mistake.right),
      h('p', null, mixed(mistake.why))),
    h('h3', null, 'Як це будується'),
    h('ul', { class: 'forms' }, how.map(({ pattern, example }) => h('li', null,
      h('p', { class: 'say-line', lang: 'en' }, example),
      h('p', { class: 'hint' }, mixed(pattern))))),
    button('Сказати три речення', () => {
      draft.set({ read: true });
      next();
    }));

  const extra = () => show(
    h('p', { class: 'hint' }, 'І ще одна дрібниця'),
    h('h2', null, mixed(small.title)),
    h('p', null, mixed(small.text)),
    h('ul', { class: 'forms' }, small.examples.map(text => h('li', null, h('p', { class: 'say-line', lang: 'en' }, text)))),
    button('Далі', done));

  function next() {
    const at = app.state.lessons[key].ruleResults.length;
    if (!draft.get().read) explain();
    else if (at >= prompts.length) extra();
    else {
      sayAndCheck(app, show, { ...prompts[at], label: count('Речення', at + 1, prompts.length) }, passed => {
        app.update(recordRuleResult(app.state, key, at, passed), { render: false });
        next();
      });
    }
  }

  next();
  return el;
}
