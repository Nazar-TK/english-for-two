// Таймер розмови: можна запустити, зупинити й не чіпати зовсім. Нічого не замикає.
// Чернетка drafts.timer: { endsAt } – іде, { left } – пауза (секунди), без неї – ще не запущено.
import { fill, h } from '../dom.js';
import { saveDraft } from '../core/course.js';
import { buzz, clock, countdown, remaining } from '../device/timer.js';

const ENTER_REST = 500;

export function talkTimer(app, { key, minutes }) {
  const total = minutes * 60;
  const read = () => {
    const d = app.state.lessons[key]?.drafts?.timer;
    if (Number.isFinite(d?.endsAt)) return { endsAt: d.endsAt };
    return Number.isFinite(d?.left) && d.left > 0 ? { left: Math.min(d.left, total) } : null;
  };
  const time = h('p', { class: 'timer-time' });
  const status = h('p', { class: 'timer-said', role: 'status' });
  let seen = null;
  let stop = () => {};
  let pressedAt = null;

  // Одна й та сама кнопка міняє напис: фокус лишається на ній.
  const main = h('button', {
    type: 'button', class: 'btn btn-quiet',
    // Затиснутий чи другий поспіль Enter не ставить щойно запущений таймер на паузу.
    onkeydown: event => {
      if (event.key === 'Enter' && (event.repeat || (pressedAt !== null && event.timeStamp - pressedAt < ENTER_REST))) event.preventDefault();
    },
    onclick: () => {
      pressedAt = performance.now();
      const now = read();
      const left = now?.endsAt ? remaining(now.endsAt, Date.now()) : now?.left ?? total;
      if (now?.endsAt && left > 0) save({ left });
      else save({ endsAt: Date.now() + (left || total) * 1000 });
    },
  });
  const again = h('button', { type: 'button', class: 'link', onclick: () => {
    main.focus();
    save(null);
  } }, 'Скинути');

  function save(next) {
    // Інша вкладка вже запустила чи зупинила: показуємо її таймер.
    if (JSON.stringify(read()) === seen && app.update(saveDraft(app.state, key, 'timer', next), { render: false }) === 'stale') return;
    draw();
  }

  function over() {
    main.textContent = 'Запустити ще раз';
    fill(time, clock(0));
    fill(status, 'Час вийшов. Домовтеся про останнє й переходьте далі.');
  }

  function draw() {
    stop();
    stop = () => {};
    const now = read();
    seen = JSON.stringify(now);
    again.hidden = now === null;
    fill(status);
    if (!now?.endsAt) {
      fill(time, clock(now?.left ?? total));
      main.textContent = now ? 'Продовжити' : 'Запустити таймер';
    } else if (remaining(now.endsAt, Date.now()) === 0) over();
    else {
      main.textContent = 'Пауза';
      stop = countdown({
        el: time, endsAt: now.endsAt,
        onTick: left => fill(time, clock(left)),
        onEnd: () => {
          over();
          buzz();
        },
      });
    }
  }

  draw();
  return h('section', { class: 'timer', 'aria-label': 'Таймер' }, time, main, again, status);
}
