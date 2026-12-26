import { h, mixed } from '../dom.js';
import { plural } from '../text.js';
import { PARTS, programOf } from '../core/program.js';
import { lessonKey, nextLesson } from '../core/course.js';
import { dueCount } from '../core/words.js';

const STATES = { done: 'пройдено', active: 'розпочато', next: 'наступний', todo: 'ще не розпочато' };

// Знак стану: фігура для ока, слово для читача екрана.
const mark = state => h('span', { class: `mark is-${state}`, title: STATES[state] }, h('span', { class: 'sr' }, `, ${STATES[state]}`));

function lessonState(state, week, lesson, next) {
  const status = state.lessons[lessonKey(week, lesson)]?.status;
  if (status) return status === 'done' ? 'done' : 'active';
  return next?.week === week && next.lesson === lesson ? 'next' : 'todo';
}

const isWeekDone = (state, week) => week.lessons.every((_, i) => state.lessons[lessonKey(week.n, i + 1)]?.status === 'done');

const here = on => (on ? 'page' : null);

function lessonList(state, week, next, at) {
  return h('ol', { class: 'rail-lessons' }, week.lessons.map((lesson, i) => h('li', null,
    h('a', { href: `#/lesson/${week.n}/${i + 1}`, 'aria-current': here(at.week === week.n && at.lesson === i + 1) },
      h('span', null, mixed(lesson.title)),
      mark(lessonState(state, week.n, i + 1, next))))));
}

function weekList(state, part, next, at) {
  return h('ol', { class: 'rail-weeks' }, programOf(state).weeks.filter(w => w.part === part).map(w => h('li', null,
    h('a', { href: `#/week/${w.n}`, 'aria-current': here(at.week === w.n && !at.lesson) },
      h('span', null, `${w.n}. `, mixed(w.title)),
      isWeekDone(state, w) && mark('done')),
    next?.week === w.n && lessonList(state, w, next, at))));
}

// Поточна частина й частина переглянутого тижня відкриті завжди, решта розгортається за бажанням.
function partBlock(state, part, next, at) {
  const own = programOf(state).weeks.filter(w => w.part === part);
  const title = mixed(PARTS[part]);
  if (own.some(w => w.n === next?.week || w.n === at.week)) {
    return h('section', null, h('h2', null, title), weekList(state, part, next, at));
  }
  const list = h('div', { id: `part-${part}`, hidden: true }, weekList(state, part, next, at));
  const button = h('button', {
    type: 'button', class: 'rail-part', 'aria-expanded': 'false', 'aria-controls': `part-${part}`,
    onclick: () => {
      list.hidden = !list.hidden;
      button.setAttribute('aria-expanded', String(!list.hidden));
    },
  }, h('span', { class: 'rail-part-name' }, title), ' ', h('span', null, `Тижні ${own[0].n}–${own.at(-1).n}`));
  return h('section', null, h('h2', null, button), list);
}

// Enter відкриває граматику. Запит іде через пам'ять застосунку, не через адресу.
function findBox(app) {
  const input = h('input', { type: 'search', 'aria-label': 'Знайти правило чи слово', placeholder: 'Знайти правило чи слово', autocomplete: 'off', spellcheck: 'false', maxlength: 80 });
  return h('form', { class: 'find', role: 'search', onsubmit: event => {
    event.preventDefault();
    if (!input.value.trim()) return;
    app.query = input.value.trim();
    app.go('#/grammar');
  } }, input);
}

// Оновити позначки уроків у меню вже намальованого екрана (урок щойно розпочато).
const rails = new WeakMap();
export const refreshRail = screen => rails.get(screen)?.();

// Каркас екрана: ліворуч навігація, посередині main, праворуч side (без нього аркуш займає все місце).
// at – де людина зараз: { week, lesson } або { page: 'grammar' | 'review' | 'words' | 'settings' }.
// { page: 'grammar', list: true } – сам список тем, а не сторінка з нього.
export function layout(app, { main, side = null, at = {} }) {
  const { state } = app;
  const next = nextLesson(state);
  const sheet = h('main', { class: 'sheet' }, main);
  // «Граматика» завжди відкриває чистий список. Якщо він уже відкритий, адреса не зміниться, тож малюємо самі.
  const cleanSearch = event => {
    if (event.metaKey || event.ctrlKey) return;
    app.query = '';
    if (at.list) app.go('#/grammar');
  };

  // Скільки слів чекає сьогодні; без них числа немає.
  const due = h('span');
  const countDue = () => {
    const n = dueCount(app.state, app.today());
    due.replaceChildren(...(n ? [
      h('span', { class: 'rail-due', 'aria-hidden': 'true' }, String(n)),
      h('span', { class: 'sr' }, `, на сьогодні ${plural(n, 'слово', 'слова', 'слів')}`)] : []));
  };
  countDue();

  const find = findBox(app);
  const links = h('ul', { class: 'rail-links' },
    [['grammar', 'Граматика'], ['review', 'Повторення слів'], ['words', 'Мої слова'], ['settings', 'Налаштування']].map(([page, text]) => h('li', null,
      h('a', { href: `#/${page}`, 'aria-current': here(at.page === page), onclick: page === 'grammar' ? cleanSearch : null }, text, page === 'review' && due))));
  const parts = (now, ahead) => PARTS.map((_, part) => partBlock(now, part, ahead, at));
  const nav = h('nav', { id: 'course-nav', 'aria-label': 'Курс' }, find, parts(state, next), links);

  const menu = h('button', {
    type: 'button', class: 'btn btn-quiet menu', 'aria-expanded': 'false', 'aria-controls': 'course-nav',
    onclick: () => {
      rail.classList.toggle('is-open');
      const open = rail.classList.contains('is-open');
      menu.setAttribute('aria-expanded', String(open));
      menu.textContent = open ? 'Закрити' : 'Меню';
    },
  }, 'Меню');
  // Звичайне посилання «#…» тут не годиться: адресу після решітки читає маршрутизатор.
  const skip = h('button', { type: 'button', class: 'btn btn-quiet skip', onclick: () => {
    const title = sheet.querySelector('h1');
    title?.setAttribute('tabindex', '-1');
    title?.focus();
  } }, 'Одразу до змісту');

  const rail = h('header', { class: 'rail' },
    skip,
    h('div', { class: 'rail-top' },
      h('a', { class: 'logo', href: '#/' },
        h('strong', null, 'Англійська удвох'), ' ',
        h('span', { class: 'pair' }, `${state.name} і ${state.partner}`)),
      menu),
    nav);

  const desk = h('div', { class: side ? 'desk' : 'desk no-side' },
    rail, sheet, side && h('aside', { class: 'side', 'aria-label': 'Слова й довідник' }, side));
  // Поле пошуку й посилання лишаються ті самі: введене й фокус не губляться.
  rails.set(desk, () => {
    countDue();
    nav.replaceChildren(find, ...parts(app.state, nextLesson(app.state)), links);
  });
  return desk;
}

// Екран, якого ще немає.
export const soon = (app, params = {}) => layout(app, {
  at: params,
  main: [
    h('h1', null, 'Цей екран ще готується'),
    h('p', { class: 'lead' }, 'Скоро він з\'явиться тут. Твій прогрес на місці.'),
    h('p', null, h('a', { class: 'go-link', href: '#/' }, 'До тижня')),
  ],
});
