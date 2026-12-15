import { fill, h, onLeave } from '../dom.js';
import { LETTER, backLink, pairMark, partnerOf } from '../ui.js';
import { advance, currentWeek, lessonKey, saveDraft, startLesson, weekStatus } from '../core/flow.js';
import { stopSpeaking } from '../device/speech.js';
import { guardTaps, markDrawn } from '../steps/parts.js';
import { recall } from '../steps/recall.js';
import { listen } from '../steps/listen.js';
import { rule } from '../steps/rule.js';
import { take } from '../steps/take.js';
import { talk3 } from '../steps/talk3.js';
import { excerpt } from '../steps/excerpt.js';
import { claude } from '../steps/claude.js';
import { errors } from '../steps/errors.js';
import { summary } from '../steps/summary.js';
import { warmup } from '../steps/warmup.js';
import { describe } from '../steps/describe.js';
import { infogap } from '../steps/infogap.js';
import { roleplay } from '../steps/roleplay.js';
import { retry } from '../steps/retry.js';
import { again } from '../steps/again.js';

// Новий тип кроку – один рядок тут: тип: ['Назва', (app, week, lesson, step, done) => HTMLElement].
const STEPS = {
  recall: ['Згадай', recall],
  listen: ['Послухай', listen],
  rule: ['Розбери правило', rule],
  take: ['Візьми собі', take],
  talk3: ['Розкажи', talk3],
  excerpt: ['Послухай живих людей', excerpt],
  claude: ['Поговори', claude],
  errors: ['Три головні помилки', errors],
  summary: ['Підсумок', summary],
  warmup: ['Розігрів', warmup],
  describe: ['Поясни слово', describe],
  infogap: ['Різна інформація', infogap],
  roleplay: ['Розмова за ролями', roleplay],
  retry: ['Друга спроба', retry],
  again: ['Ще раз', again],
};

// lesson – номер заняття. done() зберігає крок як пройдений і відкриває наступний.
export function renderStep(app, week, lesson, step, done) {
  const known = STEPS[step.type];
  if (known) return known[1](app, week, lesson, step, done);
  // Файл тижня новіший за скрипти: таке лікує лише повний перезапуск.
  return h('div', { class: 'stack' },
    h('p', { class: 'task' }, 'Цього кроку курс на твоєму телефоні ще не знає.'),
    h('p', null, 'Закрий курс повністю й відкрий знову, щоб він оновився. Твій прогрес на місці.'),
    home());
}

// Чи можна відкрити заняття: 'open', 'done', 'skipped', 'early' (черга ще не дійшла) або 'diagnostic'.
export function lessonGate(state, week, lesson) {
  const status = state.lessons[lessonKey(week, lesson)]?.status;
  if (status === 'done' || status === 'skipped') return status;
  if (!state.diagnostic?.doneDay) return 'diagnostic';
  return week === currentWeek(state) && lesson === weekStatus(state, week).next ? 'open' : 'early';
}

export const timeLeft = (steps, from) => steps.slice(from).reduce((sum, s) => sum + s.minutes, 0);

const home = (text = 'На головну') => h('a', { class: 'btn', href: '#/' }, text);

function closedScreen(state, gate, lesson) {
  if (gate === 'done') {
    return [h('h1', null, `Заняття ${lesson} пройдено`),
      h('p', { class: 'lead' }, 'Усе збережено. Його фрази повертатимуться в повтореннях.'), home()];
  }
  if (gate === 'skipped') {
    return [h('h1', null, `Заняття ${lesson} пропущено`),
      h('p', { class: 'lead' }, 'Тиждень тривав понад 14 днів, тож фрази цього заняття вже в повтореннях.'), home()];
  }
  if (gate === 'diagnostic') {
    return [h('h1', null, 'Спершу діагностика'),
      h('p', { class: 'lead' }, 'Вона підбере, скільки давати підказок. Почати можна з головної.'), home()];
  }
  const week = currentWeek(state);
  const { next } = weekStatus(state, week);
  return [h('h1', null, 'До цього заняття ще не дійшло'),
    h('p', { class: 'lead' }, `Зараз на черзі тиждень ${week}, заняття ${next}.`),
    h('a', { class: 'btn', href: `#/lesson/${week}/${next}` }, `Відкрити заняття ${next}`)];
}

// Шлях заняття: довжина відрізка – хвилини кроку.
const path = (steps, at) => h('div', { class: 'path', 'aria-hidden': 'true' }, steps.map((s, i) => h('span', {
  style: `flex-grow: ${s.minutes}`, 'data-at': i < at ? 'done' : i === at ? 'now' : 'next',
})));

export function lesson(app, params) {
  const n = params.lesson;
  const key = lessonKey(params.week, n);
  const screen = h('section', { class: 'screen lesson-screen' });
  const plain = (...content) => fill(screen, backLink(), content);
  guardTaps(screen);
  onLeave(screen, stopSpeaking);

  function draw(week, moved) {
    const { steps } = week.lessons.find(l => l.lesson === n);
    const { step } = app.state.lessons[key];
    const at = Math.min(step, steps.length - 1);
    const [name] = STEPS[steps[at].type] ?? ['Крок у роботі'];
    const done = () => {
      // Крок зараховуємо один раз: повторний виклик чи виклик з уже закритого екрана нічого не робить.
      if (!screen.isConnected || app.state.lessons[key]?.step !== step) return;
      app.update(advance(app.state, key), { render: false });
      draw(week, true);
    };
    fill(screen,
      h('header', { class: 'lesson-head' },
        backLink(),
        h('p', { class: 'hint' }, `Крок ${at + 1} з ${steps.length}, ще ${timeLeft(steps, at)} хв`),
        path(steps, at)),
      h('h1', { class: 'step-name' }, name),
      renderStep(app, week, n, steps[at], done));
    markDrawn();
    if (moved) {
      window.scrollTo(0, 0);
      screen.closest('[tabindex]')?.focus({ preventScroll: true });
    }
  }

  // Перед парним заняттям: чи справді на телефонах різні букви. Почате заняття стає лише після «далі».
  // Букву, з якою почали, пам'ятаємо: якщо її змінили посеред заняття, питаємо знову.
  function pair(week, title) {
    const { profile } = app.state;
    plain(
      h('p', { class: 'hint' }, `Заняття ${n}, разом. ${title}`),
      h('h1', { class: 'seats-title' }, `Ти – ${LETTER[profile]}. `, h('span', null, `У партнера має бути ${LETTER[partnerOf(profile)]}`)),
      pairMark(profile),
      h('p', null, 'Звірте телефони: на кожному зафарбована своя половина. Завдання в А і Б різні.'),
      h('button', { class: 'btn', type: 'button', onclick: () => {
        app.update(saveDraft(startLesson(app.state, week, n, app.today()), key, 'pair', profile), { render: false });
        draw(week, true);
      } }, 'Букви різні, далі'),
      h('a', { class: 'link', href: '#/settings' }, 'Змінити свою букву'));
    markDrawn();
  }

  async function open() {
    plain(h('p', { class: 'loading hint' }, 'Завантажую заняття…'));
    // undefined – не завантажився, null – файлу ще немає.
    const week = await app.loadWeek(params.week).catch(() => undefined);
    if (!screen.isConnected) return;
    if (week === undefined) {
      plain(h('h1', null, 'Заняття не завантажилося'),
        h('p', { class: 'lead', role: 'alert' }, 'Перевір інтернет і спробуй ще раз. Твій прогрес на місці.'),
        h('button', { class: 'btn', type: 'button', onclick: () => open().catch(app.fail) }, 'Спробувати ще раз'));
      return;
    }
    if (week === null) {
      plain(h('h1', null, `Тиждень ${params.week} ще не готовий`),
        h('p', { class: 'lead' }, 'Він з\'явиться, щойно його додадуть. Твій прогрес на місці.'), home());
      return;
    }
    const { mode, title } = week.lessons.find(l => l.lesson === n);
    if (mode === 'pair' && app.state.lessons[key]?.drafts.pair !== app.state.profile) pair(week, title);
    else {
      app.update(startLesson(app.state, week, n, app.today()), { render: false });
      draw(week, false);
    }
  }

  const gate = lessonGate(app.state, params.week, n);
  if (gate === 'open') open().catch(app.fail);
  else plain(closedScreen(app.state, gate, n));
  return screen;
}
