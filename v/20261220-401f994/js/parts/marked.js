import { h, mixed } from '../dom.js';

// Текст із маркером: 'work{s}' → «work» і <mark>s</mark>. Решта, зокрема непарні дужки, – звичайний текст.
// Англійські шматки отримують lang="en".
// Позначена частина слова (cook{ing}, I{'m}) має клас is-part: без полів, щоб слово не розпадалося.
export const marked = text => text.split(/(\{[^{}]+\})/).flatMap((part, i, parts) => {
  if (i % 2 === 0) return part ? words(part) : [];
  const near = parts.slice(0, i).join('').replace(/[{}]/g, '').slice(-1) + parts.slice(i + 1).join('').replace(/[{}]/g, '').slice(0, 1);
  return h('mark', { class: /[\p{L}\p{N}'’]/u.test(near) ? 'is-part' : null }, words(part.slice(1, -1)));
});

// Самі розділові знаки й пробіли мови не мають.
const words = text => (/[a-z]/i.test(text) ? mixed(text) : [text]);
