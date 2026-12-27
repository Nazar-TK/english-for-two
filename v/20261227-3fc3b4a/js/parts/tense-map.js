import { h, mixed } from '../dom.js';
import { NEXT_ONLY } from '../core/program.js';
import { soundTopics } from '../core/topics.js';
import { KEYS, TIMES, sample, timeline } from './timeline.js';

// Порядок – як на лінії: від минулого до майбутнього. Perfect окремо: він з'єднує два часи.
export const TENSE_GROUPS = [
  { id: 'past', title: 'Минуле', topics: ['was-were', 'past-simple', 'past-simple-questions', 'used-to', 'used-to-would', 'past-continuous', 'past-simple-or-continuous', 'was-going-to', 'said-told'] },
  { id: 'now', title: 'Теперішнє', topics: ['present-simple', 'present-simple-questions', 'present-continuous', 'simple-or-continuous', 'always-ing'] },
  { id: 'future', title: 'Майбутнє', topics: ['going-to', 'present-continuous-plans', 'will'] },
  { id: 'perfect', title: 'Perfect', topics: ['present-perfect', 'just-already-yet', 'for-since', 'present-perfect-continuous', 'perfect-simple-or-continuous', 'perfect-or-past', 'past-perfect'] },
];

// У темах «X чи Y» і в Past Perfect («раніше за інше минуле») зміст саме в парі, тож показуємо дві події.
// В решті одну, і саме з часу цієї групи: в «домовленостях» це зустріч попереду, а не розмова зараз.
const isPair = id => id.includes('-or-') || id === 'past-perfect';
const shown = ({ id, timeline: { events } }, time) => (
  isPair(id) ? events.slice(0, 2) : [events.find(e => e?.at === time) ?? events[0]]);

// base – основна тема: у питань лінія часу та сама, тож без власної беремо її знаки.
function row(topic, base, time, href) {
  const has = t => t?.timeline?.events?.length > 0;
  const events = has(topic) ? shown(topic, time) : null;
  const line = events ?? (has(base) && shown(base, time));
  return h('li', { class: events?.length > 1 ? 'map-row is-two' : 'map-row' },
    h('a', { href: href(topic.id) }, mixed(topic.title)),
    h('div', { class: 'map-line' }, line && timeline({ events: line }, { labels: false })),
    h('div', { class: 'map-say' }, (events ?? topic.compare.slice(0, 1)).filter(e => e?.en && e.uk).map(({ en, uk }) => h('p', null,
      h('span', { lang: 'en' }, en.replace(/[{}]/g, '')), ' ', h('span', null, uk.replace(/[{}]/g, ''))))));
}

// Карта часів: одна спільна лінія для всіх тем. Знаки й приклади беруться з тем, окремо нічого не написано.
// next – показати й теми, які є лише в цій доріжці.
export function tenseMap(grammar, { href = id => `#/grammar/${id}`, next = false } = {}) {
  const topics = soundTopics(grammar);
  const visible = id => topics.has(id) && (next || !NEXT_ONLY.includes(id));
  return h('div', { class: 'map' },
    h('ul', { class: 'map-keys', 'aria-label': 'Що означають знаки' }, KEYS.map(([kind, text]) => h('li', null, sample(kind), text))),
    h('div', { class: 'map-head', 'aria-hidden': 'true' }, h('div', null, TIMES.map(({ id, name }) => h('span', { class: `is-${id}` }, name)))),
    TENSE_GROUPS.map(group => h('section', { class: `map-group is-${group.id}` },
      h('h2', null, mixed(group.title)),
      h('ul', null, group.topics.filter(visible).map(id =>
        row(topics.get(id), topics.get(id.replace(/-questions$/, '')), group.id, href))))));
}
