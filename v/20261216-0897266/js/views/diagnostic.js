import { fill, h, onLeave } from '../dom.js';
import { backLink, choice } from '../ui.js';
import { plural } from '../text.js';
import { leftOut } from '../core/backup.js';
import { initialSupport } from '../core/adapt.js';
import { countWords, speechCheck, wordsPerMinute } from '../core/speed.js';
import {
  addDiagnosticResult, diagnosticCheck, finishDiagnostic, finishDiagnosticSpeech, saveDiagnostic,
} from '../core/flow.js';
import { clock } from '../device/timer.js';
import { stopSpeaking } from '../device/speech.js';
import { button, count, guardTaps, line, markDrawn, mixed, stage } from '../steps/parts.js';
import { sayAndGrade } from '../steps/recall.js';
import { createTakes, takeView, timedTalk } from '../steps/timed.js';

// Частини по черзі: назва, приблизні хвилини, як зветься одне завдання, вступ до першого й рядок під відповіддю.
const PARTS = [
  { name: 'Розкажи про себе', minutes: 5 },
  {
    name: 'Що скажеш у такій ситуації?', minutes: 9, what: 'Ситуація', key: 'situations',
    intro: 'Уяви себе там і скажи це англійською вголос, як виходить. Тоді відкрий відповідь.',
    note: 'Можна сказати й іншими словами. Головне, щоб тебе зрозуміли.',
  },
  {
    name: 'Склади речення', minutes: 6, what: 'Речення', key: 'sentences',
    intro: 'Тут граматика з усього курсу, навіть та, що буде аж наприкінці. Не знати її зараз нормально.',
    note: 'Слова можуть бути інші. Дивись, чи так само побудовано речення.',
  },
];

// Розповідь: at – 'ready' (ще не почалась), 'talk' (іде до endsAt), 'after' (питання про неї).
const NEW_TALK = { at: 'ready', endsAt: null, seconds: null, recorded: false, transcript: '', pauses: null, ease: null };

export function diagnostic(app) {
  const screen = h('section', { class: 'screen lesson-screen' });
  guardTaps(screen);
  onLeave(screen, stopSpeaking);

  const plain = (...content) => {
    fill(screen, backLink(), content);
    markDrawn();
  };

  async function open() {
    plain(h('p', { class: 'loading hint' }, 'Завантажую діагностику…'));
    const week = await app.loadWeek(0).catch(() => null);
    if (!screen.isConnected) return;
    if (week) {
      run(app, week, screen, plain);
      return;
    }
    plain(h('h1', null, 'Діагностика не завантажилася'),
      h('p', { class: 'lead', role: 'alert' }, 'Перевір інтернет і спробуй ще раз. Твої відповіді на місці.'),
      button('Спробувати ще раз', () => open().catch(app.fail)));
  }

  if (app.state.diagnostic?.doneDay) plain(summary(app.state));
  else open().catch(app.fail);
  return screen;
}

function run(app, week, screen, plain) {
  const tasks = [1, 2].flatMap(part => week[PARTS[part].key].map((task, i, { length }) => ({ ...task, part, i, length })));
  const results = () => app.state.diagnostic?.results ?? [];
  const draft = () => ({ ...NEW_TALK, hint: false, ...app.state.diagnostic?.draft });
  const save = patch => app.update(saveDiagnostic(app.state, patch, app.today()), { render: false });
  const { el, show } = stage();
  const takes = createTakes(el, { want: true });
  const head = h('header', { class: 'lesson-head' });
  const name = h('h1', { class: 'step-name' });

  // Яка частина й скільки лишилося. passed – пройдена частка цієї частини.
  function place(part, passed, title = PARTS[part].name) {
    const left = PARTS.slice(part).reduce((sum, p) => sum + p.minutes, 0) - PARTS[part].minutes * passed;
    fill(head,
      backLink('Перерва'),
      h('p', { class: 'hint' }, `Частина ${part + 1} з 3, ще ${Math.ceil(left)} хв`),
      h('div', { class: 'path', 'aria-hidden': 'true' }, PARTS.map(({ minutes }, i) => h('span', {
        style: `flex-grow: ${minutes}; --passed: ${passed}`, 'data-at': i < part ? 'done' : i === part ? 'now' : 'next',
      }))));
    name.textContent = title;
  }

  function next() {
    if (!diagnosticCheck(app.state)) speech();
    else if (results().length < tasks.length) task();
    else finish();
  }

  /* Розповідь */

  function speech() {
    place(0, 0);
    const { at } = draft();
    if (at === 'after') about();
    else if (at === 'talk') broken();
    else talk();
  }

  function again() {
    takes.drop(0);
    save(NEW_TALK);
    speech();
  }

  function talk() {
    const one = timedTalk(app, el, takes, {
      total: week.speech.seconds,
      nextText: 'Далі',
      before: h('p', { class: 'hint' }, 'За записом можна порахувати паузи. Він живе лише на цій сторінці й нікуди не надсилається.'),
      onBegin: endsAt => save({ ...NEW_TALK, at: 'talk', endsAt }),
      onFinish: seconds => {
        save({ at: 'after', endsAt: null, seconds, recorded: Boolean(takes.list[0]) });
        about();
      },
    });
    show(
      h('p', null, 'Говори без підготовки, як є.'),
      line(week.speech.question),
      one.parts);
    one.open(null);
  }

  // Сторінку закрили посеред розповіді: скільки справді говорили, вже не дізнатися.
  function broken() {
    show(
      h('p', { class: 'task' }, 'Розповідь перервалася: сторінку було закрито. Якщо був запис, він зник.'),
      button('Розказати ще раз', again),
      button('Іти далі без неї', () => {
        save({ at: 'after', endsAt: null });
        about();
      }, 'btn-quiet'),
      h('p', { class: 'hint' }, 'Без розповіді не буде часу, темпу й пауз. На решту діагностики це не впливає.'));
  }

  // Питання про розповідь. Питаємо лише те, на що можна відповісти чесно.
  function about() {
    const take = takes.list[0];
    const { seconds, recorded, transcript, ease } = draft();
    const error = h('p', { class: 'error', role: 'alert' });
    place(0, 0.5, 'Про твою розповідь');
    const done = button('Далі, до ситуацій', () => {
      const d = draft();
      if (!d.ease) {
        error.textContent = 'Обери число від 1 до 5, тоді йди далі.';
        return;
      }
      const check = speechCheck({ week: 0, day: app.today(), ...d });
      app.update(finishDiagnosticSpeech(app.state, check, app.today()), { render: false });
      takes.release();
      next();
    });
    show(
      recorded && !take && h('div', { class: 'note stack' },
        h('p', null, 'Запис зник: він жив, лише доки сторінка була відкрита. Можна йти далі без нього. Якщо розкажеш ще раз, відповіді про цю розповідь зітруться.'),
        button('Розказати ще раз', again, 'btn-quiet btn-small')),
      h('div', { class: 'field' },
        h('p', { class: 'task' }, 'Наскільки легко було говорити?'),
        choice('ease', 'Легкість від 1 до 5', [1, 2, 3, 4, 5].map(n => [n, String(n)]), ease, n => {
          error.textContent = '';
          save({ ease: n });
        }),
        h('p', { class: 'hint' }, '1 – дуже важко, 5 – легко')),
      take && h('div', { class: 'takes' },
        takeView(take, 'Послухай себе', 'Запис розповіді', 'talk-diagnostic'),
        h('p', { class: 'hint' }, 'Запис зникне, щойно підеш далі. Хочеш лишити – завантаж його зараз.')),
      (take || draft().pauses !== null) && pauses(Boolean(take)),
      seconds > 0 && speed(seconds, transcript, Boolean(take)),
      error, done);
  }

  // Лічильник під час прослуховування. null – не рахували, 0 – пауз не було.
  function pauses(listening) {
    const total = h('p', { class: 'task', role: 'status' });
    const set = n => {
      save({ pauses: n });
      draw();
    };
    const more = button('', () => set((draft().pauses ?? 0) + 1), 'btn-quiet');
    const less = button('', () => {
      const n = draft().pauses;
      set(n === null ? 0 : n === 0 || !listening ? null : n - 1);
    }, 'btn-quiet');
    function draw() {
      const n = draft().pauses;
      total.textContent = `Довгих пауз: ${n ?? '—'}`;
      more.textContent = n > 0 ? 'Ще одна' : 'Є пауза';
      less.textContent = n === null ? 'Жодної' : n === 0 || !listening ? 'Не рахувати' : 'Прибрати';
      less.hidden = !listening && n === null;
    }
    draw();
    return h('div', { class: 'field' },
      total,
      listening && h('p', { class: 'hint' }, 'Увімкни запис і торкай щоразу, коли тиша триває довше за 2 секунди. Можна не рахувати.'),
      h('div', { class: 'marks' }, listening && more, less));
  }

  // Темп рахуємо лише з тексту цієї самої розповіді, тож звідки його взяти, кажемо прямо.
  function speed(seconds, transcript, listening) {
    const result = h('p', { role: 'status' });
    const draw = () => {
      const text = draft().transcript;
      const words = countWords(text);
      result.textContent = words > 0
        ? `${plural(words, 'слово', 'слова', 'слів')} за ${clock(seconds)}, тобто ${wordsPerMinute(text, seconds)} за хвилину.`
        : '';
      result.hidden = words === 0;
    };
    draw();
    return h('details', { class: 'fold', open: transcript !== '' },
      h('summary', null, 'Порахувати темп, за бажанням'),
      h('div', { class: 'fold-body' },
        h('label', { for: 'story' }, listening
          ? 'Слухай запис і надиктуй або впиши все, що там сказано, з помилками теж.'
          : 'Є запис цієї розповіді на диктофоні? Надиктуй або впиши з нього все, що там сказано, з помилками теж.'),
        h('textarea', {
          id: 'story', rows: 5, lang: 'en', value: transcript, autocapitalize: 'off', spellcheck: 'false',
          oninput: e => {
            save({ transcript: e.target.value });
            draw();
          },
        }),
        result,
        h('p', { class: 'hint' }, 'З пам\'яті не пиши: вийде інша розповідь, і темп буде неправдивий. Текст, темп і паузи лишаються на цьому телефоні, у результати потраплять, лише якщо дозволиш.')));
  }

  /* Ситуації й речення */

  function task() {
    const at = results().length;
    const { uk, en, hint, part, i, length } = tasks[at];
    const { what, intro, note } = PARTS[part];
    place(part, i / length);
    sayAndGrade(app, show, {
      intro: i === 0 && h('p', null, intro),
      head: [count(what, i + 1, length), h('p', { class: 'task' }, mixed(uk))],
      en,
      hintText: hint,
      hinted: draft().hint,
      note,
      onHint: () => save({ hint: true }),
      onGrade: grade => {
        const answered = addDiagnosticResult(app.state, at, grade, app.today());
        // Остання відповідь і завершення – одним збереженням.
        const last = at + 1 === tasks.length;
        if (answered !== app.state) {
          app.update(last ? finishDiagnostic(answered, app.today()) : answered, { render: false });
        }
        if (last) finish();
        else next();
      },
    });
  }

  function finish() {
    if (!app.state.diagnostic.doneDay) app.update(finishDiagnostic(app.state, app.today()), { render: false });
    plain(summary(app.state));
    window.scrollTo(0, 0);
    screen.closest('[tabindex]')?.focus({ preventScroll: true });
  }

  fill(screen, head, name, el);
  next();
}

/* Підсумок */

const MARKS = [['clean', 'без підказки'], ['hint', 'з підказкою'], ['miss', 'поки не вийшло']];
const orDash = (value, text = String) => (value === null || value === undefined ? '—' : text(value));

// Що виміряно й що курс із цим робить. Без оцінок.
function summary(state) {
  const results = state.diagnostic.results ?? [];
  const check = diagnosticCheck(state);
  const clean = results.filter(r => r === 'clean').length;
  const gone = check && leftOut(check);
  const facts = check && [
    ...(gone ? [] : [
      ['Час', orDash(check.seconds, clock)],
      ['Слів', orDash(check.words)],
      ['Слів за хвилину', orDash(check.wpm)],
      ['Довгих пауз', orDash(check.pauses)],
    ]),
    ['Легкість', orDash(check.ease, n => `${n} з 5`)],
  ];
  const started = state.weeks[1]?.startedDay;
  return [
    h('h1', null, 'Діагностику пройдено'),
    results.length > 0 && [
      h('p', { class: 'lead' }, `Без підказки вийшло ${clean} з ${results.length}. ${initialSupport(results) === 'more'
        ? 'Це менше половини, тож на початку в завданнях буде більше підказок.'
        : 'Це половина або більше, тож на початку в завданнях буде менше підказок.'} Змінити це можна в налаштуваннях.`),
      h('div', { class: 'tally' }, MARKS.map(([result, text]) => {
        const n = results.filter(r => r === result).length;
        return h('div', null,
          h('p', null, h('strong', null, String(n)), ` ${text}`),
          h('div', { class: `tally-marks is-${result}`, 'aria-hidden': 'true' }, Array.from({ length: n }, () => h('span'))));
      })),
    ],
    facts && [
      h('h2', null, 'Розповідь'),
      h('dl', { class: 'facts is-table' }, facts.map(([what, value]) => h('div', null, h('dt', null, what), h('dd', null, value)))),
      gone && h('p', { class: 'hint' }, 'Часу, темпу й пауз немає в копії, з якої відновлено курс.'),
      h('p', { class: 'hint' }, `${facts.some(([, value]) => value === '—') ? 'Риска означає, що цього не міряли. ' : ''}Це точка відліку: на тижнях 4, 8 і 12 порівняєш нову розповідь лише зі своєю попередньою.`),
    ],
    h('a', { class: 'btn', href: '#/' }, started ? 'На головну' : 'До тижня 1'),
  ];
}
