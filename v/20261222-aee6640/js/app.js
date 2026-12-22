import { parseRoute } from './route.js';
import { crashed, otherTab, storageWarning } from './warning.js';
import { createSession, createStore } from './core/store.js';
import { createGrammar, createTest, createWeeks } from './core/content.js';
import { programOf } from './core/program.js';
import { localDay } from './core/days.js';
import { reactTo } from './core/tabs.js';
import { refreshRail, soon } from './views/layout.js';
import { welcome } from './views/welcome.js';
import { home, week } from './views/week.js';
import { settings } from './views/settings.js';
import { results } from './views/results.js';
import { grammar } from './views/grammar.js';
import { lesson } from './views/lesson.js';
import { review } from './views/review.js';
import { words } from './views/words.js';
import { basic } from './views/basic.js';
import { testView } from './views/test.js';
import { createPlayer } from './device/audio.js';

// show: (app, params) => HTMLElement з одним <main> і одним <h1>.
// quiet: на екрані нема чого загубити, тож зміни з іншої вкладки він бере мовчки, не перемальовуючись.
// Маршрут без рядка тут показує заглушку «Цей екран ще готується».
const VIEWS = {
  welcome: { show: welcome },
  home: { show: home },
  week: { show: week },
  settings: { show: settings },
  results: { show: results },
  grammar: { show: grammar, quiet: true },
  lesson: { show: lesson },
  review: { show: review, quiet: false },
  words: { show: words },
  basic: { show: basic, quiet: false },
  test: { show: testView },
};

const view = document.getElementById('view');
const notice = document.getElementById('notice');

// У приватному режимі чи із забороненими даними сайту саме звертання до localStorage кидає помилку.
function openStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const storage = openStorage();
const store = createStore(storage);
const session = createSession(store);
const request = (url, options) => fetch(url, options);
const weeks = createWeeks(request);
let renderedDay = null;
// null | { lost, waiting, unreadable }: дію не збережено; екран чекає на «Зрозуміло»; чужий запис не читається.
let tabNotice = null;

export const app = {
  get state() { return session.state; },
  // Прогрес у браузері був, але не прочитався: вітання каже про це.
  broken: store.broken,
  saveFailed: !storage,
  // Запит до граматики. Живе лише в пам'яті сторінки: в адресі й історії браузера йому не місце.
  query: '',

  today: () => localDay(new Date()),

  // Зберігає новий стан і перемальовує екран. Повертає 'saved' | 'stale' | 'failed'.
  // { render: false } лише зберігає: для полів, які людина саме редагує, інакше зникне фокус і текст.
  // 'stale' – інша вкладка записала новіше: next відкинуто, екран уже перемальовано з новішого прогресу.
  update(next, { render: redraw = true } = {}) {
    const result = session.save(next);
    if (result === 'stale') {
      takeStored({ lost: true });
      return result;
    }
    app.saveFailed = result === 'failed';
    if (redraw) render();
    else renderNotice();
    return result;
  },

  // Замінює весь прогрес (відновлення з копії), а теперішній відкладає на полицю previous.
  // Повертає те саме, що update, і 'full', якщо відкласти нема куди: тоді нічого не змінено.
  replace(next) {
    if (takeStored({ lost: true })) return 'stale';
    if (app.state && !store.keep(app.state) && !app.saveFailed) return 'full';
    return app.update(next, { render: false });
  },
  get previous() { return store.kept(); },

  go(route) {
    if (location.hash === route) render({ moved: true });
    else location.hash = route;
  },

  // Файл тижня (доріжки цієї людини) чи граматики: null, якщо його ще немає; помилка, якщо не завантажився. Викликай раз на екран
  // і тримайся того, що прийшло: наступний виклик може дати новіший файл.
  loadWeek: n => weeks(n, programOf(session.state).track),
  loadGrammar: createGrammar(request),
  loadTest: createTest(request),

  // Готові голоси. Екран, що показує кнопки «Послухати», зупиняє його, коли його закривають.
  player: createPlayer(),

  // Несподівана помилка в екрані: замість порожньої сторінки.
  // screen – елемент екрана, де вона сталася: якщо його вже закрили, теперішній екран не чіпаємо.
  fail(err, screen = null) {
    console.error(err);
    if (screen && !screen.isConnected) return;
    view.replaceChildren(crashed(app));
  },
};

// Чи стоїть курсор у полі, де вже щось написано.
function isTyping() {
  const el = document.activeElement;
  return Boolean(el && view.contains(el) && /^(input|textarea)$/i.test(el.tagName) && el.value);
}

// Бере прогрес, який записала інша вкладка. true, якщо є про що сказати людині.
function takeStored({ lost }) {
  // Вітання завжди перемальовуємо: інакше «Почати» записало б порожній прогрес поверх справжнього.
  const first = !app.state;
  // Доріжка змінилася (відновлено копію): екран не чекає, бо записав би завдання однієї доріжки в прогрес іншої.
  const track = app.state?.track;
  const result = session.reload();
  const { notice: next, redraw, told } = reactTo(result, {
    lost, first, typing: isTyping() && app.state?.track === track, quiet: Boolean(VIEWS[parseRoute(location.hash)?.name]?.quiet), before: tabNotice,
  });
  tabNotice = next;
  if (redraw) render();
  else renderNotice();
  // Дія не спрацювала, а екран той самий: показуємо причину, навіть якщо вона вгорі за краєм.
  if (told && tabNotice.unreadable && lost && !isTyping()) notice.querySelector('button')?.focus();
  return told;
}

// Попередження над екраном. Перемальовуємо лише коли щось змінилося, інакше читач екрана повторював би їх.
function renderNotice() {
  const key = [app.saveFailed && `failed-${Boolean(app.state)}`, tabNotice && `tab-${JSON.stringify(tabNotice)}`].filter(Boolean).join();
  if ((notice.dataset.key ?? '') === key) return;
  notice.dataset.key = key;
  const close = () => {
    const { waiting } = tabNotice;
    tabNotice = null;
    if (waiting) render();
    else renderNotice();
    focusTitle();
  };
  notice.replaceChildren(
    ...(app.saveFailed ? [storageWarning(app)] : []),
    ...(tabNotice ? [otherTab(app, { ...tabNotice, onClose: close })] : []));
}

function focusTitle() {
  const title = view.querySelector('h1');
  title?.setAttribute('tabindex', '-1');
  title?.focus({ preventScroll: true });
}

function render({ moved = false } = {}) {
  const route = app.state ? parseRoute(location.hash) : { name: 'welcome', params: {} };
  if (!route) {
    location.replace('#/');
    return;
  }
  renderedDay = app.today();
  if (tabNotice?.waiting) tabNotice = { ...tabNotice, waiting: false };
  renderNotice();
  const hadFocus = view.contains(document.activeElement);
  try {
    view.replaceChildren((VIEWS[route.name]?.show ?? soon)(app, route.params));
  } catch (err) {
    app.fail(err);
  }
  // Екран може назвати вкладку сам (data-title), інакше – за заголовком.
  const title = view.querySelector('[data-title]')?.getAttribute('data-title') ?? view.querySelector('h1')?.textContent;
  document.title = title && route.name !== 'welcome' ? `${title} – Англійська удвох` : 'Англійська удвох';
  if (moved) window.scrollTo(0, 0);
  // Елемент із фокусом зник разом зі старим екраном: інакше Tab почав би з початку сторінки.
  if (moved || (hadFocus && !view.contains(document.activeElement))) focusTitle();
}

// Сторінка відкрита, а день уже інший: оновлюємо «слова на сьогодні». Почату картку слова й урок не чіпаємо,
// там міняється лише число в меню.
function newDay() {
  if (document.hidden || !app.state || renderedDay === app.today()) return;
  // Людина пише в пошуку меню: спробуємо за хвилину.
  if (isTyping() && document.activeElement.closest('nav')) return;
  const name = parseRoute(location.hash)?.name;
  if (name === 'home' || name === 'week' || (name === 'review' && !view.querySelector('.word-card'))) render();
  else {
    renderedDay = app.today();
    refreshRail(view.querySelector('.desk'));
  }
}

// Ноутбук тримає сторінку відкритою днями: після повернення звіряємося зі сховищем і з датою.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !takeStored({ lost: false })) newDay();
});
window.addEventListener('focus', newDay);
window.setInterval(newDay, 60000);
window.addEventListener('storage', () => takeStored({ lost: false }));
window.addEventListener('hashchange', () => render({ moved: true }));
render();
