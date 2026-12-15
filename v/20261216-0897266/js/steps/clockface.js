import { h } from '../dom.js';
import { clock } from '../device/timer.js';

// Таймер: половина кола власника – це його час говорити, цифри стоять на місці другої половини.
// clockFace('both', …) – спільний час двох: обидві половини тануть разом.
// set(секунди) показує, скільки лишилося; note(текст) – рядок під цифрами.
const half = side => h('div', { class: 'timer-half', 'data-half': side, 'aria-hidden': 'true' });

export function clockFace(profile, total) {
  const digits = h('p', { class: 'timer-digits', role: 'timer' });
  const under = h('p', { class: 'timer-note' });
  const el = h('div', { class: 'timer', 'data-who': profile },
    profile === 'both' ? h('div', { class: 'timer-pair' }, half('a'), half('b')) : half(profile),
    h('div', { class: 'timer-text' }, digits, under));
  function set(seconds) {
    const left = Math.min(seconds, total);
    const text = clock(left);
    if (digits.textContent === text) return;
    digits.textContent = text;
    digits.toggleAttribute('data-long', text.length > 4);
    el.style.setProperty('--left', left / total);
  }
  const note = (text, recording = false) => {
    under.textContent = text;
    under.toggleAttribute('data-recording', recording);
  };
  set(total);
  return { el, set, note };
}
