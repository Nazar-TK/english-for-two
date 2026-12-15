import { h } from './dom.js';

export const LETTER = { a: 'А', b: 'Б' };
export const partnerOf = profile => (profile === 'a' ? 'b' : 'a');

// Знак курсу: кожен голос – половина кола. А завжди ліворуч, Б праворуч.
// who: 'a', 'b' або 'both'; look: 'full' | 'outline' | 'closed' (половини зійшлися в коло).
export function halves(who, look = 'full') {
  const half = side => h('span', { class: `half half-${side}`, 'data-off': who !== 'both' && who !== side });
  return h('span', { class: `halves is-${look}`, 'data-who': who, 'aria-hidden': 'true' }, half('a'), half('b'));
}

// Двоє поруч: твоя половина повна, партнерова чекає. На другому телефоні навпаки.
export function pairMark(profile) {
  const side = s => h('div', { class: `seat seat-${s}`, 'data-mine': s === profile },
    h('span', { class: 'seat-letter' }, LETTER[s]),
    h('span', null, s === profile ? 'ти' : 'партнер'));
  return h('div', { class: 'seats', 'aria-hidden': 'true' }, side('a'), side('b'));
}

// Вибір А або Б: дотик до своєї половини кола.
export function profilePicker(selected, onPick) {
  const option = side => h('label', { class: `pick pick-${side}` },
    h('input', {
      type: 'radio', name: 'profile', value: side, checked: selected === side, onchange: () => onPick(side),
    }),
    h('span', { class: 'pick-half' }, LETTER[side]));
  return h('div', { class: 'picker', role: 'radiogroup', 'aria-label': 'Твоя буква' }, option('a'), option('b'));
}

// Кілька варіантів в один ряд. options: [[value, 'Підпис'], …]
export function choice(name, label, options, selected, onPick) {
  return h('div', { class: 'choice', role: 'radiogroup', 'aria-label': label },
    options.map(([value, text]) => h('label', null,
      h('input', { type: 'radio', name, value, checked: value === selected, onchange: () => onPick(value) }),
      h('span', null, text))));
}

export const backLink = (text = 'На головну', href = '#/') => h('a', { class: 'back', href }, text);
