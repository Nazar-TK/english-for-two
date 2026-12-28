import { h, mixed } from '../dom.js';
import { topicTitle } from '../core/program.js';
import { marked } from './marked.js';
import { timeline } from './timeline.js';

const part = (title, name, ...content) => h('section', { class: `rule-${name}` }, h('h2', null, title), content);

const table = ({ head, rows }) => h('table', null,
  h('thead', null, h('tr', null, head.map(cell => h('th', { scope: 'col' }, marked(cell))))),
  h('tbody', null, rows.map(([first, ...rest]) => h('tr', null,
    h('th', { scope: 'row' }, marked(first)), rest.map(cell => h('td', null, marked(cell)))))));

// Сторінка правила: порядок частин однаковий для всіх тем. Та сама для сайту, уроку й PDF, тож про застосунок не знає.
// compact – для вузької колонки в уроці: без назви, порівняння, лінії часу й посилань.
// href – куди ведуть «Дивись також» (у PDF адреси інші); null – такої сторінки в книзі немає.
export function topicPage(topic, { compact = false, href = id => `#/grammar/${id}` } = {}) {
  const line = compact ? null : timeline(topic.timeline);
  const { mistake } = topic;
  const see = compact ? [] : topic.see.filter(id => topicTitle(id) && href(id));
  return h('article', { class: compact ? 'rule is-compact' : 'rule' },
    !compact && [h('h1', { tabindex: '-1' }, mixed(topic.title)), h('p', { class: 'lead' }, mixed(topic.uk))],
    part('Коротко', 'short', h('p', null, marked(topic.short))),
    part('Як будується', 'table', table(topic.table)),
    part('Слова-підказки', 'hints', h('ul', null, topic.hints.map(hint => h('li', null, marked(hint))))),
    !compact && part('Порівняй', 'compare', h('ul', null, topic.compare.map(({ en, uk }) => h('li', null,
      h('p', { lang: 'en' }, marked(en)), h('p', null, marked(uk)))))),
    part('Типова помилка', 'mistake',
      h('dl', null,
        h('div', { class: 'is-wrong' }, h('dt', null, 'Не так'), h('dd', { lang: 'en' }, h('s', null, marked(mistake.wrong)))),
        h('div', { class: 'is-right' }, h('dt', null, 'Правильно'), h('dd', { lang: 'en' }, marked(mistake.right)))),
      h('p', null, marked(mistake.why))),
    line && part('На лінії часу', 'time', line),
    see.length > 0 && part('Дивись також', 'see', h('ul', null, see.map(id => h('li', null, h('a', { href: href(id) }, mixed(topicTitle(id))))))));
}
