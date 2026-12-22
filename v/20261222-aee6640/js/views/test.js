// Стартовий тест: 48 завдань, по одному на тему. Стан: tests.start = { draft, skipped, doneDay }.
// Відповіді йдуть у answers, правила (rules) не чіпаємо: одне завдання про правило нічого не каже.
import { fill, h, mixed } from '../dom.js';
import { plural } from '../text.js';
import { WEEKS } from '../core/program.js';
import { firstResults } from '../core/practice.js';
import { recordAnswers, testByWeek } from '../core/rules.js';
import { sheetView } from '../parts/sheet.js';
import { lexiconFor } from '../parts/task.js';
import { layout } from './layout.js';

const startOf = state => state.tests.start ?? {};
const withStart = (state, change) => ({ ...state, tests: { ...state.tests, start: { ...startOf(state), ...change } } });

// Для головної: скільки відповідей уже є й чи тест ще пропонувати.
export function testState(state) {
  const { draft, skipped, doneDay } = startOf(state);
  return { answered: Object.keys(draft?.run?.entries ?? {}).length, skipped: Boolean(skipped), done: Boolean(doneDay) };
}

// false – інша вкладка записала новіше або тест там уже закінчено.
export function skipTest(app) {
  if (testState(app.state).done) return false;
  return app.update(withStart(app.state, { skipped: true }), { render: false }) !== 'stale';
}

const STORE = {
  read: state => startOf(state).draft,
  write: (state, draft) => withStart(state, { draft, skipped: false }),
};

function result(app, tasks) {
  const rows = testByWeek(app.state, tasks);
  const sum = field => rows.reduce((n, r) => n + r[field], 0);
  return [
    h('p', { class: 'lead' }, `Правильно ${sum('right')} з ${sum('total')}. Уроків тест не скасовує: де правильних мало, не поспішай із поясненням, а де все правильно, спробуй на початку уроку «Я це знаю».`),
    h('ol', { class: 'test-weeks' }, rows.map(({ week, right, total }) => h('li', null,
      h('a', { href: `#/week/${week}` }, `Тиждень ${week}: `, mixed(WEEKS[week - 1].title)),
      h('span', { class: 'test-dots', 'aria-hidden': 'true' }, Array.from({ length: total }, (_, i) => h('i', { class: i < right ? 'is-on' : null }))),
      h('span', { class: 'test-score' }, `${right} з ${total}`)))),
    h('p', { class: 'note' }, 'На тиждень лише три завдання, тож це підказка, а не оцінка. У тижні 20 буде такий самий тест, і їх можна буде порівняти.'),
    h('div', { class: 'actions step-actions' },
      h('button', { type: 'button', class: 'btn btn-main', onclick: () => app.go('#/') }, 'До тижня')),
  ];
}

export function testView(app) {
  // Затиснутий Enter не натискає кнопок, куди фокус щойно поставив скрипт.
  const onkeydown = event => { if (event.key === 'Enter' && event.repeat) event.preventDefault(); };
  const main = h('div', { class: 'lesson test', onkeydown });
  const screen = layout(app, { at: { page: 'test' }, main });

  function show(title, ...content) {
    // Заголовок під фокусом замінюється новим: фокус переходить на нього.
    const focused = document.activeElement === main.querySelector('h1');
    fill(main, h('h1', { tabindex: '-1' }, title), content);
    if (focused) main.querySelector('h1').focus();
    screen.setAttribute('data-title', title);
    document.title = `${title} – Англійська удвох`;
  }

  function toResult(tasks) {
    show('Результат стартового тесту', result(app, tasks));
    window.scrollTo(0, 0);
    main.querySelector('h1').focus();
  }

  function draw(tasks) {
    if (testState(app.state).done) {
      show('Результат стартового тесту', result(app, tasks));
      return;
    }
    // Відкритий тест уже не пропущений. Сховану вкладку не рахуємо: вона перемалювалася сама.
    if (testState(app.state).skipped && !document.hidden
      && app.update(withStart(app.state, { skipped: false }), { render: false }) === 'stale') return;
    const skip = () => {
      if (skipTest(app)) app.go('#/');
      else if (testState(app.state).done) toResult(tasks);
    };
    const offer = h('p', { class: 'test-skip' }, h('button', { type: 'button', class: 'btn btn-quiet', onclick: skip }, 'Пропустити тест'));
    // Відповідей уже 48: пропускати нічого, лишилося «Далі».
    const full = draft => Object.keys(draft?.run?.entries ?? {}).length >= tasks.length;
    show('Стартовий тест',
      h('p', { class: 'lead' }, `${plural(tasks.length, 'завдання', 'завдання', 'завдань')}, по одному на кожну тему курсу, хвилин на 15. Так буде видно, що вже знаєш і як зміниться результат у тижні 20.`),
      h('p', { class: 'lead' }, 'Одна спроба на кожне, без словника й підказок. Багато тем ще попереду, тож «Не знаю» – нормальна відповідь. Тест можна закрити й продовжити з того самого місця.'),
      sheetView(app, {
        tasks, size: 4, retry: false, silent: true, lexicon: lexiconFor({ tasks }), store: STORE,
        finish: (state, run) => {
          const today = app.today();
          return { ...withStart(recordAnswers(state, firstResults(run), today), { doneDay: today }), lastActiveDay: today };
        },
        onChange: draft => { if (full(draft)) offer.remove(); },
        onDone: () => toResult(tasks),
      }),
      !full(STORE.read(app.state)) && offer);
  }

  const trouble = (title, text, action) => h('div', { class: 'next is-ahead' },
    h('div', null, h('p', null, h('strong', null, title)), h('p', null, text)), action);

  async function load() {
    let file;
    try {
      file = await app.loadTest();
    } catch (err) {
      const retry = h('button', { type: 'button', class: 'btn btn-main', onclick: async () => {
        retry.disabled = true;
        try {
          await load();
          main.querySelector('h1').focus();
        } catch (problem) {
          app.fail(problem, screen);
        }
      } }, 'Спробувати ще раз');
      show('Стартовий тест', trouble('Тест не завантажився', err.offline
        ? 'Перевір інтернет і спробуй ще раз. Прогрес на місці.'
        : 'Сайт не віддав файл тесту. Якщо повтор не допоможе, скажи тому, хто веде курс. Прогрес на місці.', retry));
      return;
    }
    if (!screen.isConnected) return;
    if (file) draw(file.tasks);
    else show('Стартовий тест', trouble('Тест ще готується', 'Уроки можна починати й без нього.', h('a', { class: 'go-link', href: '#/' }, 'До тижня')));
  }

  show('Стартовий тест', h('p', { class: 'lead loading' }, 'Завантажую тест…'));
  load().catch(err => app.fail(err, screen));
  return screen;
}
