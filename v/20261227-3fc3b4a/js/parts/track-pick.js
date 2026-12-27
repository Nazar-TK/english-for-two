import { h } from '../dom.js';

export const TRACK_NAMES = { base: 'Починаю з основ', next: 'Основи знаю, вчуся говорити' };

// Вибір доріжки, спільний для вітання й налаштувань.
// read() → 'base' | 'next' або null: тоді помилку вже показано, а фокус стоїть на першому варіанті.
export function trackPick(track = null) {
  const error = h('p', { class: 'error', id: 'track-error', role: 'alert' });
  const inputs = Object.keys(TRACK_NAMES).map(value => h('input', {
    type: 'radio', name: 'track', id: `track-${value}`, value, checked: value === track, 'aria-describedby': 'track-error',
    onchange: () => { error.textContent = ''; },
  }));
  return {
    el: h('fieldset', { class: 'tracks' },
      h('legend', null, 'З чого починаєш?'),
      inputs.map(input => h('div', { class: 'check' }, input, h('label', { for: input.getAttribute('id') }, TRACK_NAMES[input.value]))),
      error),
    read() {
      const value = inputs.find(i => i.checked)?.value ?? null;
      if (value) return value;
      error.textContent = 'Обери, з чого починаєш.';
      inputs[0].focus();
      return null;
    },
  };
}
