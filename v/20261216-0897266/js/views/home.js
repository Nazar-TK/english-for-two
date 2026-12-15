import { fill, h } from '../dom.js';
import { halves } from '../ui.js';
import { plural } from '../text.js';
import { needsLightReturn } from '../core/adapt.js';
import { daysBetween } from '../core/days.js';
import { currentWeek, lessonKey, skipStaleSolo, weekStatus } from '../core/flow.js';
import { FREE_LIMIT, dueItems } from '../core/review.js';

const due = (state, today) => dueItems(Object.values(state.items), today, FREE_LIMIT).length;
const phrases = n => plural(n, 'фразу', 'фрази', 'фраз');
const MODE = { solo: 'окремо', pair: 'разом' };

// Останній тиждень закрито, наступний ще не почато: час передати результати.
function betweenWeeks(state) {
  const week = currentWeek(state);
  return week > 1 && !state.weeks[week]?.startedDay;
}

// Що головне на екрані зараз. hasWeek: чи є файл поточного тижня.
export function homeMode(state, today, hasWeek) {
  if (!state.diagnostic?.doneDay) return 'diagnostic';
  if (needsLightReturn(state.lastActiveDay, today) && due(state, today) > 0) return 'return';
  if (betweenWeeks(state)) return 'week-done';
  return hasWeek ? 'week' : 'not-ready';
}

// Перервана діагностика зберігає відповіді з doneDay: null.
export const diagnosticLabel = state => (state.diagnostic ? 'Продовжити діагностику' : 'Почати діагностику');

// Номери занять, які стали пропущеними між двома станами.
export function skippedNow(before, after, week) {
  const skipped = (state, lesson) => state.lessons[lessonKey(week, lesson)]?.status === 'skipped';
  return [1, 3].filter(lesson => skipped(after, lesson) && !skipped(before, lesson));
}

const skipText = lessons => (lessons.length > 1
  ? `Тиждень тривав понад 14 днів, тож заняття ${lessons.join(' і ')} пропускаємо: їхні фрази вже в повтореннях, нічого не загубилося.`
  : `Тиждень тривав понад 14 днів, тож заняття ${lessons[0]} пропускаємо: його фрази вже в повтореннях, нічого не загубилося.`);

const bar = ({ profile, name }) => h('header', { class: 'bar' },
  h('p', { class: 'me' }, halves(profile), h('span', { class: 'me-name' }, name)),
  h('a', { href: '#/settings' }, 'Налаштування'));

const footer = () => h('nav', { class: 'links', 'aria-label': 'Інші екрани' },
  h('a', { href: '#/reference' }, 'Довідник'),
  h('a', { href: '#/results' }, 'Результати'));

const reviewLine = n => (n > 0
  ? h('a', { class: 'review', href: '#/review' }, `Повторити ${phrases(n)}`)
  : h('p', { class: 'review hint' }, 'На сьогодні повторень немає.'));

// Англійська репліка для блоку наступного заняття й рядок над нею, або null.
// З Claude питання щоразу інші, тому обіцяємо лише тему.
export function opening({ mode, steps }) {
  const step = type => steps.find(s => s.type === type);
  const talk = step('talk3')?.question;
  const line = talk ?? step('claude')?.fallback.question ?? step('warmup')?.questions[0];
  if (!line) return null;
  if (mode === 'pair') return { intro: 'Сядьте поруч, кожен зі своїм телефоном. Перше питання:', line };
  return { intro: talk ? 'Сьогодні відповідаєш на питання:' : 'Сьогодні розмова приблизно про таке:', line };
}

const minutes = lesson => lesson.steps.reduce((sum, step) => sum + step.minutes, 0);

// Чотири заняття по черзі. Наступне розгорнуте з головною кнопкою, якщо highlight.
function lessonList(state, week, highlight) {
  const { next } = weekStatus(state, week.week);
  return h('ol', { class: 'lessons' }, week.lessons.map(({ lesson, title, mode, steps }) => {
    const rec = state.lessons[lessonKey(week.week, lesson)];
    const who = mode === 'pair' ? 'both' : state.profile;
    if (lesson === next && highlight) {
      const start = opening({ mode, steps });
      return h('li', { class: 'lesson is-next', 'data-who': who, 'aria-current': 'step' },
        h('div', null,
          h('h2', null, title),
          h('p', null, `Заняття ${lesson}, ${MODE[mode]}, ${minutes({ steps })}\u00a0хв`)),
        start && h('div', { class: 'opening' },
          h('p', null, start.intro),
          h('p', { class: 'line', lang: 'en' }, start.line)),
        h('a', { class: 'btn', href: `#/lesson/${week.week}/${lesson}` },
          rec?.status === 'active' ? 'Продовжити' : 'Почати'));
    }
    const closed = { done: 'пройдено', skipped: 'пропущено' }[rec?.status];
    return h('li', { class: 'lesson' },
      halves(who, rec?.status === 'done' ? 'closed' : 'outline'),
      h('div', { class: 'lesson-text' },
        h('p', { class: 'lesson-title' }, title),
        h('p', { class: 'hint' }, `Заняття ${lesson}, ${closed ?? MODE[mode]}`)));
  }));
}

const weekHead = (state, week) => [
  h('h1', null, week.title),
  h('p', { class: 'lead' }, `Тиждень ${week.week}, лишилося ${plural(4 - weekStatus(state, week.week).done, 'заняття', 'заняття', 'занять')}`),
];

function diagnosticScreen(state) {
  return [
    h('h1', null, 'Почнімо з того, що вже виходить'),
    h('p', { class: 'lead' }, 'Розкажеш трохи про себе, спробуєш 20 ситуацій і 15 речень. Усе вголос, без оцінок. Після цього курс підбере, скільки давати підказок.'),
    h('div', { class: 'focus' },
      h('p', null, 'Близько 20 хвилин, кожен окремо. Можна перерватися й продовжити.'),
      h('a', { class: 'btn', href: '#/diagnostic' }, diagnosticLabel(state))),
  ];
}

function returnScreen(state, today, week) {
  const days = daysBetween(state.lastActiveDay, today);
  return [
    h('h1', null, 'З поверненням'),
    h('p', { class: 'lead' }, `Перерва була ${plural(days, 'день', 'дні', 'днів')}. Почни легко: згадай знайомі фрази вголос, а потім повертайся до занять.`),
    h('a', { class: 'btn', href: '#/review' }, `Повторити ${phrases(due(state, today))}`),
    week && h('h2', null, `Тиждень ${week.week}, ${week.title}`),
    week && lessonList(state, week, false),
  ];
}

function doneScreen(state, today, week) {
  const next = currentWeek(state);
  return [
    h('div', { class: 'cover' }, halves('both', 'closed')),
    h('h1', null, `Тиждень ${next - 1} пройдено`),
    h('p', { class: 'lead' }, 'Передай результати: з них видно, що вже виходить, а що варто повторити далі.'),
    h('a', { class: 'btn', href: '#/results' }, 'Передати результати'),
    h('div', { class: 'aside' },
      h('h2', null, 'Чекаємо на партнера'),
      h('p', null, `Цей телефон не знає, як справи на другому. Тиждень ${next} починайте, коли обоє пройшли всі чотири заняття.`),
      week
        ? h('a', { class: 'btn btn-quiet', href: `#/lesson/${next}/1` }, `Почати тиждень ${next}`)
        : h('p', { class: 'caution' }, `Тиждень ${next} ще не готовий. З'явиться тут, щойно його додадуть.`)),
    reviewLine(due(state, today)),
  ];
}

const notReadyScreen = (state, today) => [
  h('h1', null, `Тиждень ${currentWeek(state)} ще не готовий`),
  h('p', { class: 'lead' }, 'Він з\'явиться тут, щойно його додадуть. А поки можна повторювати знайомі фрази.'),
  reviewLine(due(state, today)),
];

const weekScreen = (state, today, week) => [
  weekHead(state, week),
  lessonList(state, week, true),
  reviewLine(due(state, today)),
];

// Заміна головного змісту, коли файл тижня не завантажився. Повторення й результати працюють і без мережі.
function offlineScreen(state, today, retry) {
  return [
    h('h1', null, `Тиждень ${currentWeek(state)} не завантажився`),
    h('p', { class: 'lead', role: 'alert' }, 'Перевір інтернет і спробуй ще раз. Твій прогрес на місці.'),
    h('button', { class: 'btn', type: 'button', onclick: retry }, 'Спробувати ще раз'),
    betweenWeeks(state) && h('a', { class: 'btn btn-quiet', href: '#/results' }, 'Передати результати'),
    reviewLine(due(state, today)),
  ];
}

export function home(app) {
  const body = h('div', { class: 'stack' });
  const screen = h('section', { class: 'screen' }, bar(app.state), body, footer());
  const show = (...content) => fill(body, content);

  // Тиждень, null (файлу ще немає) або undefined (не завантажився).
  const load = () => app.loadWeek(currentWeek(app.state)).catch(() => undefined);

  async function refresh() {
    show(h('p', { class: 'loading hint' }, 'Завантажую тиждень…'));
    let note = null;
    let week = await load();
    // Поки файл ішов, людина могла перейти на інший екран.
    if (!screen.isConnected) return;
    const today = app.today();
    if (week) {
      const before = app.state;
      const after = skipStaleSolo(before, week, today);
      if (after !== before) {
        note = h('p', { class: 'note' }, skipText(skippedNow(before, after, week.week)));
        app.update(after, { render: false });
      }
      // Пропуск міг закрити тиждень, тоді потрібен файл наступного.
      if (currentWeek(after) !== week.week) week = await load();
      if (!screen.isConnected) return;
    }
    const { state } = app;
    if (week === undefined) {
      show(note, offlineScreen(state, today, () => refresh().catch(app.fail)));
      return;
    }
    const screens = {
      return: returnScreen, week: weekScreen, 'week-done': doneScreen, 'not-ready': notReadyScreen,
    };
    show(note, screens[homeMode(state, today, Boolean(week))](state, today, week));
  }

  if (homeMode(app.state, app.today(), true) === 'diagnostic') show(diagnosticScreen(app.state));
  else refresh().catch(app.fail);
  return screen;
}
