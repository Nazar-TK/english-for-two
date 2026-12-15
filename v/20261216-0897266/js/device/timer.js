// Секунди до кінця. Рахуємо від часу завершення, а не тиками: заблокований телефон час не розтягує.
export const remaining = (endsAt, now) => Math.max(0, Math.ceil((endsAt - now) / 1000));

export const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// Не дає екрану згаснути, доки не викличуть повернену функцію. Після повернення на сторінку просить ще раз:
// схована сторінка це право втрачає. Без підтримки чи дозволу нічого не робить.
function keepAwake() {
  let wanted = true;
  let lock = null;
  const free = l => Promise.resolve(l?.release()).catch(() => {});
  async function ask() {
    if (!wanted || document.hidden || !navigator.wakeLock || (lock && !lock.released)) return;
    try {
      const got = await navigator.wakeLock.request('screen');
      if (wanted) lock = got;
      else free(got);
    } catch {
      // екран згасатиме як завжди
    }
  }
  document.addEventListener('visibilitychange', ask);
  ask();
  return () => {
    wanted = false;
    document.removeEventListener('visibilitychange', ask);
    free(lock);
  };
}

const ATTACH_TICKS = 20;

// Відлік до endsAt (мілісекунди, як Date.now()). onTick(секунди) одразу й далі, onEnd() один раз на нулі.
// Зупиняється сам, коли el зник зі сторінки. Повертає функцію, яка зупиняє відлік раніше.
export function countdown({ el, endsAt, onTick, onEnd, every = 250 }) {
  const letSleep = keepAwake();
  let shown = false;
  let waiting = 0;
  let timer = null;

  function stop() {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
    document.removeEventListener('visibilitychange', tick);
    letSleep();
  }

  function tick() {
    // Елемент потрапляє на сторінку трохи пізніше, ніж починається відлік.
    if (el.isConnected) shown = true;
    else if (shown || ++waiting > ATTACH_TICKS) {
      stop();
      return;
    }
    const left = remaining(endsAt, Date.now());
    onTick(left);
    if (left === 0) {
      stop();
      onEnd();
    }
  }

  timer = setInterval(tick, every);
  document.addEventListener('visibilitychange', tick);
  onTick(remaining(endsAt, Date.now()));
  return stop;
}

// Короткий сигнал на нулі там, де телефон це вміє.
export const buzz = () => { navigator.vibrate?.(300); };
