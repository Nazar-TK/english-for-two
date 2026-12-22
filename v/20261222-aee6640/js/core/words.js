// Повторення слів: чиста логіка, стан не мутується. Розділи 3 і 5 дизайну.
import { addDays } from './days.js';
import { check, normalize, singleEditReach } from './answers.js';
import { IRREGULAR, isGuarded } from './irregular.js';
import { WEEKS } from './program.js';

export const LESSON_LIMIT = 15;
export const FREE_LIMIT = 25;
export const BASIC_PER_WEEK = 6;
export const BASIC_CONSOLIDATION = 15; // тижні закріплення
export const MANY_DUE = 40;
export const PHRASE_MAX = 160;

// Інтервали (дні) після «сам»; останній повторюється.
const CLEAN_GAPS = [7, 14, 30];
const HINT_GAP = 3;
const MISS_GAP = 1;

// Останній активний день не йде назад (збережений може бути null).
const later = (a, b) => (a && a > b ? a : b);

const same = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function newWord(word, kind, today) {
  return { ...word, kind: word.kind ?? kind, stage: 0, dueDay: addDays(today, 1), history: [] };
}

export function addWord(state, word, today) {
  if (state.words[word.id] || state.known.includes(word.id)) return state;
  return { ...state, lastActiveDay: later(state.lastActiveDay, today), words: { ...state.words, [word.id]: newWord(word, 'topic', today) } };
}

export function gradeWord(state, id, result, today) {
  const word = state.words[id];
  if (!word || !['clean', 'hint', 'miss'].includes(result) || word.dueDay > today) return state;
  let stage = 0;
  let gap = MISS_GAP;
  if (result === 'clean') {
    gap = CLEAN_GAPS[Math.min(word.stage, CLEAN_GAPS.length - 1)];
    stage = word.stage + 1;
  } else if (result === 'hint') {
    gap = HINT_GAP;
  }
  const next = { ...word, stage, dueDay: addDays(today, gap), history: [...word.history, { day: today, result }] };
  return { ...state, lastActiveDay: later(state.lastActiveDay, today), words: { ...state.words, [id]: next } };
}

function forgetRate({ history }) {
  if (history.length === 0) return 0;
  const score = history.reduce((s, h) => s + (h.result === 'miss' ? 1 : h.result === 'hint' ? 0.5 : 0), 0);
  return score / history.length;
}

const dueList = (state, today) => Object.values(state.words).filter(w => w.dueDay <= today && !state.known.includes(w.id));

// Спершу нові (інакше важкі старі забрали б усі місця), далі ті, що забуваються частіше.
export function dueWords(state, today, limit) {
  return dueList(state, today)
    .map(w => ({ w, fresh: w.history.length === 0, rate: forgetRate(w) }))
    .sort((a, b) => b.fresh - a.fresh || b.rate - a.rate || same(a.w.dueDay, b.w.dueDay) || same(a.w.id, b.w.id))
    .slice(0, limit)
    .map(x => x.w);
}

// Розминка того ж дня: слова, додані сьогодні не в цьому уроці (lessonPrefix – початок id його слів).
// Розклад не змінюється: завтра вони прийдуть на повторення, як і мали.
export function warmupWords(state, today, lessonPrefix, limit) {
  const tomorrow = addDays(today, 1);
  return Object.values(state.words)
    .filter(w => w.history.length === 0 && w.dueDay === tomorrow && w.kind !== 'own' && !w.id.startsWith(lessonPrefix) && !state.known.includes(w.id))
    .sort((a, b) => same(a.id, b.id))
    .slice(0, limit);
}

export function dueCount(state, today) {
  return dueList(state, today).length;
}

// Контракт: екран кличе markKnown лише після правильно вписаного слова; при помилці кличе addWord.
export function markKnown(state, id) {
  const { [id]: _gone, ...words } = state.words;
  return { ...state, words, known: state.known.includes(id) ? state.known : [...state.known, id] };
}

const isTaken = (state, id) => state.known.includes(id) || Boolean(state.words[id]) || state.basicQueue.some(b => b.id === id);

export function queueBasic(state, word) {
  if (isTaken(state, word.id)) return state;
  return { ...state, basicQueue: [...state.basicQueue, word] };
}

export function takeBasic(state, week, today) {
  const limit = WEEKS.find(x => x.n === week)?.kind === 'repeat' ? BASIC_CONSOLIDATION : BASIC_PER_WEEK;
  const room = limit - (state.basicTaken[week] ?? 0);
  if (room <= 0) return state;
  const fresh = state.basicQueue.filter(b => !state.known.includes(b.id) && !state.words[b.id]);
  const picked = [...fresh.filter(b => b.week === week), ...fresh.filter(b => b.week !== week)].slice(0, room);
  if (picked.length === 0) return state;
  const ids = new Set(picked.map(b => b.id));
  const words = { ...state.words };
  for (const b of picked) words[b.id] = newWord(b, 'basic', today);
  return {
    ...state,
    lastActiveDay: later(state.lastActiveDay, today),
    words,
    basicQueue: state.basicQueue.filter(b => !ids.has(b.id)),
    basicTaken: { ...state.basicTaken, [week]: (state.basicTaken[week] ?? 0) + picked.length },
  };
}

function hash(text) {
  let h = 5381;
  for (const ch of text) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
  return h.toString(36);
}

export function addMissing(state, uk, week, today) {
  const text = String(uk ?? '').trim();
  if (!text || state.missing.some(m => m.week === week && m.uk === text)) return state;
  if (Object.values(state.words).some(x => x.id.startsWith('own-') && x.week === week && x.uk === text)) return state;
  let id = `own-${week}-${hash(text)}`;
  while (state.words[id] || state.missing.some(m => m.id === id)) id += 'x';
  return { ...state, lastActiveDay: later(state.lastActiveDay, today), missing: [...state.missing, { id, uk: text, week }] };
}

// Своя фраза поза уроком 4, наприклад виправлена після розповіді для Claude. id з phrase-, бо own- рахує крок «Слова, яких бракувало».
export function addPhrase(state, { uk, en }, week, today) {
  const clean = text => String(text ?? '').trim();
  const word = { uk: clean(uk), en: clean(en), week };
  if (!word.uk || !word.en || word.uk.length > PHRASE_MAX || word.en.length > PHRASE_MAX) return state;
  if (Object.values(state.words).some(w => w.uk === word.uk && w.en === word.en)) return state;
  let id = `phrase-${hash(`${word.uk}\n${word.en}`)}`;
  while (state.words[id]) id += 'x';
  return addWord(state, { id, ...word, kind: 'own' }, today);
}

export const isPhrase = word => word.id.startsWith('phrase-');

export function removePhrase(state, id) {
  if (!state.words[id] || !isPhrase(state.words[id])) return state;
  const { [id]: _gone, ...words } = state.words;
  return { ...state, words };
}

export function pickMissing(state, id, en, today) {
  const item = state.missing.find(m => m.id === id);
  const text = String(en ?? '').trim();
  if (!item || !text) return state;
  const word = newWord({ id, en: text, uk: item.uk, week: item.week, kind: 'own' }, 'own', today);
  return { ...state, lastActiveDay: later(state.lastActiveDay, today), missing: state.missing.filter(m => m.id !== id), words: { ...state.words, [id]: word } };
}

// Виправити переклад: слово, якого ще не повторювали, вертається в записи. З історією лишається, як є.
export function unpickMissing(state, id) {
  const word = state.words[id];
  if (word?.kind !== 'own' || word.history.length) return state;
  const { [id]: _gone, ...words } = state.words;
  return { ...state, words, missing: [...state.missing, { id, uk: word.uk, week: word.week }] };
}

export function removeMissing(state, id) {
  return { ...state, missing: state.missing.filter(m => m.id !== id) };
}

// Виправлення у файлі тижня доходять до слів, які вже в повторенні чи в черзі: текст новий, розклад та історія ті самі.
const WORD_TEXT = ['en', 'uk', 'gap', 'gapUk', 'accept'];
const textOf = word => Object.fromEntries(WORD_TEXT.filter(k => word[k] !== undefined).map(k => [k, word[k]]));
export function refreshWords(state, file) {
  const fresh = new Map([...(file.basic ?? []), ...(file.lessons ?? []).flatMap(l => l.words ?? [])].map(w => [w.id, textOf(w)]));
  let changed = false;
  const update = word => {
    const text = fresh.get(word.id);
    if (!text || JSON.stringify(text) === JSON.stringify(textOf(word))) return word;
    changed = true;
    return { ...Object.fromEntries(Object.entries(word).filter(([k]) => !WORD_TEXT.includes(k))), ...text };
  };
  const words = Object.fromEntries(Object.entries(state.words).map(([id, word]) => [id, update(word)]));
  const basicQueue = state.basicQueue.map(update);
  return changed ? { ...state, words, basicQueue } : state;
}

export function stubborn(state) {
  const misses = w => w.history.filter(h => h.result === 'miss').length;
  return Object.values(state.words)
    .filter(w => misses(w) >= 2)
    .sort((a, b) => misses(b) - misses(a) || same(a.id, b.id));
}

export function gapOf(text) {
  const m = /^([\s\S]*?)\[([^\]]*)\]([\s\S]*)$/.exec(String(text ?? ''));
  return m ? { before: m[1], answer: m[2], after: m[3] } : { before: String(text ?? ''), answer: '', after: '' };
}

const ARTICLES = ['a', 'an', 'the'];
// «to» перед дієсловом і артикль на початку не важать ні в еталоні, ні у введеному.
function bare(text) {
  const words = normalize(text).split(' ').filter(Boolean);
  if (words[0] === 'to' && words.length > 1) words.shift();
  if (ARTICLES.includes(words[0]) && words.length > 1) words.shift();
  return words.join(' ');
}

// Форми be, have, do і go, яких немає серед неправильних дієслів або які закороткі для загального правила.
const SHORT = [['be', 'am', 'is', 'are', 'being'], ['have', 'has', 'having'], ['do', 'does', 'doing'], ['go', 'goes', 'going']];

// З яких слів могла вийти ця форма: keys → key, studies → study, stopped → stop, hoping → hope, ran → run.
function basesOf(form) {
  const bases = new Set([form]);
  const add = base => { if (base.length >= 3) bases.add(base); };
  for (const row of [...IRREGULAR, ...SHORT]) if (row.includes(form)) bases.add(row[0]);
  // Закінчення – лише так, як їх справді пишуть: nams, studys і stoped – одруки, а не форми.
  if (/s$/.test(form) && !/(?:[sxz]|ch|sh|[^aeiou]y)s$/.test(form)) add(form.slice(0, -1));
  if (/(?:[sxzo]|ch|sh)es$/.test(form)) add(form.slice(0, -2));
  if (/ie[sd]$/.test(form)) add(`${form.slice(0, -3)}y`);
  const [, stem, end] = /^(.+)(ed|ing)$/.exec(form) ?? [];
  if (stem) {
    const short = /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(stem);
    const silent = /[^eoy]e$/.test(stem) || (end === 'ed' && /[^aeiou]y$/.test(stem));
    if (!short && !silent) add(stem);
    add(`${stem}e`);
    if (/([^aeiou])\1$/.test(stem)) add(stem.slice(0, -1));
  }
  return bases;
}

const sameWord = (a, b) => a === b || [...basesOf(a)].some(base => basesOf(b).has(base));

// bored і boring: коли вчили саме цей прикметник, інше закінчення міняє значення.
const stem = w => w.replace(/(ed|ing)$/, '').replace(/i$/, 'y'); // need – не need + ed
const swapped = (a, b) => stem(a) === stem(b) && ((/ed$/.test(a) && /ing$/.test(b)) || (/ing$/.test(a) && /ed$/.test(b)));

// taught – слова виразу, як він стоїть у списку.
function isForm(typed, right, taught) {
  const a = typed.split(' ');
  const b = right.split(' ');
  return a.length === b.length && a.every((w, i) => sameWord(w, b[i]) && !(taught.includes(b[i]) && swapped(w, b[i])));
}

// Одна правка в одному слові від п'яти літер. Справжнє інше слово (quite замість quiet) – не одрук.
function isMisspelt(typed, right) {
  const a = typed.split(' ');
  const b = right.split(' ');
  if (a.length !== b.length) return false;
  const diff = a.flatMap((w, i) => (w === b[i] ? [] : [i]));
  if (diff.length !== 1) return false;
  const [i] = diff;
  return b[i].length >= 5 && !isGuarded(a[i]) && singleEditReach(a[i], b[i]) >= 0;
}

const noArticles = text => text.split(' ').filter(w => !ARTICLES.includes(w)).join(' ');

// Що людина вписала в пропуск. → { verdict, part, right }
// verdict: 'clean' | 'form' (інша форма того самого) | 'spelling' (одрук) | 'other' | 'empty' | 'layout';
// part – вписано ввесь вираз зі списку, а в пропуску лише його частина; right – що тут потрібно.
export function readWord(word, input) {
  const answer = word.kind === 'own' || !word.gap ? word.en : gapOf(word.gap).answer || word.en;
  const answers = [answer, ...(word.accept ?? [])];
  const typed = bare(input);
  const whole = bare(word.en);
  const is = (verdict, right = answer) => ({ verdict, part: false, right });
  // Тип fill: одруків не прощаємо.
  const { verdict } = check({ type: 'fill', answers: answers.map(bare) }, typed);
  if (verdict === 'empty' || verdict === 'layout') return is(verdict);
  if (verdict === 'right') return is('clean');
  if (typed === whole) return ` ${whole} `.includes(` ${bare(answer)} `) ? { ...is('clean'), part: true } : is('form');
  const taught = whole.split(' ');
  // Варіант називаємо, лише коли він ближчий за головну відповідь: її вже видно в реченні над карткою.
  const nearest = isNear => {
    const found = answers.find(a => isNear(typed, bare(a)));
    return found && isNear(noArticles(typed), noArticles(bare(answer))) ? answer : found;
  };
  const form = nearest((a, b) => isForm(a, b, taught));
  if (form) return is('form', form);
  const close = nearest(isMisspelt);
  if (close) return is('spelling', close);
  return is(isMisspelt(typed, whole) ? 'spelling' : 'other');
}

export const checkWord = (word, input) => readWord(word, input).verdict;

// Текст шматками: [{ text, on }]; on – дослівно один із виразів (регістр, пробіли й вид апострофа не важать).
export function markPhrases(text, phrases) {
  const found = phrases.map(p => normalize(p)).filter(Boolean).sort((a, b) => b.length - a.length)
    .map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]").replace(/ /g, '[\\s-]+'));
  if (!found.length) return [{ text, on: false }];
  const re = new RegExp(`(?<![\\p{L}\\p{N}'’])(${found.join('|')})(?![\\p{L}\\p{N}]|['’]\\p{L})`, 'giu');
  return text.split(re).map((part, i) => ({ text: part, on: i % 2 === 1 })).filter(s => s.text);
}

// Сторінка «Мої слова»: усі слова за тижнями, від новішого. files – Map(тиждень → файл тижня) для «Уже знаю»:
// від таких слів у стані лишився тільки id, тож текст береться з файлу; без файлу слово пропускаємо.
export function wordList(state, files) {
  const weeks = new Map();
  const at = n => {
    if (!weeks.has(n)) weeks.set(n, { week: n, lessons: [], basic: [], own: [], known: [] });
    return weeks.get(n);
  };
  for (const w of Object.values(state.words)) {
    const group = at(w.week);
    if (w.kind === 'own' || isPhrase(w)) group.own.push(w);
    else if (w.kind === 'basic') group.basic.push(w);
    else group.lessons.push(w);
  }
  const fromFiles = new Map();
  for (const [n, file] of files) {
    for (const w of [...(file?.basic ?? []), ...(file?.lessons ?? []).flatMap(l => l?.words ?? [])]) fromFiles.set(w.id, { ...w, week: n });
  }
  for (const id of state.known) {
    const w = fromFiles.get(id);
    if (w) at(w.week).known.push({ id, en: w.en, uk: w.uk });
  }
  const byId = (a, b) => same(a.id, b.id);
  return [...weeks.values()]
    .map(g => ({ ...g, lessons: g.lessons.sort(byId), basic: g.basic.sort(byId), own: g.own.sort(byId), known: g.known.sort(byId) }))
    .sort((a, b) => b.week - a.week);
}
