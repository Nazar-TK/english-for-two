// Урок: рамка з кроками. Крок – (app, ctx, done) → HTMLElement, де
// ctx = { week, lesson, key, data, file, href, lexicon, topics, grammar, moved, onPart }, data – урок із файлу тижня, done() – наступний крок.
import { fill, h, mixed, onLeave } from '../dom.js';
import { formatDay } from '../text.js';
import { programOf } from '../core/program.js';
import { PAIR_STEPS, SOLO_STEPS, advance, lessonKey, nextLesson, startLesson, stepsFor } from '../core/course.js';
import { soundTopics } from '../core/topics.js';
import { topicPage } from '../parts/topic-page.js';
import { whenTable } from '../parts/rule-parts.js';
import { lexiconFor } from '../parts/task.js';
import { reviewStep } from '../steps/review.js';
import { recapStep } from '../steps/recap.js';
import { checkStep } from '../steps/check.js';
import { ruleStep } from '../steps/rule.js';
import { practiceStep } from '../steps/practice.js';
import { wordsStep } from '../steps/words.js';
import { speakStep } from '../steps/speak.js';
import { warmupStep } from '../steps/warmup.js';
import { infogapStep } from '../steps/infogap.js';
import { roleplayStep, spareGame } from '../steps/roleplay.js';
import { retellStep } from '../steps/retell.js';
import { retryStep } from '../steps/retry.js';
import { missingStep } from '../steps/missing.js';
import { layout, refreshRail } from './layout.js';
import { pastStep } from './past-step.js';
import { waitLink, weekDone } from './week.js';

// Кроки уроків: новий крок – новий файл і рядок тут.
const STEPS = {
  review: reviewStep,
  recap: recapStep,
  check: checkStep,
  rule: ruleStep,
  practice: practiceStep,
  words: wordsStep,
  speak: speakStep,
  warmup: warmupStep,
  infogap: infogapStep,
  roleplay: roleplayStep,
  retell: retellStep,
  retry: retryStep,
  missing: missingStep,
};

// Правило праворуч з'являється з вправами. Раніше воно підказувало б і перевірку, і «Перевір себе» поруч.
const RULE_FROM = SOLO_STEPS.findIndex(s => s.id === 'practice');
const hidesRule = id => {
  const j = SOLO_STEPS.findIndex(s => s.id === id);
  return j >= 0 && j < RULE_FROM;
};

// Файл тижня (за доріжкою) й довідник на час життя сторінки: перехід між кроками не вантажить їх наново.
const memory = new WeakMap();
const memo = app => {
  if (!memory.has(app)) memory.set(app, { weeks: new Map(), topics: null, asked: null, shown: null });
  return memory.get(app);
};

// Крок, який показати. Невідомий – перший; відомий, але в цьому уроці зайвий – перший дозволений після нього.
function stepOf(rec, lesson, week) {
  const steps = stepsFor(rec, lesson, week);
  const full = lesson === 4 ? PAIR_STEPS : SOLO_STEPS;
  const own = steps.find(s => s.id === rec.step);
  if (own) return own;
  const j = full.findIndex(s => s.id === rec.step);
  return (j >= 0 && steps.find(s => full.findIndex(f => f.id === s.id) > j)) || steps[0];
}

export function lesson(app, { week: n, lesson: l, step: view = null }) {
  const key = lessonKey(n, l);
  const href = `#/lesson/${n}/${l}`;
  const { track, weeks } = programOf(app.state);
  const weekKey = `${track} ${n}`;
  const plan = weeks[n - 1].lessons[l - 1];
  const mem = memo(app);
  const solo = l !== 4;
  // Затиснутий Enter не натискає кнопок: фокус після відповіді йде далі, і він пробіг би завдання й кроки сам.
  const onkeydown = event => { if (event.key === 'Enter' && event.repeat) event.preventDefault(); };
  const main = h('div', { class: 'lesson', onkeydown },
    h('h1', { tabindex: '-1' }, mixed(plan.title)),
    h('p', { class: 'lead loading' }, 'Завантажую урок…'));
  const side = solo ? h('div', { class: 'lesson-side' }) : null;
  const screen = layout(app, { at: { week: n, lesson: l }, main, side });
  onLeave(screen, () => app.player?.stop());

  // Заголовок під фокусом замінюється новим: фокус переходить на нього.
  function swap(...content) {
    const focused = document.activeElement === main.querySelector('h1');
    fill(main, ...content);
    if (focused) main.querySelector('h1')?.focus();
  }

  const eyebrow = () => h('p', { class: 'eyebrow' },
    h('a', { href: `#/week/${n}` }, `Тиждень ${n}`), ` · урок ${l}: `, mixed(plan.title));

  // Довідник: правило праворуч і лінії часу у вправах. Урок його не чекає; не завантажився – спробуємо на наступному кроці.
  async function needGrammar() {
    if (mem.topics) return;
    mem.asked ??= app.loadGrammar().then(g => { mem.topics = g ? soundTopics(g) : null; }, () => {}).finally(() => { mem.asked = null; });
    await mem.asked;
  }

  // Назва вкладки: крок – урок. Рамка застосунку бере її з data-title, коли малює екран.
  function name(step) {
    // Екран міг перемалюватися через іншу вкладку, де крок уже інший: стара прокрутка показала б порожнє місце.
    const shown = `${key} ${step}`;
    if (mem.shown && mem.shown !== shown) window.scrollTo(0, 0);
    mem.shown = shown;
    const text = `${step} – ${plan.title}`;
    screen.setAttribute('data-title', text);
    document.title = `${text} – Англійська удвох`;
  }

  // Таблиця «Коли що брати» поруч із вправами. Чи вона відкрита, каже крок, і лише коли це міняється:
  // розгорнуте чи згорнуте людиною лишається.
  let table = null;
  let tableOpen = true;
  function onPart(open) {
    if (open === tableOpen) return;
    tableOpen = open;
    if (table) table.open = open;
  }

  async function showRule(id, data) {
    if (!side) return;
    if (hidesRule(id)) {
      // Поки правило сховане – слова уроку. На «Перевірці» й вони підказали б (What do you do? у питаннях з do): там порожньо.
      const words = id !== 'check' && Array.isArray(data?.words) ? data.words : [];
      fill(side, words.length > 0 && h('section', { class: 'side-rule side-words' },
        h('h2', null, 'Слова уроку'),
        h('ul', null, words.map(w => h('li', null, h('span', { lang: 'en' }, w.en), ' – ', mixed(w.uk))))));
      return;
    }
    const { topic } = plan;
    // Закріплення: правил багато, одного збоку немає.
    if (!topic) {
      fill(side);
      return;
    }
    const link = h('p', null, h('a', { class: 'go-link', href: `#/grammar/${topic}` }, 'Відкрити сторінку правила'));
    if (id === 'practice' && data?.rule?.when) {
      table = h('details', { class: 'rule-fold' }, h('summary', null, 'Коли що брати'), whenTable(data.rule, { compact: true }));
      table.open = tableOpen;
      fill(side, h('section', { class: 'side-rule' }, table, link));
      return;
    }
    await needGrammar();
    const page = mem.topics?.get(topic);
    fill(side, h('section', { class: 'side-rule' },
      h('h2', null, page ? mixed(page.title) : 'Правило уроку'),
      page ? topicPage(page, { compact: true }) : h('p', null, 'Правило не завантажилось. Його можна відкрити в довіднику.'),
      link));
  }

  function done(id) {
    return () => {
      const next = advance(app.state, key, app.today(), id);
      if (next === app.state) return;
      if (app.update(next, { render: false }) === 'stale') return;
      app.go(href);
    };
  }

  function finished(rec, data) {
    const after = nextLesson(app.state);
    // Після останнього уроку тижня головна дія – копія прогресу.
    const copy = weekDone(app, weeks[n - 1]);
    const look = main => `btn ${main ? 'btn-main' : 'btn-quiet'}`;
    name('Урок пройдено');
    showRule('done').catch(err => app.fail(err, screen));
    swap(
      eyebrow(),
      h('h1', { tabindex: '-1' }, 'Урок пройдено'),
      h('p', { class: 'lead' }, rec.doneDay ? `Пройдено ${formatDay(rec.doneDay)}.` : 'Цей урок уже позаду.'),
      h('p', null, 'Будь-який крок можна передивитися: свої відповіді, правильні варіанти й пояснення.'),
      h('ol', { class: 'steps', 'aria-label': 'Кроки уроку' }, chips(rec, null).items),
      copy,
      waitLink(app),
      l === 4 && spareGame(data.game, 'Не встигли зіграти? Візьміть її наступного тижня, коли знову будете разом.'),
      h('div', { class: 'actions step-actions' },
        after && h('button', { type: 'button', class: look(!copy), onclick: () => app.go(`#/lesson/${after.week}/${after.lesson}`) }, 'До наступного уроку'),
        h('button', { type: 'button', class: look(!after && !copy), onclick: () => app.go(`#/week/${n}`) }, 'До тижня')));
  }

  // Кроки уроку для шапки: номер і ряд позначок. Пройдені – посилання на їхній перегляд.
  // current – крок, де людина зараз; null – урок пройдено, тож посилання всі. looking – крок, який переглядають.
  function chips(rec, current, looking = null) {
    const steps = stepsFor(rec, l, n);
    const i = current ? steps.findIndex(s => s.id === current.id) : steps.length;
    return {
      count: current ? `Крок ${i + 1} з ${steps.length}` : null,
      items: steps.map((s, j) => {
        const mark = [h('span', { class: 'step-n', 'aria-hidden': 'true' }, String(j + 1)), s.title];
        return h('li', {
          class: [j < i ? 'is-done' : j === i ? 'is-current' : null, s.id === looking ? 'is-looking' : null].filter(Boolean).join(' ') || null,
          'aria-current': j === i ? 'step' : s.id === looking ? 'page' : null,
        }, j < i ? h('a', { href: `${href}/${s.id}` }, mark) : mark);
      }),
    };
  }

  // Переглядати можна крок, який людина вже пройшла: інакше адреса показує сам урок.
  function canLook(rec, id) {
    const steps = stepsFor(rec, l, n);
    const j = steps.findIndex(s => s.id === id);
    return j >= 0 && (rec.status === 'done' || j < steps.findIndex(s => s.id === stepOf(rec, l, n).id));
  }

  function past(rec, data, file, id) {
    const step = stepsFor(rec, l, n).find(s => s.id === id);
    const { items } = chips(rec, rec.status === 'done' ? null : stepOf(rec, l, n), id);
    const ctx = { week: n, lesson: l, key, data, file, href, lexicon: lexiconFor(file) };
    name(`Перегляд: ${step.title}`);
    swap(eyebrow(), h('h1', { tabindex: '-1' }, `Перегляд: ${step.title}`),
      h('ol', { class: 'steps', 'aria-label': 'Кроки уроку' }, items),
      pastStep(app, ctx, id),
      h('div', { class: 'actions step-actions' }, h('a', { class: 'btn btn-main', href }, 'До уроку')));
    showRule(id, data).catch(err => app.fail(err, screen));
  }

  let head = null;
  // Крок змінився всередині екрана («Я це знаю»): шапка, назва вкладки й правило праворуч – уже про новий.
  function moved(data) {
    const rec = app.state.lessons[key];
    if (!rec || !head || rec.status === 'done') return;
    const current = stepOf(rec, l, n);
    const { count, items } = chips(rec, current);
    head.title.textContent = current.title;
    head.count.textContent = count;
    head.steps.replaceChildren(...items);
    name(current.title);
    refreshRail(screen);
    showRule(current.id, data).catch(err => app.fail(err, screen));
  }

  function show(file) {
    const data = file.lessons?.[l - 1];
    if (!data) throw new Error(`У файлі тижня ${n} немає уроку ${l}`);
    const seenRec = app.state.lessons[key];
    if (view && seenRec && canLook(seenRec, view)) {
      past(seenRec, data, file, view);
      return;
    }
    if (!app.state.lessons[key]) {
      const recap = Array.isArray(data.recap) && data.recap.length > 0;
      if (app.update(startLesson(app.state, n, l, app.today(), { recap }), { render: false }) === 'stale') return;
      // Меню намальоване ще до старту: позначка «розпочато» – одразу.
      refreshRail(screen);
    }
    let rec = app.state.lessons[key];
    if (!rec) return;
    if (rec.status === 'done') {
      finished(rec, data);
      return;
    }
    const current = stepOf(rec, l, n);
    // Збережений крок невідомий чи зайвий: записуємо той, що показуємо, інакше «Далі» не спрацює з першого разу.
    if (current.id !== rec.step) {
      const fixed = { ...app.state, lessons: { ...app.state.lessons, [key]: { ...rec, step: current.id } } };
      if (app.update(fixed, { render: false }) === 'stale') return;
      rec = app.state.lessons[key];
    }
    const { count, items } = chips(rec, current);
    const ctx = {
      week: n, lesson: l, key, data, file, href, lexicon: lexiconFor(file),
      get topics() { return mem.topics; }, // теми довідника, щойно завантажаться
      moved: () => moved(data), // крок змінився всередині екрана
      onPart,
    };
    ctx.grammar = needGrammar(); // довідник завантажився або ні: помилки тут немає
    head = {
      title: h('h1', { tabindex: '-1' }, current.title),
      count: h('p', { class: 'step-count' }, count),
      steps: h('ol', { class: 'steps', 'aria-label': 'Кроки уроку' }, items),
    };
    swap(eyebrow(), head.title, head.count, head.steps, STEPS[current.id](app, ctx, done(current.id)));
    name(current.title);
    showRule(current.id, data).catch(err => app.fail(err, screen));
  }

  async function load() {
    let file;
    try {
      [file] = await Promise.all([app.loadWeek(n), app.player?.load(n, track)]);
    } catch (err) {
      const retry = h('button', { class: 'btn btn-main', type: 'button', onclick: async () => {
        retry.disabled = true;
        try {
          await load();
          (main.querySelector('.btn-main') ?? main.querySelector('h1'))?.focus();
        } catch (problem) {
          app.fail(problem, screen);
        }
      } }, 'Спробувати ще раз');
      swap(h('h1', { tabindex: '-1' }, mixed(plan.title)), h('div', { class: 'next is-ahead' },
        h('div', null,
          h('p', null, h('strong', null, 'Урок не завантажився')),
          h('p', null, err.offline
            ? 'Перевір інтернет і спробуй ще раз. Прогрес на місці.'
            : 'Сайт не віддав файл цього тижня. Якщо повтор не допоможе, скажи тому, хто веде курс. Прогрес на місці.')),
        retry));
      return;
    }
    if (!file) {
      swap(h('h1', { tabindex: '-1' }, mixed(plan.title)), h('div', { class: 'next' },
        h('div', null,
          h('p', null, h('strong', null, `Тиждень ${n} ще готується`)),
          h('p', null, 'Урок відкриється, щойно його допишуть. Тим часом повторюй слова й гортай граматику.')),
        h('a', { class: 'go-link', href: `#/week/${n}` }, 'До тижня')));
      return;
    }
    mem.weeks.set(weekKey, file);
    // Людина вже пішла з екрана: урок не починаємо.
    if (!screen.isConnected) return;
    show(file);
  }

  const known = mem.weeks.get(weekKey);
  if (known) show(known);
  else load().catch(err => app.fail(err, screen));
  return screen;
}
