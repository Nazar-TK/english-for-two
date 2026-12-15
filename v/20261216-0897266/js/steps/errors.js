import { h } from '../dom.js';
import { lessonKey, saveDraft } from '../core/flow.js';
import { pickMissingPanel } from '../views/missing.js';
import { button, count, line, mixed, speakButton, stage, stepDraft } from './parts.js';

const MOST = 3;
const ARROW = /\s*(?:[-–—=]+>|[→➔⟶])\s*/;
const LABEL = /^(?:what (?:i|you) said|i said|you said|said|natural(?: way)?|better|correct|reason|why)\s*:\s*/i;

// Без нумерації, виділення, лапок і підписів, які Claude додає до рядка.
const clean = text => text.replace(/\*+|^\s*(?:\d+[.)]|[-•])\s+/g, '').trim()
  .replace(LABEL, '').replace(/^["“«]+|["”»]+$/g, '').trim();

// Вставлений текст → до трьох місць { said, better, why }. Claude пише «як сказано -> як краще -> чому»;
// без стрілок кожен рядок – готовий варіант.
export function splitErrors(text) {
  const rows = text.replace(/\n\s*(?=[-–—=]+>|[→➔⟶])/g, ' ').split('\n').filter(r => clean(r));
  const pairs = rows.filter(r => ARROW.test(r));
  return (pairs.length > 0 ? pairs : rows).slice(0, MOST).map(row => {
    const [said, better = '', ...why] = row.split(ARROW).map(clean);
    return better ? { said, better, why: why.join(' ').trim() } : { said: '', better: said, why: '' };
  });
}

export function errors(app, week, lesson, step, done) {
  const key = lessonKey(week.week, lesson);
  const { el, show } = stage();
  // at: null – поле, число – яке місце повторюємо. own – поле відкрито, хоч розмови з Claude й не було.
  const draft = stepDraft(app, key, 'errors', { at: null, own: false });
  // Сам текст лежить окремо, рядком: звідти його забирає finishLesson.
  const text = () => app.state.lessons[key].drafts.claudeErrors ?? '';

  function open() {
    const { at, own } = draft.get();
    const places = splitErrors(text());
    if (at !== null && places[at]) repeat(places, at);
    else if (app.state.lessons[key].drafts.claude?.without && !own && !text()) withoutClaude();
    else write();
  }

  function to(patch) {
    draft.set(patch);
    open();
  }

  const withoutClaude = () => show(
    h('p', { class: 'task' }, 'Сьогодні без розмови з Claude, тож розбирати помилки не потрібно.'),
    pickMissingPanel(app, week),
    button('Далі', done),
    button('Є помилки від Claude', () => to({ own: true }), 'btn-quiet'));

  function write() {
    const next = button('', () => (splitErrors(text()).length > 0 ? to({ at: 0 }) : done()));
    const label = () => {
      next.textContent = splitErrors(text()).length > 0 ? 'Сказати їх правильно' : 'Помилок немає, далі';
    };
    label();
    show(
      h('div', { class: 'field' },
        h('label', { class: 'task', for: 'errors' }, 'Скопіюй із чату три помилки, які показав Claude, і встав сюди.'),
        h('textarea', {
          id: 'errors', rows: 7, value: text(), autocapitalize: 'off', spellcheck: 'false',
          oninput: e => {
            app.update(saveDraft(app.state, key, 'claudeErrors', e.target.value), { render: false });
            label();
          },
        }),
        h('p', { class: 'hint' }, 'Текст лишається на цьому телефоні. У результати він потрапить, лише якщо дозволиш.')),
      pickMissingPanel(app, week),
      next);
  }

  function repeat(places, at) {
    const { said, better, why } = places[at];
    const last = at + 1 === places.length;
    show(
      count('Місце', at + 1, places.length),
      said && h('p', { class: 'fix-wrong', lang: 'en' }, h('del', null, said)),
      h('div', { class: 'answer' }, line(better), speakButton(better)),
      why && h('p', null, mixed(why)),
      h('p', null, 'Скажи це вголос, а тоді ще одне своє речення так само.'),
      button('Сказано', () => (last ? done() : to({ at: at + 1 }))),
      button('Змінити текст', () => to({ at: null }), 'btn-quiet'));
  }

  open();
  return el;
}
