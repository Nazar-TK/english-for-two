import { h } from '../dom.js';
import { gradeItem, lessonKey, recordHintTask, recordRuleResult } from '../core/flow.js';
import { LESSON_LIMIT, dueItems } from '../core/review.js';
import { button, count, line, mixed, sayAndCheck, speakButton, stage, stepDraft, yourTurn } from './parts.js';

const GRADES = [['clean', 'Без підказки'], ['hint', 'З підказкою'], ['miss', 'Не вийшло']];

// Підказка: початок фрази, а для одного слова перша буква.
export function firstWords(en) {
  const words = en.replace(/[….?!]+$/, '').split(/\s+/);
  if (words.length === 1) return `${words[0][0]}…`;
  return `${words.slice(0, words.length > 3 ? 2 : 1).join(' ')}…`;
}

// Що лишилося згадати. ids обрано на початку кроку, at – скільки вже пройдено.
// Фразу, яку тим часом повторили деінде чи видалили, пропускаємо.
export const recallLeft = (state, { ids, at }, today) => ids.slice(at).filter(id => state.items[id]?.dueDay <= today);

// Обирає фрази на сьогодні один раз, на початку кроку, й пам'ятає їх у чернетці { ids, at, hint }.
export function pickDue(app, draft) {
  if (!draft.get().ids) {
    draft.set({ ids: dueItems(Object.values(app.state.items), app.today(), LESSON_LIMIT).map(i => i.id) });
  }
}

// Завдання вголос: сказати, за потреби підказка, відповідь, чесна оцінка.
// intro – пояснення, доки немає відповіді; head – що стоїть над усім; turn – що зробити; note – рядок під відповіддю; extra() – ще одна кнопка під головними.
// hinted – підказку вже відкрито; onHint() – відкрили щойно; onGrade('clean' | 'hint' | 'miss').
export function sayAndGrade(app, show, { intro = null, head, en, hintText, hinted, turn, note = null, extra = () => null, onHint, onGrade }) {
  const answer = () => show(head,
    h('div', { class: 'answer' }, line(en), speakButton(en)),
    note && h('p', { class: 'hint' }, note),
    h('p', null, 'Як вийшло сказати?'),
    h('div', { class: 'marks is-grades' }, GRADES.map(([grade, text]) => button(text, () => onGrade(grade), 'btn-quiet'))));

  const withHint = () => show(intro, head,
    h('div', { class: 'answer is-hint' }, line(hintText)),
    button('Показати відповідь', answer),
    extra());

  if (hinted) {
    withHint();
    return;
  }
  show(intro, head,
    yourTurn(app.state.profile, turn),
    button('Показати відповідь', answer),
    button('Показати підказку', () => {
      onHint();
      withHint();
    }, 'btn-quiet'),
    extra());
}

// Одна фраза з повторень, потім next(). task – рядок завдання над фразою.
export function phrase(app, show, { id, key, week, draft, task = null, turn, extra }, next) {
  const { uk, en } = app.state.items[id];
  const { ids, hint } = draft.get();
  sayAndGrade(app, show, {
    head: [count('Фраза', ids.indexOf(id) + 1, ids.length), task && h('p', null, task), h('p', { class: 'task' }, mixed(uk))],
    en,
    hintText: firstWords(en),
    hinted: hint,
    turn,
    extra,
    onHint: () => draft.set({ hint: true }),
    onGrade: grade => {
      // Оцінка, лічильник підказок і місце в черзі одним збереженням: перезавантаження нічого не подвоїть.
      draft.set({ at: ids.indexOf(id) + 1, hint: false }, s => recordHintTask(
        gradeItem(s, id, grade, app.today(), week), key, draft.get().hint));
      next();
    },
  });
}

export function recall(app, week, lesson, step, done) {
  const key = lessonKey(week.week, lesson);
  const { el, show } = stage();
  const draft = stepDraft(app, key, 'recall', { ids: null, at: 0, hint: false });
  // Заняття 3 повертає два речення на правило тижня.
  const checks = lesson === 3 ? week.rule.checks : [];
  pickDue(app, draft);

  function next() {
    const [id] = recallLeft(app.state, draft.get(), app.today());
    if (id) {
      phrase(app, show, { id, key, week: week.week, draft }, () => {
        if (recallLeft(app.state, draft.get(), app.today()).length + checks.length > 0) next();
        else done();
      });
      return;
    }
    const at = app.state.lessons[key].ruleResults.length;
    if (at < checks.length) {
      sayAndCheck(app, show, { ...checks[at], label: count('Правило тижня, речення', at + 1, checks.length) }, passed => {
        app.update(recordRuleResult(app.state, key, at, passed), { render: false });
        if (at + 1 < checks.length) next();
        else done();
      });
    } else if (draft.get().ids.length + checks.length === 0) {
      show(
        h('p', { class: 'task' }, 'Згадувати поки нічого. Фрази, які візьмеш сьогодні, згодом повернуться сюди.'),
        button('Далі', done));
    } else {
      show(h('p', { class: 'task' }, 'З фразами на сьогодні все.'), button('Далі', done));
    }
  }

  next();
  return el;
}
