import { h } from '../dom.js';
import { lessonKey, recordRuleResult } from '../core/flow.js';
import { phrase, pickDue, recallLeft } from './recall.js';
import { button, count, line, sayAndCheck, stage, stepDraft } from './parts.js';

// Речення на правила, які повертаються цього тижня. Правило живе у файлі одного з двох попередніх тижнів;
// якщо файл не завантажився, його речень просто не буде.
export async function repeatedChecks(app, weekNumber) {
  const wanted = new Set(app.state.ruleRepeats.filter(r => r.weeks.includes(weekNumber)).map(r => r.ruleId));
  if (wanted.size === 0) return [];
  const earlier = [weekNumber - 2, weekNumber - 1].filter(n => n > 0);
  const weeks = await Promise.all(earlier.map(n => app.loadWeek(n).catch(() => null)));
  return weeks.filter(w => wanted.delete(w?.rule.id)).flatMap(w => w.rule.checks);
}

export function warmup(app, week, lesson, step, done) {
  const key = lessonKey(week.week, lesson);
  const { el, show } = stage();
  // asked – стартові питання позаду, enough – фраз на сьогодні досить.
  const draft = stepDraft(app, key, 'warmup', { asked: false, enough: false, ids: null, at: 0, hint: false });
  // null, доки файл правила ще йде.
  let checks = app.state.ruleRepeats.some(r => r.weeks.includes(week.week)) ? null : [];
  const loading = checks ? null : repeatedChecks(app, week.week).then(found => { checks = found; });
  pickDue(app, draft);

  function next() {
    const { asked, enough } = draft.get();
    const [id] = enough ? [] : recallLeft(app.state, draft.get(), app.today());
    if (!asked) questions();
    else if (id) {
      phrase(app, show, {
        id, key, draft, week: week.week,
        task: 'Постав партнерові питання з цією фразою.',
        turn: 'Спитай партнера',
        extra: () => button('Досить фраз, далі', () => {
          draft.set({ enough: true });
          next();
        }, 'btn-quiet'),
      }, next);
    } else if (checks) sentences();
    else {
      show(h('p', { class: 'loading hint' }, 'Шукаю речення на знайоме правило…'), button('Далі без них', done, 'btn-quiet'));
      loading.then(() => { if (el.isConnected) sentences(); }).catch(app.fail);
    }
  }

  const questions = () => show(
    h('p', { class: 'task' }, 'Питайте одне одного по черзі. Почуєш щось цікаве – розпитай далі.'),
    h('ul', { class: 'ask' }, step.questions.map(q => h('li', null, line(q)))),
    button('Далі', () => {
      draft.set({ asked: true });
      next();
    }));

  function sentences() {
    const at = app.state.lessons[key].ruleResults.length;
    if (at >= checks.length) {
      done();
      return;
    }
    sayAndCheck(app, show, { ...checks[at], label: count('Знайоме правило, речення', at + 1, checks.length) }, passed => {
      app.update(recordRuleResult(app.state, key, at, passed), { render: false });
      sentences();
    });
  }

  next();
  return el;
}
