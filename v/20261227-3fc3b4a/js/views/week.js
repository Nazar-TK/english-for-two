import { fill, h, mixed } from '../dom.js';
import { formatDay, plural } from '../text.js';
import { programOf } from '../core/program.js';
import { AHEAD_NEXT, aheadBy, lessonKey, minutesFor, nextLesson, soloAhead, stepsFor } from '../core/course.js';
import { FREE_LIMIT, MANY_DUE, dueCount } from '../core/words.js';
import { claudeTask } from '../parts/claude-task.js';
import { backupButton } from '../warning.js';
import { layout } from './layout.js';
import { skipTest, testState } from './test.js';

// Файли site/grammar.pdf і site/grammar-next.pdf є; false ховає посилання, якщо його колись приберуть.
const PDF_READY = true;

const lowerFirst = text => text[0].toLowerCase() + text.slice(1);

// Хвилини всього уроку, заокруглені до 5: точніше ніхто не вгадає.
const minutesOf = (rec, lesson, track, week) => Math.round(stepsFor(rec, lesson, week).reduce((sum, s) => sum + minutesFor(s, track, rec, week), 0) / 5) * 5;

// «Вправи, крок 4 з 6». Невідомий крок (із новішої версії чи зіпсований) – перший.
function stopText(rec, lesson, week) {
  const steps = stepsFor(rec, lesson, week);
  const i = Math.max(0, steps.findIndex(s => s.id === rec.step));
  return `${steps[i].title}, крок ${i + 1} з ${steps.length}`;
}

/* Права колонка */

const SECONDS_PER_WORD = 15;
const reviewTime = (due, finished) => {
  const minutes = Math.max(1, Math.round(Math.min(due, FREE_LIMIT) * SECONDS_PER_WORD / 60));
  return `Близько ${minutes} ${minutes === 1 ? 'хвилини' : 'хвилин'}${finished ? '' : ', бажано до уроку'}.`;
};

function wordsToday(app) {
  const due = dueCount(app.state, app.today());
  if (due === 0) {
    const none = Object.keys(app.state.words).length === 0;
    return h('section', null,
      h('h2', null, 'Слова на сьогодні'),
      h('p', null, none ? 'Тут з\'являться слова з уроків, коли настане час їх повторити.' : 'Сьогодні повторювати нічого.'));
  }
  return h('section', null,
    h('h2', null, `Повторити сьогодні: ${plural(due, 'слово', 'слова', 'слів')}`),
    h('p', null, due > MANY_DUE ? `Слів назбиралося багато. Повтори їх цього тижня тричі, по ${FREE_LIMIT} за раз.` : reviewTime(due, !nextLesson(app.state))),
    h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => app.go('#/review') }, 'Повторити слова'));
}

// Тест пропонуємо, доки не пройдено жодного уроку; далі на нього лишається посилання в довіднику.
// Він про основи, тож лише для тих, хто з них починає.
const offersTest = (state, n) => {
  const { done, skipped } = testState(state);
  return programOf(state).track === 'base' && n === 1 && !done && !skipped && !Object.values(state.lessons).some(l => l.status === 'done');
};

function testOffer(app) {
  const { answered } = testState(app.state);
  const main = !Object.keys(app.state.lessons).length;
  return h('section', { class: 'next test-offer' },
    h('div', null,
      h('p', null, h('strong', null, 'Спершу стартовий тест')),
      h('p', null, answered
        ? `Відповідей уже ${answered} з 48. Продовжиш із того самого місця.`
        : '48 коротких завдань, хвилин на 15, один раз. Наприкінці курсу побачиш, що змінилося. Уроки відкриті й без нього.')),
    h('div', { class: 'actions' },
      h('button', { class: `btn ${main ? 'btn-main' : 'btn-quiet'}`, type: 'button', onclick: () => app.go('#/test') }, answered ? 'Продовжити тест' : 'Пройти тест'),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => { if (skipTest(app)) app.go('#/'); } }, 'Пропустити тест')));
}

function testLink(state) {
  const { answered, done } = testState(state);
  if (done) return 'Результат стартового тесту';
  return answered ? `Продовжити стартовий тест, ${answered} з 48` : 'Стартовий тест';
}

function side(app, offered = false) {
  const { track, topicTitle, topicWeek } = programOf(app.state);
  const recent = app.state.recent.filter(topicTitle);
  const test = !offered && (track === 'base' || testState(app.state).done);
  return [
    wordsToday(app),
    recent.length > 0 && h('section', null,
      h('h2', null, 'Останні сторінки граматики'),
      h('ul', { class: 'pages' }, recent.map(id => h('li', null,
        h('a', { href: `#/grammar/${id}` }, mixed(topicTitle(id))),
        h('span', null, topicWeek(id) ? `тиждень ${topicWeek(id)}` : 'основи'))))),
    h('section', null,
      h('h2', null, 'Довідник'),
      h('ul', { class: 'pages' },
        h('li', null, h('a', { href: '#/grammar/tenses' }, 'Карта всіх часів')),
        h('li', null, h('a', { href: '#/grammar/irregular-verbs' }, 'Неправильні дієслова')),
        test && h('li', null, h('a', { href: '#/test' }, testLink(app.state))),
        PDF_READY && h('li', null, track === 'next'
          ? h('a', { href: 'grammar-next.pdf', download: 'english-grammar-next.pdf' }, 'Завантажити граматику своєї доріжки, PDF')
          : h('a', { href: 'grammar.pdf', download: 'english-grammar.pdf' }, 'Завантажити всю граматику, PDF')))),
  ];
}

/* Уроки тижня */

// «12 вправ і 10 нових слів» – відомо лише з файлу тижня.
function sizeText(data) {
  if (!data?.practice) return '';
  if (!data.words) return ` ${plural(data.practice.length, 'вправа', 'вправи', 'вправ')}.`; // закріплення
  return ` ${plural(data.practice.length, 'вправа', 'вправи', 'вправ')} і ${plural(data.words.length, 'нове слово', 'нові слова', 'нових слів')}.`;
}

// open: чи можна відкривати уроки. size: елемент, куди пізніше впишемо обсяг уроку.
// quiet – головна дія вже інша (тест).
function lessonRow(app, week, i, { next, open, size, quiet }) {
  const lesson = i + 1;
  const rec = app.state.lessons[lessonKey(week.n, lesson)];
  const done = rec?.status === 'done';
  const href = `#/lesson/${week.n}/${lesson}`;
  const isNext = open && next?.week === week.n && next.lesson === lesson;
  const title = [`${lesson}. `, mixed(week.lessons[i].title)];
  const minutes = minutesOf(rec, lesson, programOf(app.state).track, week.n);
  return h('li', { class: isNext ? 'is-next' : null },
    h('div', { class: 'plan-text' },
      h('h2', null, open && !isNext ? h('a', { href }, title) : title),
      h('p', null, lesson === 4
        ? `Разом: ${app.state.name} і ${app.state.partner}. Близько ${minutes} хвилин, потрібні обидва ноутбуки.`
        : [`Окремо, до ${minutes} хвилин.`, size]),
      rec && !done && h('p', { class: 'plan-stop' }, `Зупинка: ${stopText(rec, lesson, week.n)}`)),
    done && h('p', { class: 'plan-done' }, h('span', { class: 'mark is-done' }), 'Пройдено', rec.doneDay && h('small', null, formatDay(rec.doneDay))),
    isNext && h('button', { class: `btn ${quiet ? 'btn-quiet' : 'btn-main'}`, type: 'button', onclick: () => app.go(href) }, rec ? 'Продовжити урок' : 'Почати урок'));
}

// Наступний урок в іншому тижні: головна дія веде туди.
function elsewhere(app, week, next) {
  if (!next || next.week === week.n) return null;
  const ahead = aheadBy(app.state, week.n);
  const { track, weeks } = programOf(app.state);
  const lesson = weeks[next.week - 1].lessons[next.lesson - 1];
  const far = ahead > (track === 'next' ? AHEAD_NEXT : 1);
  return h('div', { class: far ? 'next is-ahead' : 'next' },
    h('div', null,
      far && h('p', null, h('strong', null, `Ти забігаєш на ${plural(ahead, 'тиждень', 'тижні', 'тижнів')} вперед`)),
      h('p', null, `Твій наступний урок у тижні ${next.week}: `, mixed(lesson.title), '.',
        far && ' Уроки тут спираються на пропущене, але відкрити їх можна.')),
    h('button', { class: 'btn btn-main', type: 'button', onclick: () => app.go(`#/lesson/${next.week}/${next.lesson}`) }, 'До наступного уроку'));
}

// Спільний урок чекає на партнера, а свої уроки – ні. Посилання з'являється, лише коли той тиждень уже написано.
export function waitLink(app) {
  const ahead = soloAhead(app.state);
  if (!ahead) return null;
  const line = h('p', { class: 'wait', hidden: true }, 'Чекаєш на партнера? ',
    h('a', { href: `#/lesson/${ahead.week}/${ahead.lesson}` }, `Можна йти далі: тиждень ${ahead.week}, урок ${ahead.lesson}`));
  app.loadWeek(ahead.week).then(file => { line.hidden = !file; }, () => {}); // без мережі посилання просто немає
  return line;
}

// Після цих тижнів Claude читає файл результатів: після першого – чи вгадано складність, далі – після закріплення.
const RESULTS_AFTER = [1, 5, 10, 15, 20];

// Усі уроки тижня пройдено: нагадуємо про копію прогресу.
export function weekDone(app, week) {
  if (!week.lessons.every((_, i) => app.state.lessons[lessonKey(week.n, i + 1)]?.status === 'done')) return null;
  const results = RESULTS_AFTER.includes(week.n);
  return h('section', { class: 'week-done' },
    h('div', null,
      h('h2', null, `Тиждень ${week.n} пройдено`),
      h('p', null, results
        ? 'Збережи копію прогресу: так він не пропаде. Тепер можна зробити й файл результатів, щоб розібрати їх із Claude.'
        : 'Збережи копію прогресу: так він не пропаде, якщо очистити браузер.')),
    h('div', { class: 'actions' },
      backupButton(app, 'btn-main'),
      results && h('a', { class: 'btn btn-quiet', href: '#/results' }, 'Результати для Claude')));
}

const leadOf = week => (week.kind === 'repeat'
  ? `Нових правил немає: уроки 1–3 повторюють тижні ${week.n - 4}–${week.n - 1}, а розмова на четвертому довша.`
  : 'Уроки 1–3 проходиш окремо, четвертий\u00a0– разом.');

export function week(app, { week: n }) {
  const data = programOf(app.state).weeks[n - 1];
  const next = nextLesson(app.state);
  const state = h('div', { class: 'week-state', role: 'status' });
  const plan = h('ol', { class: 'plan' });
  const basic = h('div');
  const story = h('div', { class: 'lesson story' });
  const offered = offersTest(app.state, n);
  const quiet = offered && !Object.keys(app.state.lessons).length;
  const title = h('h1', { tabindex: '-1' }, `Тиждень ${n}: `, mixed(lowerFirst(data.title)));
  const sizes = data.lessons.map(() => h('span'));
  let opened = null;
  // Перебудовуємо лише коли щось міняється: інакше кнопка під фокусом зникла б, щойно прийде файл.
  const rows = open => {
    if (opened === open) return;
    opened = open;
    fill(plan, data.lessons.map((_, i) => lessonRow(app, data, i, { next, open, size: sizes[i], quiet })));
  };

  // Файл є майже завжди, тож уроки відкриті одразу й не блимають; якщо файла немає, кнопки зникають.
  rows(true);

  async function load() {
    let file;
    try {
      file = await app.loadWeek(n);
    } catch (err) {
      rows(false);
      const retry = h('button', { class: `btn ${next?.week === n ? 'btn-main' : 'btn-quiet'}`, type: 'button', onclick: async () => {
        retry.disabled = true;
        try {
          (await load() ?? title).focus();
        } catch (problem) {
          app.fail(problem, plan);
        }
      } }, 'Спробувати ще раз');
      fill(state, h('div', { class: 'next is-ahead' },
        h('div', null,
          h('p', null, h('strong', null, 'Тиждень не завантажився')),
          h('p', null, err.offline
            ? 'Перевір інтернет і спробуй ще раз. Прогрес на місці.'
            : 'Сайт не віддав файл цього тижня. Якщо повтор не допоможе, скажи тому, хто веде курс. Прогрес на місці.')),
        retry));
      return retry;
    }
    if (!file) {
      rows(false);
      plan.classList.add('is-waiting');
      fill(state, h('div', { class: 'next' }, h('div', null,
        h('p', null, h('strong', null, `Тиждень ${n} ще готується`)),
        h('p', null, 'Уроки відкриються на цій сторінці. Тим часом повторюй слова й гортай граматику.'))));
      return null;
    }
    fill(state);
    rows(true);
    sizes.forEach((el, i) => {
      const key = lessonKey(n, i + 1);
      el.textContent = app.state.lessons[key]?.known ? '' : sizeText(file.lessons[i]);
    });
    if (file.claude) {
      fill(story, claudeTask(file.claude, 'Розповідь для Claude',
        'Раз на тиждень, бажано, але не обов\'язково. Розкажи голосом або напиши, Claude назве до трьох помилок. Виправлені фрази додай у ',
        h('a', { href: '#/review' }, 'повторення'), '.'));
    }
    const { length } = file.basic ?? [];
    if (length) {
      fill(basic, h('section', { class: 'basic' },
        h('h2', null, h('a', { href: `#/basic/${n}` }, 'Базові слова теми')),
        h('p', null, `${plural(length, 'слово', 'слова', 'слів')}, хвилини три. Познач ті, яких не знаєш, і вони підуть у повторення.`)));
    }
    return null;
  }
  load().catch(err => app.fail(err, plan));

  return layout(app, {
    at: { week: n },
    main: [title, h('p', { class: 'lead' }, leadOf(data)), weekDone(app, data), offered && testOffer(app), state, elsewhere(app, data, next), waitLink(app), plan, story, basic],
    side: side(app, offered),
  });
}

// Головна: тиждень, у якому наступний урок.
export function home(app) {
  const next = nextLesson(app.state);
  return next ? week(app, { week: next.week }) : finished(app);
}

const finished = app => layout(app, {
  main: [
    h('h1', null, 'Курс пройдено'),
    h('p', { class: 'lead' }, `${app.state.name} і ${app.state.partner}, усі 20 тижнів позаду. Щоб англійська лишалася живою, повторюй слова й далі говоріть разом щотижня.`),
    h('div', { class: 'actions' },
      h('button', { class: 'btn btn-main', type: 'button', onclick: () => app.go('#/review') }, 'Повторити слова'),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => app.go('#/grammar') }, 'Відкрити граматику')),
  ],
  side: side(app),
});
