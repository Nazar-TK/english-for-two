// Правило уроку як список частин, однаковий для обох форматів: списком кроків (тиждень 1) і об'єктом (тижні з 2-го).
import { h, mixed } from '../dom.js';
import { marked } from './marked.js';
import { sayButton } from './say.js';
import { timeline } from './timeline.js';

const en = text => h('span', { lang: 'en' }, marked(text));
const line = tl => tl && h('div', { class: 'rule-line' }, timeline(tl));

const table = (heads, rows, firstLang = null) => h('table', { class: 'when' },
  h('thead', null, h('tr', null, heads.map(x => h('th', { scope: 'col' }, x)))),
  h('tbody', null, rows.map(([first, take, ...example]) => h('tr', null,
    h('th', { scope: 'row', lang: firstLang }, marked(first)),
    h('td', { class: 'take' }, marked(take)),
    h('td', { class: 'ex' }, example)))));

// compact – для вузької колонки поруч із вправами: без перекладу й звуку.
export const whenTable = (rule, { player = null, compact = false } = {}) => table(['Що хочеш сказати', 'Бери', 'Приклад'],
  rule.when.map(r => [r.say, r.take,
    h('p', null, en(r.en), !compact && player && sayButton(player, r.en, 'f')),
    !compact && h('p', { class: 'ex-uk' }, marked(r.uk))]));

const askList = ask => h('ol', { class: 'ask' }, ask.map(a => h('li', null,
  h('p', { class: 'ask-q' }, marked(a.q)),
  h('p', null, h('b', null, 'Так. '), marked(a.yes)),
  a.no && h('p', null, h('b', null, 'Ні. '), marked(a.no)))));

const marksView = ({ sure, tricky }) => [
  h('p', null, 'Спершу зміст, а маркер – як перевірка: у розмові його часто немає.'),
  sure.length > 0 && [h('h3', null, 'Надійні: є таке слово – майже напевно так'), sureTable(sure)],
  tricky.length > 0 && [h('h3', null, 'Оманливі: самі не вирішують, дивись на зміст'), trickyList(tricky)],
];
export const sureTable = rows => table(['Бачиш', 'Бери', 'Приклад'], rows.map(r => [r.mark, r.take, h('p', null, en(r.en)), h('p', { class: 'ex-uk' }, marked(r.uk))]), 'en');
const trickyList = rows => h('ul', { class: 'tricky' }, rows.map(r => h('li', null,
  h('strong', { lang: 'en' }, marked(r.mark)),
  h('ul', null, r.rows.map(([text, uk]) => h('li', null, en(text), ' ', h('span', { class: 'ex-uk' }, marked(uk))))))));

const formView = ({ head, rows, note }) => [
  h('div', { class: 'scroll' }, h('table', { class: 'form' },
    h('thead', null, h('tr', null, head.map(x => h('th', { scope: 'col' }, marked(x))))),
    h('tbody', null, rows.map(([first, ...rest]) => h('tr', null, h('th', { scope: 'row' }, marked(first)), rest.map(x => h('td', null, marked(x)))))))),
  note && h('p', null, marked(note)),
];

const trapView = ({ wrong, right, why }) => h('div', { class: 'rule-mistake' },
  h('dl', null,
    h('div', { class: 'is-wrong' }, h('dt', null, 'Не так'), h('dd', { lang: 'en' }, h('s', null, marked(wrong)))),
    h('div', { class: 'is-right' }, h('dt', null, 'Правильно'), h('dd', { lang: 'en' }, marked(right)))),
  h('p', null, marked(why)));

const stepBody = (step, player) => [
  step.text.map(t => h('p', null, marked(t))),
  h('ul', { class: 'examples' }, step.examples.map(ex => h('li', null,
    h('p', { lang: 'en' }, h('span', null, marked(ex.en)), player ? sayButton(player, ex.en, 'f') : null),
    h('p', null, mixed(ex.uk))))),
  line(step.timeline),
];

// → [{ title, body, question }]; question – коротке питання після частини або null.
export function rulePartsOf(rule, { player }) {
  if (Array.isArray(rule)) return rule.map(step => ({ title: step.title, body: stepBody(step, player), question: step.question }));
  const part = (title, body, question = null) => ({ title, body: [body], question });
  const q = rule.questions;
  return [
    part('Суть', h('p', { class: 'gist' }, marked(rule.short))),
    part('Коли що брати', [whenTable(rule, { player }), line(rule.timeline)], q.when),
    part('Запитай себе', askList(rule.ask)),
    rule.marks && part('Слова-маркери', marksView(rule.marks), q.marks),
    part('Як будується', formView(rule.form), q.form),
    part('Де пастка', trapView(rule.trap)),
  ].filter(Boolean);
}
