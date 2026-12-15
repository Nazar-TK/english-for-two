import { parseRoute } from './route.js';
import { crashed, storageWarning } from './warning.js';
import { createStore } from './core/store.js';
import { createWeeks } from './core/content.js';
import { localDay } from './core/days.js';
import { welcome } from './views/welcome.js';
import { home } from './views/home.js';
import { settings } from './views/settings.js';
import { lesson } from './views/lesson.js';
import { diagnostic } from './views/diagnostic.js';
import { review } from './views/review.js';
import { reference } from './views/reference.js';
import { results } from './views/results.js';

// Екран: (app, params) => HTMLElement.
const VIEWS = {
  welcome,
  home,
  settings,
  lesson,
  diagnostic,
  review,
  reference,
  results,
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
let renderedDay = null;

const app = {
  state: store.load(),
  // Прогрес на телефоні був, але не прочитався: вітання каже про це.
  broken: store.broken,
  saveFailed: !storage,

  today: () => localDay(new Date()),

  // Зберігає новий стан і перемальовує екран.
  // { render: false } лише зберігає: для полів, які людина саме редагує, інакше зникне фокус і текст.
  update(nextState, { render: redraw = true } = {}) {
    app.state = nextState;
    app.saveFailed = !store.save(nextState);
    if (redraw) render();
    else renderFrame();
  },

  go(route) {
    if (location.hash === route) render({ moved: true });
    else location.hash = route;
  },

  // Файл тижня: null, якщо його ще немає; помилка, якщо не завантажився. Викликай раз на екран і тримайся того,
  // що прийшло: наступний виклик може дати новіший файл.
  loadWeek: createWeeks((url, options) => fetch(url, options)),

  // Несподівана помилка в екрані: замість порожньої сторінки.
  fail(err) {
    console.error(err);
    view.replaceChildren(crashed(app));
  },
};

// Усе, що навколо екрана: колір профілю й попередження про сховище.
function renderFrame() {
  document.documentElement.dataset.profile = app.state?.profile ?? '';
  const key = app.saveFailed ? `failed-${Boolean(app.state)}` : '';
  if (notice.dataset.key === key) return;
  notice.dataset.key = key;
  notice.replaceChildren(...(key ? [storageWarning(app)] : []));
}

function render({ moved = false } = {}) {
  const route = app.state ? parseRoute(location.hash) : { name: 'welcome', params: {} };
  if (!route) {
    location.replace('#/');
    return;
  }
  renderedDay = app.today();
  renderFrame();
  try {
    view.replaceChildren(VIEWS[route.name](app, route.params));
  } catch (err) {
    app.fail(err);
  }
  if (moved) {
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
  }
}

// Телефон тримає сторінку відкритою днями. Коли до неї повертаються:
// - беремо прогрес, який міг записати той самий курс в іншій вкладці чи з іконки, щоб не затерти його старим
//   (порожнє сховище не беремо: у пам'яті прогрес ще є);
// - на головній оновлюємо день: повторення, перерву, пропуски.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (!app.saveFailed) {
    const stored = store.load();
    if (stored && JSON.stringify(stored) !== JSON.stringify(app.state)) {
      app.state = stored;
      render();
      return;
    }
  }
  if (app.state && renderedDay !== app.today() && parseRoute(location.hash)?.name === 'home') render();
});

window.addEventListener('hashchange', () => render({ moved: true }));
render();
