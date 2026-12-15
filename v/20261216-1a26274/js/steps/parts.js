// Спільні частини кроків заняття.
import { fill, h } from '../dom.js';
import { halves } from '../ui.js';
import { splitLang } from '../text.js';
import { saveDraft } from '../core/flow.js';
import { findVoice, speakLine, stopSpeaking } from '../device/speech.js';

// Другий дотик подвійного натискання влучає вже в кнопку нового екрана. Перші миті їх не слухаємо.
const SETTLE = 350;
let drawnAt = 0;
export const markDrawn = () => { drawnAt = Date.now(); };
export function guardTaps(el) {
  el.addEventListener('click', e => {
    if (Date.now() - drawnAt >= SETTLE) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
}

// Місце, де крок показує свої екрани один за одним. show(…) замінює вміст, веде вгору й переносить фокус.
export function stage() {
  const el = h('div', { class: 'stage', tabindex: '-1' });
  let first = true;
  function show(...content) {
    stopSpeaking();
    fill(el, content);
    markDrawn();
    if (!first) {
      window.scrollTo(0, 0);
      el.focus({ preventScroll: true });
    }
    first = false;
  }
  return { el, show };
}

// Чернетка кроку в записі заняття: об'єкт під drafts[field]. Зберігає без перемальовування.
// set(patch, change): change(state) змінює щось іще тим самим збереженням.
export function stepDraft(app, key, field, initial) {
  const get = () => ({ ...initial, ...app.state.lessons[key]?.drafts[field] });
  const set = (patch, change = s => s) => {
    app.update(saveDraft(change(app.state), key, field, { ...get(), ...patch }), { render: false });
  };
  return { get, set };
}

export const button = (text, onclick, look = '') => h('button', { class: `btn ${look}`.trim(), type: 'button', onclick }, text);

// Український текст, у якому трапляється англійське.
export const mixed = text => splitLang(text).map(p => (p.en ? h('span', { lang: 'en' }, p.text) : p.text));

export const line = text => h('p', { class: 'line', lang: 'en' }, text);

export const count = (what, n, total) => h('p', { class: 'hint' }, `${what} ${n} з ${total}`);

// Підказки, згорнуті, доки не попросять. onOpen – людина в них зазирнула.
export const supportPanel = (hints, onOpen) => h('details', { class: 'fold', ontoggle: e => { if (e.target.open) onOpen(); } },
  h('summary', null, 'Підказки'),
  h('ul', { class: 'fold-body hints' }, hints.map(text => h('li', null, mixed(text)))));

// Одне запитання на місці перед видаленням.
export const confirmDelete = (question, onYes, onNo) => [
  h('p', { role: 'alert' }, question),
  h('div', { class: 'marks' },
    button('Так, видалити', onYes, 'btn-quiet btn-small'),
    button('Лишити', onNo, 'btn-quiet btn-small')),
];

// Роль і цілі однієї сторони.
export const roleCard = (who, { role, goals }, title) => h('section', { class: 'part', 'data-who': who },
  h('h2', null, title),
  h('p', { class: 'task' }, mixed(role)),
  h('ul', null, goals.map(text => h('li', null, mixed(text)))));

// Твоя черга говорити: порожня половина кола чекає на голос.
export const yourTurn = (profile, text = 'Скажи вголос') => h('div', { class: 'turn', 'data-who': profile },
  halves(profile, 'outline'), h('p', null, text));

// Кнопка озвучки з'являється, лише коли в телефоні є англійський голос.
export function speakButton(text, label = 'Послухати') {
  const el = button(label, async () => {
    if (await speakLine(text) === 'unavailable') el.hidden = true;
  }, 'btn-quiet btn-small btn-sound');
  el.hidden = true;
  findVoice().then(voice => { el.hidden = !voice; });
  return el;
}

// Речення вголос, тоді зразок, тоді чесна позначка. onResult(true | false).
export function sayAndCheck(app, show, { uk, sample, label }, onResult) {
  show(
    label,
    h('p', { class: 'task' }, mixed(uk)),
    yourTurn(app.state.profile),
    button('Показати зразок', () => show(
      label,
      h('p', { class: 'task' }, mixed(uk)),
      h('div', { class: 'answer' }, line(sample), speakButton(sample)),
      h('p', null, 'Твоє речення може бути іншим. Головне, щоб правило було на місці.'),
      h('div', { class: 'marks' },
        button('Вийшло', () => onResult(true), 'btn-quiet'),
        button('Не вийшло', () => onResult(false), 'btn-quiet')),
    )),
  );
}
