// Крок «Перевірка»: три речення до пояснення і, замість уроку, «Я це знаю».
import { fill, h } from '../dom.js';
import { advance, saveDraft, setKnown } from '../core/course.js';
import { entry, firstResults } from '../core/practice.js';
import { recordAnswers, recordHard } from '../core/rules.js';
import { lexiconFor, tenseLine } from '../parts/task.js';
import { readSheet, sheetDone, sheetSettled, sheetView } from '../parts/sheet.js';

export function checkStep(app, ctx, done) {
  const { key, data } = ctx;
  const lexicon = ctx.lexicon ?? lexiconFor(ctx.file);
  const root = h('div', { class: 'step step-check' });
  const drafts = () => app.state.lessons[key]?.drafts ?? {};
  const focus = selector => root.querySelector(selector)?.focus();
  const lineOf = task => tenseLine(ctx.topics, task);

  function setOpen(on) {
    if (app.update(saveDraft(app.state, key, 'knownOpen', on), { render: false }) === 'stale') return;
    draw();
    focus(on ? '.run input, .run .option' : '.known-offer button');
  }

  // 10 складніших з однією спробою; від 9 правильних правило зараховано.
  function knownFinish(state, run) {
    const today = app.today();
    const { state: next, passed } = recordHard(state, data.topic, firstResults(run), today);
    return advance(passed ? setKnown(next, key) : next, key, today, 'check');
  }

  function knownView() {
    const d = readSheet(app.state, key, 'known', data.hard);
    if (sheetDone(d)) {
      const flagged = new Set(app.state.flags.map(f => f.taskId));
      const counted = firstResults(d.run).filter(r => !flagged.has(r.id));
      const right = counted.filter(r => r.ok).length;
      const passed = Boolean(app.state.lessons[key]?.known);
      return h('div', { class: 'next' },
        h('div', null,
          h('p', null, h('strong', null, `${right} з ${counted.length} з першої спроби.`)),
          h('p', null, passed
            ? 'Правило зараховано: пояснення й письмові вправи пропускаємо. Лишилися вправи на слух і «Скажи вголос».'
            : 'Щоб зарахувати правило, треба 9 правильних. Пройдімо пояснення й вправи: так воно закріпиться.')),
        h('button', { type: 'button', class: 'btn btn-main', 
          // Урок, початий за старим порядком, повертається сюди вже з результатом: тоді крок ще попереду.
          onclick: () => (app.state.lessons[key]?.step === 'check' ? done() : app.go(ctx.href)) }, passed ? 'Далі: вправи на слух' : 'До правила'));
    }
    const started = x => Boolean(x && (x.run.page > 0 || data.hard.some(t => entry(x.run, t.id))));
    // Скасувати можна, доки не відповів ні на що.
    const back = !started(d) && h('p', null, h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => setOpen(false) }, 'Назад до перевірки'));
    return [
      h('h2', { class: 'step-sub' }, 'Я це знаю: 10 завдань'),
      h('p', { class: 'lead' }, 'Складніші завдання впереміш, одна спроба на кожне. Від 9 правильних правило зараховано, і ти переходиш до вправ на слух.'),
      sheetView(app, {
        key, field: 'known', tasks: data.hard, size: 4, retry: false, lexicon, finish: knownFinish, lineOf, grammar: ctx.grammar,
        onChange: x => { if (back && started(x)) back.remove(); },
        // Крок уже інший: рамка уроку оновлює заголовок і кроки, результат лишається тут.
        onDone: () => { ctx.moved?.(); draw(); focus('.next .btn'); },
      }),
      back,
    ];
  }

  function checkView() {
    const d = readSheet(app.state, key, 'check', data.check);
    const settled = sheetSettled(d);
    const right = settled ? firstResults(d.run).filter(r => r.ok).length : 0;
    const all = data.check.length;
    return [
      h('p', { class: 'lead' }, `${all} речення на нове правило, ще до пояснення. Одна спроба на кожне: так видно, що вже знаєш.`),
      sheetView(app, {
        key, field: 'check', tasks: data.check, retry: false, oneSheet: true, lexicon, lineOf, grammar: ctx.grammar,
        // Відповіді йдуть у розбір, але правило ще не судимо: пояснення попереду.
        finish: (state, run) => recordAnswers(state, firstResults(run), app.today()),
        onDone: () => { draw(); focus('.check-done .btn-main'); },
      }),
      settled && h('div', { class: 'next check-done' },
        h('div', null,
          h('p', null, h('strong', null, `Правильно: ${right} з ${all}.`)),
          h('p', null, right === all
            ? 'Усе правильно. Пояснення на наступному кроці буде згорнуте, але його можна відкрити.'
            : 'Далі пояснення крок за кроком, а потім вправи.')),
        h('button', { type: 'button', class: 'btn btn-main', onclick: () => done() }, 'До правила')),
      h('section', { class: 'known-offer' },
        h('h2', null, 'Уже знаєш це правило?'),
        h('p', null, '«Я це знаю» – 10 складніших завдань замість пояснення й письмових вправ. Від 9 правильних з першої спроби правило зараховано, і лишаються вправи на слух і «Скажи вголос».'),
        h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => setOpen(true) }, 'Я це знаю')),
    ];
  }

  function draw() {
    fill(root, drafts().knownOpen ? knownView() : checkView());
  }

  draw();
  return root;
}
