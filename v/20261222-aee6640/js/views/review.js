// Екран «Повторення слів»: вільне повторення між уроками, до 25 слів за раз.
import { h, onLeave } from '../dom.js';
import { formatDay, plural } from '../text.js';
import { FREE_LIMIT, MANY_DUE, dueCount } from '../core/words.js';
import { phraseForm } from '../parts/phrase-form.js';
import { freshRun } from '../parts/word-run.js';
import { layout } from './layout.js';

const store = { read: state => state.freeReview, write: (state, draft) => ({ ...state, freeReview: draft }) };

export function review(app) {
  const home = main => h('button', { type: 'button', class: `btn ${main ? 'btn-main' : 'btn-quiet'}`, onclick: () => app.go('#/') }, 'До тижня');

  function none() {
    const days = Object.values(app.state.words).filter(w => !app.state.known.includes(w.id)).map(w => w.dueDay).sort();
    return h('div', { class: 'next' },
      h('div', null,
        h('p', null, h('strong', null, 'Сьогодні повторювати нічого')),
        h('p', null, days.length
          ? `Наступні слова – ${formatDay(days[0])}.`
          : 'Слова з уроків з\'являться тут наступного дня після уроку.')),
      home(true));
  }

  function end(totals, again) {
    const left = dueCount(app.state, app.today());
    return h('div', { class: 'next' },
      h('div', null, totals, left > 0 && h('p', null, `Ще чекають: ${plural(left, 'слово', 'слова', 'слів')}. Можна зараз, можна іншого дня.`)),
      h('div', { class: 'actions' },
        left > 0 && h('button', { type: 'button', class: 'btn btn-main', onclick: again }, 'Повторити ще'),
        home(left === 0)));
  }

  // Скільки чекало на початку цього повторення: підсумок радить те саме, що й перша картка.
  const run = app.state.freeReview;
  const waiting = dueCount(app.state, app.today()) + (run?.day === app.today() ? Object.keys(run.done ?? {}).length : 0);
  const advice = waiting > MANY_DUE
    ? `Слів назбиралося багато. Повтори їх цього тижня тричі, по ${FREE_LIMIT} за раз.`
    : `До ${FREE_LIMIT} слів за раз. Два такі повторення на тиждень, у дні без уроку, допомагають словам не забутися.`;
  const screen = layout(app, {
    at: { page: 'review' },
    main: h('div', { class: 'lesson' },
      h('h1', { tabindex: '-1' }, 'Повторення слів'),
      h('p', { class: 'lead' }, advice),
      h('div', { class: 'step' }, freshRun(app, { store, limit: FREE_LIMIT, none, end })),
      phraseForm(app)),
  });
  onLeave(screen, () => app.player?.stop());
  return screen;
}
