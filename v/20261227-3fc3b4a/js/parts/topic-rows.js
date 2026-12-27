// Підсумок вправ закріплення: рядок на кожне правило уроку. Стоїть після вправ і в їх перегляді.
import { h, mixed } from '../dom.js';
import { programOf } from '../core/program.js';
import { isFailed, repeatRows } from '../core/repeat.js';

export function topicRows(state, tasks) {
  const { topicTitle } = programOf(state);
  const rows = repeatRows(state, tasks);
  return [
    h('ul', { class: 'pages' }, rows.map(r => h('li', null,
      h('a', { href: `#/grammar/${r.topic}` }, mixed(topicTitle(r.topic) ?? r.topic)),
      h('span', null, r.total ? `${r.right} з ${r.total}` : '—')))),
    rows.some(r => isFailed(r) && state.rules[r.topic]?.weakLeft > 0)
      && h('p', null, 'Де помилок дві й більше, правило ще повернеться: додамо кілька завдань на нього в наступних уроках.'),
  ];
}
