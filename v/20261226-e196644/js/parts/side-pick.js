// Сторона чи роль у спільному уроці: 0 – для доріжки з основ, 1 – для next; її можна змінити.
// Зв'язку між ноутбуками немає, тож про другу сторону лише нагадуємо. Чернетка drafts[field]: { side: 0 | 1, …решта кроку }.
import { fill, h } from '../dom.js';
import { saveDraft } from '../core/course.js';
import { programOf } from '../core/program.js';

const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const OTHER_TAB = 'Цей крок тим часом змінився в іншій вкладці. Тут уже новіше.';

const WORDS = {
  side: { mine: 'Твоя сторона: ', other: 'Іншу сторону бере ', change: 'Змінити сторону' },
  role: { mine: 'Твоя роль: ', other: 'Іншу роль бере ', change: 'Змінити роль' },
};

export const sideOf = app => (programOf(app.state).track === 'next' ? 1 : 0);

// Розмову починає сторона 1: людина з основ спершу відповідає, а не веде. Ім'я лише в називному, без роду.
export const whoStarts = (app, side) => (side === 1 ? 'Починаєш ти.' : ['Починає ', h('em', null, app.state.partner), '.']);

// Картка з опорами (items – готові li). Сторона 1 опор не має: замість порожньої картки – як говорити.
export const helpCard = (side, title, items) => h('section', null,
  h('h2', null, items.length ? title : 'Як говорити'),
  items.length > 0 && h('ul', { class: 'facts' }, items),
  h('p', { class: 'side-tip' }, side === 1
    ? 'Українською не пояснюй. Якщо партнер не розуміє, скажи те саме простіше.'
    : ['Бракує слова? Спитай: ', h('span', { lang: 'en' }, 'How do you say …?')]));

// kind – 'side' | 'role'; options – [{ name }, { name }]; view(side, draft) – вміст цієї сторони;
// view отримує й save(change): false – інша вкладка встигла раніше, екран уже новіший.
export function sidePick(app, { key, field, kind, options, view }) {
  const words = WORDS[kind];
  const news = h('p', { class: 'run-news', role: 'status' });
  const body = h('div');
  const root = h('div', { class: 'side-pick' }, news, body);
  let asking = false;

  const read = () => {
    const d = app.state.lessons[key]?.drafts?.[field];
    const draft = isObj(d) ? d : {};
    return { ...draft, side: draft.side === 0 || draft.side === 1 ? draft.side : sideOf(app) };
  };
  let seen = JSON.stringify(read());

  function save(change) {
    const now = read();
    if (JSON.stringify(now) !== seen) {
      asking = false;
      draw();
      fill(news, OTHER_TAB);
      focusTitle();
      return false;
    }
    if (app.update(saveDraft(app.state, key, field, { ...now, ...change }), { render: false }) === 'stale') return false;
    seen = JSON.stringify(read());
    return true;
  }

  let title = null;
  // На заголовок, а не на кнопку: другий Enter нічого не вибере.
  const focusTitle = () => title?.focus();

  function pick(side) {
    if (!save({ side })) return;
    asking = false;
    draw();
    focusTitle();
  }

  function ask(on) {
    asking = on;
    draw();
    focusTitle();
  }

  const other = () => h('p', { class: 'pick-other' }, words.other, h('em', null, app.state.partner), '.');
  const button = (text, onclick) => h('button', { type: 'button', class: 'btn btn-quiet', onclick }, text);

  function chosen(side) {
    const next = 1 - side;
    title = asking
      ? h('p', { class: 'pick-ask', tabindex: '-1' }, `Змінити на «${options[next].name}»? Тоді партнерові потрібна «${options[side].name}».`)
      : h('h2', { tabindex: '-1' }, words.mine, options[side].name);
    return h('section', { class: 'pick' },
      title,
      h('div', { class: 'actions' }, asking
        ? [button('Так, змінити', () => pick(next)), button('Лишити як є', () => ask(false))]
        : [other(), h('button', { type: 'button', class: 'link', onclick: () => ask(true) }, words.change)]));
  }

  function draw() {
    const draft = read();
    seen = JSON.stringify(draft);
    fill(news);
    fill(body, chosen(draft.side), view(draft.side, draft, save));
  }

  draw();
  return root;
}
