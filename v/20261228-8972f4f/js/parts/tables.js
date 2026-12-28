import { h, mixed } from '../dom.js';

const head = names => h('thead', null, h('tr', null, names.map(name => h('th', { scope: 'col' }, mixed(name)))));
const en = text => h('td', { lang: 'en' }, text);

export const verbTable = verbs => h('table', { class: 'book verbs' },
  head(['Основна форма', 'Past Simple', 'Третя форма', 'Переклад']),
  h('tbody', null, verbs.map(v => h('tr', null,
    h('th', { scope: 'row', lang: 'en' }, v.base), en(v.past), en(v.third), h('td', null, v.uk)))));

export const prepositionTables = groups => groups.map(({ group, rows }) => h('section', { class: 'book-part' },
  h('h2', null, mixed(group)),
  h('table', { class: 'book' },
    head(['Значення', 'Приклад', 'Переклад']),
    h('tbody', null, rows.map(r => h('tr', null, h('th', { scope: 'row' }, mixed(r.use)), en(r.en), h('td', null, r.uk)))))));
