// Перевірка відповідей: чиста логіка, без DOM. Правила — розділ 5 дизайну.

import { isGuarded, PARTICIPLES } from './irregular.js';

const CYRILLIC = /\p{Script=Cyrillic}/u;
const MAX_VARIANTS = 64;
// Типи, де слово перевіряється саме, тож одруків не прощаємо.
// Скорочення без апострофа: одрук у будь-якому типі завдання.
const NO_APOSTROPHE = {
  dont: "don't", doesnt: "doesn't", didnt: "didn't", isnt: "isn't", arent: "aren't", wasnt: "wasn't",
  werent: "weren't", cant: "can't", wont: "won't", couldnt: "couldn't", wouldnt: "wouldn't",
  shouldnt: "shouldn't", havent: "haven't", hasnt: "hasn't", hadnt: "hadn't", im: "i'm", ive: "i've", weve: "we've", theyve: "they've", youve: "you've",
  youre: "you're", theyre: "they're", hes: "he's", shes: "she's",
};

const NO_TYPO_TYPES = new Set(['choose', 'fill', 'story']);

// Людина будує ціле речення: чого немає в списку, порівнює зі зразком сама.
const COMPARE_TYPES = new Set(['translate', 'change', 'hear']);

const SUFFIXES = new Set(["'s", "'m", "'re", "'ve", "'ll", "'d"]);

// Лапки навколо слова не важать; початковий 's лишається скороченням.
function stripQuotes(tok) {
  if (tok.length > 2 && tok.startsWith("'") && tok.endsWith("'")) return tok.slice(1, -1);
  if (tok.startsWith("'") && !SUFFIXES.has(tok) && tok.length > 1 && !SUFFIXES.has(tok.slice(0, 2))) {
    return tok.slice(1);
  }
  return tok;
}

// Регістр, вид апострофа, тире, лапки, зайві пробіли й розділові знаки не важать.
export function normalize(text) {
  let s = String(text ?? '')
    .toLowerCase()
    .replace(/[’‘ʼ`´]/g, "'")
    .replace(/(?<=\p{L})\.(?=\p{L})/gu, '') // U.S. = US, a.m. = am
    // Мінус перед цифрою (на початку чи після пробілу) лишається, решта тире – пропуск.
    .replace(/[.,!?;:()…"“”„«»‚\-–—−]/g, (ch, off, str) => (
      /[-–—−]/.test(ch) && /\d/.test(str[off + 1] ?? '') && (off === 0 || /\s/.test(str[off - 1])) ? '-' : ' '))
    .replace(/\s+/g, ' ')
    .trim();
  // Усю фразу в одинарних лапках знімаємо, окремі слова – нижче.
  const phrase = s.match(/^'(?!(?:s|m|re|ve|ll|d)(?:\s|$))(.+\s.+)'$/);
  if (phrase) s = phrase[1];
  return s.split(' ').filter(Boolean).map(stripQuotes).join(' ');
}

// Скорочення, які читаються однозначно (і у відповідях, і у введеному).
function plainForms(tok) {
  if (tok === "won't") return ['will not'];
  if (tok === "can't" || tok === 'cannot') return ['can not'];
  if (tok === "shan't") return ['shall not'];
  let m;
  if ((m = tok.match(/^(.*)n't$/))) return [`${m[1]} not`];
  if ((m = tok.match(/^(.*)'m$/))) return [`${m[1]} am`];
  if ((m = tok.match(/^(.*)'re$/))) return [`${m[1]} are`];
  if ((m = tok.match(/^(.*)'ve$/))) return [`${m[1]} have`];
  if ((m = tok.match(/^(.*)'ll$/))) return [`${m[1]} will`];
  return [tok];
}

const ADVERBS = new Set(['just', 'already', 'never', 'ever', 'always', 'only', 'not', 'also', 'recently', 'finally', 'once']);

// Слова на -ed/-en, які не є дієприкметниками (She's green eyes – помилка).
const NOT_PARTICIPLES = new Set(['green', 'seven', 'eleven', 'often', 'sudden', 'golden', 'wooden', 'open', 'even',
  'children', 'women', 'kitchen', 'chicken', 'garden', 'hundred', 'speed', 'indeed']);

// has/had читаємо лише перед дієприкметником (чи прислівником перед ним) або наприкінці.
function perfectNext(next, forD) {
  if (next === undefined) return true;
  return (next.length >= 5 && /(?:ed|en)$/.test(next) && !NOT_PARTICIPLES.has(next)) || PARTICIPLES.has(next) || ADVERBS.has(next)
    || next === 'been' || next === 'got' || (forD && next === 'better');
}

// 's і 'd бувають різними словами; літеральну форму лишаємо (присвійне, I'd better). let's не розкриваємо.
export function inputForms(tok, next) {
  let m;
  if (tok !== "let's" && (m = tok.match(/^(.*)'s$/))) {
    return perfectNext(next, false) ? [`${m[1]} is`, `${m[1]} has`, tok] : [`${m[1]} is`, tok];
  }
  if ((m = tok.match(/^(.*)'d$/))) {
    return perfectNext(next, true)
      ? [`${m[1]} would`, `${m[1]} had`, tok]
      : [`${m[1]} would`, tok];
  }
  return plainForms(tok);
}

const tidy = (s) => s.replace(/\s+/g, ' ').trim().replace(/\blet us\b/g, "let's");

// Відповідь із файлу: розкриваємо лише однозначне, присвійне 's не чіпаємо.
function canonAnswer(text) {
  const tokens = normalize(text).split(' ').filter(Boolean);
  return tidy(tokens.map((t) => plainForms(t)[0]).join(' '));
}

// Усі прочитання введеного тексту.
function variantsOf(text) {
  let out = [''];
  const tokens = normalize(text).split(' ').filter(Boolean);
  tokens.forEach((tok, i) => {
    const next = [];
    for (const prefix of out) {
      for (const form of inputForms(tok, tokens[i + 1])) next.push(`${prefix} ${form}`);
    }
    out = next.slice(0, MAX_VARIANTS);
  });
  return [...new Set(out.map(tidy))];
}

const SKIP_KEYS = new Set(['id', 'topic', 'type', 'voices']);

// Усі англійські слова файлу тижня, малими літерами.
export function lexiconOf(week) {
  const words = new Set();
  const walk = (node) => {
    if (typeof node === 'string') {
      const text = node.toLowerCase().replace(/[’‘ʼ`´]/g, "'");
      for (const w of text.match(/[a-z]+(?:'[a-z]+)*/g) ?? []) {
        words.add(w);
        for (const part of w.split("'")) if (part) words.add(part);
      }
    } else if (Array.isArray(node)) {
      node.forEach(walk);
    } else if (node && typeof node === 'object') {
      for (const [key, value] of Object.entries(node)) {
        if (!SKIP_KEYS.has(key)) walk(value);
      }
    }
  };
  walk(week);
  return words;
}

// Один одрук = одна правка: вставка, пропуск, заміна або перестановка сусідніх літер.
// Повертає найбільший індекс очікуваного слова, якого вона торкнулась, або -1.
export function singleEditReach(typed, right) {
  if (typed === right) return -1;
  let p = 0;
  const max = Math.min(typed.length, right.length);
  while (p < max && typed[p] === right[p]) p++;
  const t = typed.slice(p);
  const r = right.slice(p);
  if (t.length === r.length) {
    if (t.slice(1) === r.slice(1)) return p; // заміна
    if (t.length >= 2 && t[0] === r[1] && t[1] === r[0] && t.slice(2) === r.slice(2)) return p + 1; // перестановка
    return -1;
  }
  if (t.length + 1 === r.length && t === r.slice(1)) return p; // пропущена літера
  if (t.length === r.length + 1 && t.slice(1) === r) return p; // зайва літера
  return -1;
}

function findTypo(variants, answers, lexicon, wrongWords) {
  for (const variant of variants) {
    const typedWords = variant.split(' ');
    for (const answer of answers) {
      const rightWords = answer.split(' ');
      if (rightWords.length !== typedWords.length) continue;
      const diff = [];
      for (let i = 0; i < typedWords.length && diff.length < 2; i++) {
        if (typedWords[i] !== rightWords[i]) diff.push(i);
      }
      if (diff.length !== 1) continue;
      const typed = typedWords[diff[0]];
      const right = rightWords[diff[0]];
      if (right.length < 5 || lexicon.has(typed) || isGuarded(typed) || wrongWords.has(typed)) continue;
      const reach = singleEditReach(typed, right);
      // Правка в останніх двох літерах міняє форму слова (work / works), це помилка.
      if (reach >= 0 && reach <= right.length - 3) return { typed, right };
    }
  }
  return null;
}

// choose: людина тицяє варіант, а не друкує. Варіанти бувають і українськими (питання на розуміння),
// тож порівнюємо лише після normalize: без розкладки, одруків і розкриття скорочень.
function checkChoice(task, input) {
  const typed = normalize(input);
  if (!typed) return { verdict: 'empty' };
  if (typed === normalize(task.answers?.[0])) return { verdict: 'right', why: task.why };
  for (const [key, why] of Object.entries(task.wrong ?? {})) {
    if (normalize(key) === typed) return { verdict: 'wrong', why };
  }
  return { verdict: 'wrong', why: task.why };
}

export function check(task, input, lexicon = new Set()) {
  if (task.type === 'choose' && Array.isArray(task.options)) return checkChoice(task, input);
  const raw = String(input ?? '');
  if (!normalize(raw)) return { verdict: 'empty' };
  // У правильній відповіді кирилиці не буває: людина друкує в українській розкладці.
  if (CYRILLIC.test(raw)) return { verdict: 'layout' };

  const variants = variantsOf(raw);
  const answers = (task.answers ?? []).map(canonAnswer);
  if (variants.some((v) => answers.includes(v))) return { verdict: 'right', why: task.why };

  // Відома помилка сильніша за одрук і за порівняння; ключ розкривається як введене.
  const wrong = Object.entries(task.wrong ?? {}).map(([key, why]) => [variantsOf(key), why]);
  for (const [keyVariants, why] of wrong) {
    if (keyVariants.some((k) => variants.includes(k))) return { verdict: 'wrong', why };
  }

  const words = normalize(raw).split(' ');
  const bare = words.find((w) => NO_APOSTROPHE[w]);
  if (bare) {
    const fixed = variantsOf(words.map((w) => NO_APOSTROPHE[w] ?? w).join(' '));
    if (fixed.some((v) => answers.includes(v))) {
      return { verdict: 'typo', typo: { typed: bare, right: NO_APOSTROPHE[bare] }, why: task.why };
    }
  }

  if (!NO_TYPO_TYPES.has(task.type)) {
    const wrongWords = new Set(wrong.flatMap(([keyVariants]) => keyVariants.flatMap((k) => k.split(' '))));
    const typo = findTypo(variants, answers, lexicon, wrongWords);
    if (typo) return { verdict: 'typo', typo, why: task.why };
  }

  if (COMPARE_TYPES.has(task.type)) {
    return { verdict: 'compare', sample: task.answers[0], why: task.why };
  }
  return { verdict: 'wrong', why: task.why };
}
