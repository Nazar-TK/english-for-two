import { h } from '../dom.js';
import { lessonKey, recordHintTask } from '../core/flow.js';
import { button, count, line, mixed, speakButton, stage, stepDraft, supportPanel } from './parts.js';
import { createTakes, takeView, timedTalk } from './timed.js';

const SECONDS = [120, 90, 60];
// Екрани кроку по черзі: число – спроба, слово – екран між ними.
const SCREENS = [0, 'model', 1, 2, 'end'];
const NEXT = ['Порівняти зі зразком', 'Остання спроба', 'Далі'];

// Розповідь у три спроби. step: { question, model, support }.
// before – що показати під першою спробою, доки вона не почалась (крок claude дає тут шлях назад).
export function talk3(app, week, lesson, step, done, before = null) {
  const key = lessonKey(week.week, lesson);
  const { el, show } = stage();
  const draft = stepDraft(app, key, 'talk', { at: 0, endsAt: null, hint: false });
  const takes = createTakes(el);
  const recorded = () => takes.list.some(Boolean);

  // Наступний екран. Підказки рахуємо як одне завдання на всю розповідь, тим самим збереженням, що й перехід.
  function go() {
    const at = draft.get().at + 1;
    const last = SCREENS[at] === 'end';
    draft.set({ at, endsAt: null }, s => (last ? recordHintTask(s, key, draft.get().hint) : s));
    if (last && !recorded()) done();
    else open();
  }

  function open() {
    const screen = SCREENS[draft.get().at];
    if (screen === 'model') model();
    else if (screen === 'end') end();
    else attempt(screen);
  }

  const playback = () => recorded() && h('div', { class: 'takes' },
    takes.list.map((take, n) => takeView(take, `Спроба ${n + 1}`, `Запис спроби ${n + 1}`,
      `talk-week${week.week}-lesson${lesson}-try${n + 1}`)),
    h('p', { class: 'hint' }, 'Записи зникнуть, щойно підеш із цього кроку. Потрібен запис – завантаж його зараз.'));

  function model() {
    const advice = [
      'Фраза зі зразка, якої бракувало у твоїй розповіді.',
      'Місце, де слово не знайшлося: скажи його простіше або опиши.',
      `Правило тижня. ${week.rule.card.listenFor}`,
    ];
    show(
      h('p', { class: 'task' }, 'Порівняй зі своєю розповіддю й вибери одне-два місця, які зараз скажеш інакше.'),
      h('p', { class: 'model', lang: 'en' }, step.model),
      speakButton(step.model, 'Послухати зразок'),
      h('h2', null, 'Що виправити'),
      h('ul', { class: 'advice' }, advice.map(text => h('li', null, mixed(text)))),
      playback(),
      button('Друга спроба', go));
  }

  function end() {
    show(
      h('p', { class: 'task' }, recorded()
        ? 'Три спроби позаду. Послухай себе: що змінилося від спроби до спроби?'
        : 'Три спроби позаду.'),
      playback(),
      button('Далі', done));
  }

  function attempt(n) {
    const talk = timedTalk(app, el, takes, {
      n,
      total: SECONDS[n],
      nextText: NEXT[n],
      before: n === 0 ? before : null,
      onBegin: endsAt => draft.set({ endsAt }),
      onAgain: () => draft.set({ endsAt: null }),
      onFinish: go,
    });
    show(
      count('Спроба', n + 1, SECONDS.length),
      line(step.question),
      talk.parts,
      supportPanel(step.support[app.state.support] ?? step.support.more, () => {
        if (!draft.get().hint) draft.set({ hint: true });
      }));
    talk.open(draft.get().endsAt);
  }

  open();
  return el;
}
