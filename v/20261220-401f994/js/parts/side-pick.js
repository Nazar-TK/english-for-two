// Вибір сторони чи ролі в спільному уроці. Зв'язку між ноутбуками немає, тож про другу сторону лише нагадуємо.
// Чернетка drafts[field]: { side: 0 | 1 | null, …решта кроку }.
import { fill, h } from '../dom.js';
import { saveDraft } from '../core/course.js';

const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const OTHER_TAB = 'Цей крок тим часом змінився в іншій вкладці. Тут уже новіше.';

const WORDS = {
  side: { choose: 'Обери свою сторону', mine: 'Твоя сторона: ', other: 'Іншу сторону бере ', change: 'Змінити сторону' },
  role: { choose: 'Обери свою роль', mine: 'Твоя роль: ', other: 'Іншу роль бере ', change: 'Змінити роль' },
};

// Хто починає розмову: зв'язку немає, тож за номером сторони. Ім'я лише в називному, без роду.
export const whoStarts = (app, side) => (side === 0 ? 'Починаєш ти.' : ['Починає ', h('em', null, app.state.partner), '.']);

// kind – 'side' | 'role'; options – [{ name }, { name }]; view(side, draft) – що показати після вибору;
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
    return { ...draft, side: draft.side === 0 || draft.side === 1 ? draft.side : null };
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

  function chooser() {
    title = h('h2', { tabindex: '-1' }, words.choose);
    return h('section', { class: 'pick' },
      title,
      h('div', { class: 'actions' }, options.map((o, i) => button(o.name, () => pick(i))), other()));
  }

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
    fill(body, draft.side === null ? chooser() : [chosen(draft.side), view(draft.side, draft, save)]);
  }

  draw();
  return root;
}
