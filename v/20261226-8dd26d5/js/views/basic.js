// Екран «Базові слова теми»: переклад відкривається натисканням, «Не знаю» кладе слово в повторення.
import { fill, h, mixed, onLeave } from '../dom.js';
import { WEEKS, programOf } from '../core/program.js';
import { BASIC_CONSOLIDATION, BASIC_PER_WEEK, gapOf, queueBasic, takeBasic } from '../core/words.js';
import { sayButton } from '../parts/say.js';
import { layout, refreshRail } from './layout.js';

// Слово в чергу й одразу, скільки є місця, в повторення. Слова інших тижнів місця не займають:
// вони чекають на тиждень закріплення.
export function addBasic(state, word, today) {
  const queued = queueBasic(state, word);
  if (queued === state) return state;
  const mine = b => b.week === word.week;
  const taken = takeBasic({ ...queued, basicQueue: queued.basicQueue.filter(mine) }, word.week, today);
  const left = new Set(taken.basicQueue.map(b => b.id));
  return { ...taken, basicQueue: queued.basicQueue.filter(b => !mine(b) || left.has(b.id)) };
}

export function basic(app, { week: n }) {
  const plan = WEEKS[n - 1];
  const limit = plan.kind === 'repeat' ? BASIC_CONSOLIDATION : BASIC_PER_WEEK;
  const main = h('div', { class: 'lesson words-screen' });
  const title = h('h1', { tabindex: '-1' }, 'Базові слова: ', mixed(plan.title));
  const back = () => h('p', null, h('a', { class: 'go-link', href: `#/week/${n}` }, 'До тижня'));
  const screen = layout(app, { at: { week: n }, main });
  onLeave(screen, () => app.player?.stop());
  const body = h('div');
  fill(main, title, body);

  function message(strong, text, action) {
    fill(body, h('div', { class: 'next' }, h('div', null, h('p', null, h('strong', null, strong)), h('p', null, text)), action ?? back()));
  }

  function show(words) {
    const total = h('p', { class: 'run-count', role: 'status' });
    const count = () => {
      const waiting = app.state.basicQueue.filter(b => b.week === n).length;
      fill(total, `Узято на цей тиждень: ${app.state.basicTaken[n] ?? 0} з ${limit}.`, waiting > 0 && ` У черзі: ${waiting}.`);
    };

    function row(word) {
      const { before, answer, after } = gapOf(word.gap);
      const more = h('div', { id: `more-${word.id}`, class: 'base-more', hidden: true },
        h('p', { class: 'word-uk' }, mixed(word.uk)),
        h('p', { class: 'word-text', lang: 'en' }, h('span', null, before, h('mark', null, answer), after), app.player && sayButton(app.player, word.gap, 'f')),
        h('p', { class: 'word-gap-uk' }, mixed(word.gapUk)));
      const toggle = h('button', {
        type: 'button', class: 'base-en', lang: 'en', 'aria-expanded': 'false', 'aria-controls': `more-${word.id}`,
        onclick: () => open(more.hidden),
      }, word.en);
      const open = on => {
        more.hidden = !on;
        toggle.setAttribute('aria-expanded', String(on));
      };
      const side = h('div', { class: 'base-side' });
      const drawSide = () => {
        const { state } = app;
        const text = state.known.includes(word.id) ? 'Знаєш'
          : state.words[word.id] ? 'У повторенні'
            : state.basicQueue.some(b => b.id === word.id) ? 'У черзі' : null;
        fill(side, text ? h('span', { class: 'base-state' }, text)
          : h('button', { type: 'button', class: 'btn btn-quiet', 'aria-label': `Не знаю: ${word.en}`, onclick: dontKnow }, 'Не знаю'));
      };
      function dontKnow() {
        const state = addBasic(app.state, word, app.today());
        if (state !== app.state && app.update(state, { render: false }) === 'stale') return;
        open(true);
        drawSide();
        count();
        refreshRail(screen);
        toggle.focus();
      }
      drawSide();
      return h('li', { class: 'base-word', 'data-word': word.id }, h('div', null, toggle, more), side);
    }

    count();
    fill(body,
      h('p', { class: 'lead' }, 'Натисни на слово, щоб побачити переклад. Якщо не знаєш його, натисни «Не знаю»: воно піде в повторення із завтра.'),
      h('p', { class: 'lead' }, `За тиждень додається до ${limit} слів, решта чекає в черзі до тижня закріплення.`),
      total,
      h('ul', { class: 'base-words' }, words.map(w => row({ ...w, week: n, kind: 'basic' }))),
      back());
  }

  async function load() {
    fill(body, h('p', { class: 'lead loading' }, 'Завантажую слова…'));
    let file;
    try {
      [file] = await Promise.all([app.loadWeek(n), app.player?.load(n, programOf(app.state).track)]);
    } catch (err) {
      message('Слова не завантажилися', err.offline
        ? 'Перевір інтернет і спробуй ще раз. Прогрес на місці.'
        : 'Сайт не віддав файл цього тижня. Якщо повтор не допоможе, скажи тому, хто веде курс. Прогрес на місці.',
      h('button', { type: 'button', class: 'btn btn-main', onclick: () => {
        load().then(() => { if (screen.isConnected) (body.querySelector('.next button') ?? title).focus(); }).catch(problem => app.fail(problem, screen));
        title.focus();
      } }, 'Спробувати ще раз'));
      return;
    }
    if (!file) message(`Тиждень ${n} ще готується`, 'Слова з\'являться разом з уроками.');
    else if (!file.basic?.length) message('Базових слів тут немає', 'У цьому тижні їхнього списку немає.');
    else show(file.basic);
  }
  load().catch(err => app.fail(err, screen));
  return screen;
}
