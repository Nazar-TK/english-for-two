// Пошук у довіднику: загальні сторінки, теми, неправильні дієслова, прийменники, слова тижнів.
import { searchKey } from '../text.js';
import { NEXT_ONLY, TOPIC_IDS, programOf } from './program.js';
import { soundTopics } from './topics.js';

const LIMIT = 20;
const FOR_WORDS = 5; // стільки місць лишаємо словам, якщо слова теж знайшлися
const FEW = 3; // коли точного стільки чи більше, схожого не додаємо
const TABLE_ROWS = 8; // більше рядків таблиць не показуємо: запит «the» є майже в кожному прикладі

const PAGES = [
  { title: 'Карта всіх часів', note: 'Усі часи курсу на одній лінії', id: 'tenses',
    terms: ['карта часів', 'часи', 'усі часи', 'всі часи', 'часи дієслова', 'лінія часу', 'tenses', 'all tenses', 'tense map'] },
  { title: 'Неправильні дієслова', note: 'Таблиця: три форми й переклад', id: 'irregular-verbs',
    terms: ['irregular verbs', 'третя форма', 'друга форма', 'три форми дієслова', 'форми дієслів', 'таблиця дієслів', 'v2', 'v3'] },
  { title: 'Прийменники', note: 'Таблиця: значення, приклад, переклад', id: 'prepositions',
    terms: ['prepositions', 'таблиця прийменників'] },
];

/* Слова */

// 'does not' → ще й 'doesnt': у таблицях повні форми, а шукають і скорочені.
const SHORT = /\b(do|does|did|is|are|was|were|has|have|had|could|should|would|must) not\b/g;
const shortForms = key => [...key.matchAll(SHORT)].map(m => `${m[1]}nt`)
  .concat(/\bwill not\b/.test(key) ? 'wont' : [], /\bcan ?not\b/.test(key) ? 'cant' : []);

// Літери, які плутають в одруках і на чужій розкладці, вважаємо однаковими.
const keyOf = text => searchKey(text.replace(/[{}]/g, '')).replace(/[іїй]/g, 'и').replace(/[єё]/g, 'е').replace(/ґ/g, 'г');
// Прийменники й сполучники запиту нічого не звужують: «в минулому» шукаємо як «минулому».
const STOP = new Set(['в', 'у', 'з', 'и', 'а', 'о', 'на', 'до', 'за', 'по', 'та', 'чи']);
const meaningful = asked => (asked.some(q => !STOP.has(q)) ? asked.filter(q => !STOP.has(q)) : asked);
const split = key => key.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const wordsOf = texts => {
  const key = keyOf(texts.join(' \n '));
  return [...new Set([...split(key), ...shortForms(key)])];
};

// Основа українського слова від чотирьох літер без закінчення: минуле, минулий, минулого, минулому → минул;
// теперішнього, теперішній → теперишн; питання, питань → питан; час, часу, часи → час. Закінчення записано вже після keyOf.
const ENDING = /(?:ями|ами|ими|ього|ого|ьому|ому|ьои|ои|ии|ия|ив|их|им|ах|ях|ам|ям|ом|ем|ою|ею|ью|[аеиоуюяь])$/;
const isLong = word => word.length >= 4 && /^[а-я]+$/.test(word);
const stem = word => {
  const cut = word.replace(ENDING, '');
  return (cut.length >= 3 ? cut : word).replace(/(.)\1$/, '$1');
};
const stemOf = word => (isLong(word) ? stem(word) : word);
function sameStem(asked, word) {
  if (!isLong(asked) || !word.startsWith(asked.slice(0, 3))) return false;
  if (word.length === 3) return stem(asked) === word; // час
  if (!isLong(word)) return false;
  const [a, w] = [stem(asked), stem(word)];
  // дієслів → диесл, дієслова → диеслов
  return a === w || (a.length >= 5 && w.startsWith(a));
}

// Чи різняться слова однією помилкою: зайва, пропущена, інша літера або дві сусідні навпаки.
function oneSlip(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  if (a.length !== b.length) return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
const isSlip = (asked, word) => asked.length >= 6
  && (oneSlip(asked, word) || (isLong(asked) && isLong(word) && stem(asked).length >= 6 && oneSlip(stem(asked), stem(word))));

// Наскільки добре слово запиту збіглося з котримось словом тексту.
const EXACT = 4;
const START = 3;
const STEM = 2;
const SLIP = 1;
function closeness(asked, words, loose) {
  if (words.includes(asked)) return EXACT;
  if (words.some(w => w.startsWith(asked))) return START;
  if (words.some(w => sameStem(asked, w))) return STEM;
  return loose && words.some(w => isSlip(asked, w)) ? SLIP : 0;
}
const matches = (asked, texts, loose) => {
  const words = wordsOf(texts);
  return asked.every(q => closeness(q, words, loose));
};

/* Теми */

const textOf = t => [
  t.uk, t.short, ...t.table.head, ...t.table.rows.flat(), ...t.hints,
  ...t.compare.flatMap(c => [c.en, c.uk]), t.mistake.wrong, t.mistake.right, t.mistake.why,
  ...(t.timeline?.events ?? []).flatMap(e => [e?.en ?? '', e?.uk ?? '']),
];

// Слова тем готуємо раз на файл, а не на кожну літеру запиту.
const prepared = new WeakMap();
function topicsOf(grammar) {
  if (!prepared.has(grammar)) {
    prepared.set(grammar, [...soundTopics(grammar).values()].map(topic => {
      const names = [topic.title, ...topic.search];
      return { topic, place: [...TOPIC_IDS, ...NEXT_ONLY].indexOf(topic.id), phrases: names.map(n => split(keyOf(n))), names: wordsOf(names), text: wordsOf(textOf(topic)) };
    }));
  }
  return prepared.get(grammar);
}

// Запит – це назва чи пошукова фраза теми, лише в іншому відмінку чи з одруком: «минулого часу», «past simpel».
const isPhrase = (asked, phrase, loose) => asked.length === phrase.length && asked.every((q, i) => (
  q === phrase[i] || stemOf(q) === stemOf(phrase[i]) || (loose && isSlip(q, phrase[i]))));

const sum = list => list.reduce((a, b) => a + b, 0);

// Порядок тем: без одруків; назву чи пошукове слово введено точно; більше слів запиту в назві й пошукових словах;
// точніший збіг; раніше в програмі.
function rankTopics(asked, grammar, loose) {
  return topicsOf(grammar).map(({ topic, place, phrases, names, text }) => {
    const inNames = asked.map(q => closeness(q, names, loose));
    const best = asked.map((q, i) => Math.max(inNames[i], closeness(q, text, loose)));
    const named = inNames.filter(Boolean).length;
    return {
      topic, named, best,
      full: best.every(Boolean),
      order: [best.filter(x => x === SLIP).length, phrases.some(p => isPhrase(asked, p, loose)) ? 0 : 1, -named, -sum(inNames), place],
    };
  }).sort((a, b) => a.order.reduce((found, x, i) => found || x - b.order[i], 0));
}

// Тема, якої в доріжці людини немає, – з основ: номер тижня там чужий.
const showTopic = ({ topicWeek }) => ({ topic }) => {
  const week = topicWeek(topic.id);
  return { kind: 'topic', title: topic.title, note: `${week ? `Тиждень ${week}` : 'Основи'}. ${topic.uk}`, href: `#/grammar/${topic.id}` };
};

/* Решта */

// Одна-дві літери – ще не назва сторінки.
const pagesFor = (asked, loose) => (asked.join('').length < 3 ? [] : PAGES)
  .filter(p => [p.title, ...p.terms].some(term => matches(asked, [term], loose)))
  .map(({ title, note, id }) => ({ kind: 'page', title, note, href: `#/grammar/${id}` }));

const verbsFor = (asked, { irregular }, loose) => (irregular ?? [])
  .filter(v => matches(asked, [v.base, v.past, v.third, v.uk], loose))
  .map(v => ({ kind: 'verb', title: `${v.base} – ${v.uk}`, note: `${v.base}, ${v.past}, ${v.third}`, href: '#/grammar/irregular-verbs' }));

// Спершу за вжитком («depend on»); якщо так немає, за прикладом: там є інші форми («depends on»).
function prepositionsFor(asked, { prepositions }, loose) {
  const rows = (prepositions ?? []).flatMap(group => group.rows);
  const byUse = rows.filter(r => matches(asked, [r.use], loose));
  return (byUse.length ? byUse : rows.filter(r => matches(asked, [r.en, r.uk], loose)))
    .map(r => ({ kind: 'preposition', title: r.use, note: `${r.en} ${r.uk}`, href: '#/grammar/prepositions' }));
}

const wordsIn = ({ week, basic = [], lessons = [] }) => [
  ...basic.map(w => ({ ...w, week, href: `#/basic/${week}` })),
  ...lessons.flatMap(l => l.words ?? []).map(w => ({ ...w, week, href: `#/week/${week}` })),
];

// Сторінки іншої доріжки не показуємо; основи відкриті всім.
const isOwn = program => t => TOPIC_IDS.includes(t.topic.id) || program.topicIds.includes(t.topic.id);

function collect(asked, grammar, weeks, program, loose) {
  const topics = rankTopics(asked, grammar, loose).filter(t => t.full).filter(isOwn(program));
  const tables = [...verbsFor(asked, grammar, loose), ...prepositionsFor(asked, grammar, loose)].slice(0, TABLE_ROWS);
  const words = weeks.flatMap(wordsIn)
    .filter(w => matches(asked, [w.en, w.uk], loose))
    .map(w => ({ kind: 'word', title: w.en, note: `${w.uk}, слово з тижня ${w.week}`, href: w.href }));
  const all = [
    ...pagesFor(asked, loose),
    ...topics.filter(t => t.named === asked.length).map(showTopic(program)),
    ...tables,
    ...topics.filter(t => t.named < asked.length).map(showTopic(program)),
  ];
  return [...all.slice(0, LIMIT - Math.min(words.length, FOR_WORDS)), ...words];
}

// Усіх слів запиту разом немає ніде («коли вживати present perfect»): теми, де в назві є хоча б половина.
// Короткі слова не рахуємо: вони є всюди.
function nearest(asked, grammar, program) {
  const words = asked.filter(q => q.length >= 3);
  return rankTopics(words, grammar, true).filter(isOwn(program)).filter(t => t.named > 0 && t.named * 2 >= words.length).map(showTopic(program));
}

// → [{ kind: 'page' | 'topic' | 'verb' | 'preposition' | 'word', title, note, href, near? }], не більше 20.
// Порядок: загальні сторінки, теми за назвою й пошуковими словами, дієслова, прийменники, згадки в тексті тем, слова.
// Далі, якщо знайдено мало, з near: true – те, що збіглося з однією помилкою; якщо й цього немає – що збіглося не все.
// weeks – завантажені файли тижнів, program – програма доріжки: з неї номери тижнів.
export function findAll(query, grammar, weeks, program = programOf()) {
  const asked = meaningful(split(keyOf(query)));
  if (asked.length === 0) return [];
  const exact = collect(asked, grammar, weeks, program, false);
  if (exact.length >= FEW) return exact.slice(0, LIMIT);
  const seen = new Set(exact.map(r => `${r.href} ${r.title}`));
  const slips = collect(asked, grammar, weeks, program, true).filter(r => !seen.has(`${r.href} ${r.title}`));
  const near = exact.length + slips.length > 0 ? slips : nearest(asked, grammar, program);
  return [...exact, ...near.map(r => ({ ...r, near: true }))].slice(0, LIMIT);
}
