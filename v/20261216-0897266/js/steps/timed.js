// Розповідь на час із записом за бажанням: спільне для трьох спроб (talk3) і діагностики.
import { downloadFile, fill, h, onLeave } from '../dom.js';
import { buzz, countdown, remaining } from '../device/timer.js';
import { createRecorder } from '../device/recorder.js';
import { clockFace } from './clockface.js';
import { button, markDrawn } from './parts.js';

// Записи спроб живуть лише тут, у пам'яті сторінки, і зникають разом з el.
// want – чи писати себе, blocked – мікрофон недоступний.
export function createTakes(el, { want = false } = {}) {
  const takes = {
    list: [],
    recorder: null,
    want,
    blocked: false,
    drop(n) {
      if (takes.list[n]) URL.revokeObjectURL(takes.list[n].url);
      delete takes.list[n];
    },
    release() {
      takes.recorder?.cancel();
      takes.recorder = null;
      takes.list.forEach((_, n) => takes.drop(n));
    },
  };
  onLeave(el, takes.release);
  return takes;
}

export const takeView = ({ url, blob, ext }, title, label, fileName) => h('div', { class: 'take' },
  h('p', null, title),
  h('audio', { controls: true, src: url, preload: 'metadata', 'aria-label': label }),
  button('Завантажити', () => downloadFile(`${fileName}.${ext}`, blob), 'btn-quiet btn-small'));

// Одна розповідь номер n на total секунд. Повертає { parts, open }: спершу покажи parts, тоді open(endsAt).
// endsAt – коли закінчиться вже почата розповідь, або null.
// nextText – кнопка, коли час вийшов; onAgain – якщо спробу можна повторити; before – що ще показати до початку.
// onBegin(endsAt) зберігає кінець; onFinish(секунд говорили або null) викликається один раз, коли запис уже готовий.
export function timedTalk(app, el, takes, { n = 0, total, nextText, before = null, onBegin, onAgain = null, onFinish }) {
  const face = clockFace(app.state.profile, total);
  const status = h('p', { role: 'status' });
  const actions = h('div', { class: 'stack' });
  let stopClock = () => {};
  let saving = Promise.resolve();
  let leaving = false;
  let until = 0;

  const act = (text, ...content) => {
    const focused = actions.contains(document.activeElement);
    status.textContent = text;
    status.hidden = !text;
    fill(actions, content);
    markDrawn();
    if (focused) el.focus({ preventScroll: true });
  };

  function ready() {
    face.set(total);
    face.note('');
    act(takes.blocked ? 'Мікрофон недоступний. Хочеш почути себе – увімкни диктофон телефона, а тоді починай.' : '',
      button('Почати', () => start().catch(app.fail)),
      !takes.blocked && h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: takes.want, onchange: e => { takes.want = e.target.checked; } }),
        'Записати себе'),
      before);
  }

  async function start() {
    if (!takes.want || takes.blocked) {
      begin();
      return;
    }
    const mine = createRecorder({ onEnd: () => face.note('Запис обірвався') });
    takes.recorder = mine;
    act('Дозволь доступ до мікрофона.', button('Почати без запису', () => {
      mine.cancel();
      takes.recorder = null;
      takes.want = false;
      begin();
    }, 'btn-quiet'));
    const result = await mine.start();
    // Поки чекали на дозвіл, людина могла почати без запису або піти.
    if (takes.recorder !== mine) {
      mine.cancel();
      return;
    }
    if (result === 'recording') {
      begin();
      return;
    }
    takes.recorder = null;
    takes.blocked = true;
    ready();
  }

  function begin() {
    const endsAt = Date.now() + total * 1000;
    onBegin(endsAt);
    run(endsAt);
  }

  function run(endsAt) {
    until = endsAt;
    if (remaining(endsAt, Date.now()) === 0) {
      over();
      return;
    }
    face.note(takes.recorder ? 'Іде запис' : '', Boolean(takes.recorder));
    act('', button('Закінчити раніше', finish, 'btn-quiet'));
    stopClock = countdown({
      el: face.el,
      endsAt,
      onTick: face.set,
      onEnd: () => {
        buzz();
        over();
      },
    });
  }

  function over() {
    face.set(0);
    face.note('');
    saving = keep();
    act('Час вийшов. Договори думку.',
      button(nextText, finish),
      onAgain && button('Ще раз цю спробу', () => {
        if (leaving) return;
        onAgain();
        saving.then(() => takes.drop(n));
        ready();
      }, 'btn-quiet'));
  }

  async function keep() {
    const mine = takes.recorder;
    takes.recorder = null;
    if (!mine) return;
    const { blob, ext } = await mine.stop();
    if (blob.size > 0 && el.isConnected) takes.list[n] = { blob, ext, url: URL.createObjectURL(blob) };
  }

  async function finish() {
    if (leaving) return;
    leaving = true;
    const spoken = total - remaining(until, Date.now());
    stopClock();
    await saving;
    await keep();
    // Закінчили, щойно почали: міряти нічого, а 0 виглядав би як замір.
    if (el.isConnected) onFinish(spoken || null);
  }

  return {
    parts: [face.el, status, actions],
    open(endsAt) {
      if (endsAt) run(endsAt);
      else ready();
    },
  };
}
