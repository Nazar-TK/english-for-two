import { clock } from '../device/timer.js';
import { isState } from './store.js';

const START_RE = /^[ \t]*---[ \t]+BACKUP[ \t]+v(\d+)[ \t]+(\d+)[ \t]+([0-9a-fA-F]{8})[ \t]+---[ \t]*$/;
const END_RE = /^[ \t]*---[ \t]+END[ \t]+---[ \t]*$/;
const WRAP = 76;
const GROUPS = [
  ['miss', 'не вийшло'],
  ['hint', 'з підказкою'],
  ['clean', 'без підказки'],
];

// Відповіді діагностики лежать одним списком: спершу ситуації, тоді речення, у порядку week-00.json.
export const DIAGNOSTIC_PARTS = [{ name: 'Ситуації', size: 20 }, { name: 'Речення', size: 15 }];

function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function toBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

// Прибирає поле на будь-якій глибині, у тому числі в чернетках. Копія, не мутація.
function strip(value, keys) {
  if (Array.isArray(value)) return value.map(v => strip(v, keys));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (!keys.includes(k)) out[k] = strip(v, keys);
    }
    return out;
  }
  return value;
}

// Текст користувача цитуємо, щоб його рядки не скидалися на маркери блоку.
const quote = text => String(text).split(/\r?\n/).map(l => `> ${l}`).join('\n');

const pad2 = n => String(n).padStart(2, '0');
const list = v => (Array.isArray(v) ? v.join(', ') : v) || '—';
// Не виміряне – риска, а не нуль.
const measured = (value, text = String) => (value === null || value === undefined ? '—' : text(value));

// Числа заміру прибрано за вибором людини: полів немає зовсім. Не виміряне – це поле зі значенням null.
export const leftOut = check => !('seconds' in check);

// Скільки разів і як фразу згадували за весь час: «2/0/1», порядок пояснено в тексті.
const tally = history => ['clean', 'hint', 'miss'].map(r => history.filter(h => h.result === r).length).join('/');

// Результати речень на правило за номером. Парні заняття питають правила попередніх тижнів.
function ruleLines(state, week) {
  const rows = [1, 2, 3, 4].map(n => [n, state.lessons[`w${week}-l${n}`]?.ruleResults ?? []]).filter(([, r]) => r.length);
  return rows.map(([n, results]) => `- Заняття ${n}${n % 2 === 0 ? ', правило з попередніх тижнів' : ''}: ${
    results.map((ok, i) => `${i + 1} ${ok ? 'вийшло' : 'не вийшло'}`).join(', ')}`);
}

// Підсумки діагностики й номери завдань, які не далися без підказки. Самих завдань тут немає, лише номери.
function diagnosticLines(results) {
  let from = 0;
  return DIAGNOSTIC_PARTS.map(({ name, size }) => {
    const part = results.slice(from, from + size);
    from += size;
    const counts = [...GROUPS].reverse().map(([result, label]) => {
      const numbers = part.flatMap((r, i) => (r === result ? [i + 1] : []));
      return `${label} ${numbers.length}${result !== 'clean' && numbers.length ? ` [${numbers.join(', ')}]` : ''}`;
    });
    return `- ${name}, ${part.length} з ${size}${part.length ? `: ${counts.join(', ')}` : ''}`;
  });
}

function readable(state, week, opts) {
  const who = state.profile === 'a' ? 'А' : 'Б';
  const out = [
    'Привіт! Ось мої результати тижня з курсу розмовної англійської. Допоможи, будь ласка:',
    '1. Знайди помилки, які повторюються щонайменше двічі.',
    '2. Назви слова, яких мені бракувало.',
    '3. Назви фрази, які не приживаються.',
    'Потім запропонуй 3 вправи на наступний тиждень.',
    '',
    `# Тиждень ${week}, учасник ${who}`,
    '',
    '## Заняття',
  ];
  const prefix = `w${week}-l`;
  const lessons = Object.entries(state.lessons)
    .filter(([key, rec]) => key.startsWith(prefix) && (rec.status === 'done' || rec.status === 'skipped'))
    .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
  if (!lessons.length) out.push('Поки жодного заняття.');
  for (const [key, rec] of lessons) {
    const n = key.slice(prefix.length);
    out.push(`- Заняття ${n}: ${rec.status === 'done' ? 'пройдено' : 'пропущено'}, легкість: ${rec.ease ?? '—'}`);
    if (rec.summary) out.push(quote(rec.summary));
    if (opts.claudeErrors && rec.claudeErrors) out.push('  Помилки від Claude:', quote(rec.claudeErrors));
  }

  out.push('', '## Речення на правило');
  const rules = ruleLines(state, week);
  out.push(...(rules.length ? rules : ['—']));

  if (week === 1) {
    const answers = state.diagnostic?.results ?? [];
    out.push('', '## Діагностика');
    out.push(...(answers.length ? ['У квадратних дужках – номери завдань.', ...diagnosticLines(answers)] : ['—']));
  }

  out.push('', '## Фрази за останнім результатом тижня');
  const byResult = { miss: [], hint: [], clean: [] };
  for (const item of Object.values(state.items)) {
    const last = (item.history ?? []).filter(h => h.week === week).at(-1);
    if (last && byResult[last.result]) byResult[last.result].push(item);
  }
  if (Object.values(byResult).some(items => items.length)) {
    out.push('У дужках – скільки разів за весь час: без підказки / з підказкою / не вийшло.');
  }
  for (const [result, label] of GROUPS) {
    out.push(`### ${label}`);
    if (!byResult[result].length) out.push('—');
    for (const it of byResult[result]) out.push(`- ${it.uk} — ${it.en} (${tally(it.history)})`);
  }

  out.push('', '## Слова, яких бракувало');
  const missing = state.missing.filter(m => m.week === week);
  if (!missing.length) out.push('—');
  for (const m of missing) out.push(`+ ${m.uk}${m.en ? ` — ${m.en}` : ''}`);

  // Діагностика йде перед тижнем 1, тож її замір показуємо разом із ним.
  const checks = state.checks.filter(c => c.week === week || (week === 1 && c.week === 0));
  out.push('', '## Перевірки мовлення');
  if (!checks.length) out.push('—');
  for (const c of checks) {
    const numbers = leftOut(c) ? '' : `час ${measured(c.seconds, clock)}, слів ${measured(c.words)}, темп ${
      measured(c.wpm, n => `${n} сл/хв`)}, довгих пауз ${measured(c.pauses)}, `;
    out.push(`- ${c.week === 0 ? 'Діагностика, ' : ''}${c.day}: ${numbers}легкість ${measured(c.ease)}, фрази: ${list(c.phrasesUsed)}`);
    if (opts.transcripts && c.transcript) out.push(quote(c.transcript));
  }
  if (checks.some(leftOut)) out.push('Текст розповіді, час, слова, темп і паузи не додано за вибором учасника.');
  return out.join('\n');
}

// Виміряне в розповіді. Ділиться лише разом із її текстом.
const MEASURED = ['words', 'seconds', 'wpm', 'pauses'];

// Те, що можна віддати: без імені й без того, на що немає дозволу.
// Числа прибираємо тільки там, де живуть заміри: в інших місцях такі самі назви можуть значити інше.
function allowed(state, { claudeErrors, transcripts }) {
  const hidden = [];
  if (!claudeErrors) hidden.push('claudeErrors');
  if (!transcripts) hidden.push('transcript');
  const safe = strip({ ...state, name: '' }, hidden);
  if (transcripts) return safe;
  safe.checks = strip(safe.checks, MEASURED);
  if (safe.diagnostic?.draft) safe.diagnostic.draft = strip(safe.diagnostic.draft, MEASURED);
  return safe;
}

// Читабельна частина файлу, рівно така, як у exportResults. opts: { claudeErrors, transcripts }.
export const resultsText = (state, week, opts) => readable(allowed(state, opts), week, opts);

export function exportResults(state, week, opts) {
  const safe = allowed(state, opts);
  const b64 = toBase64(JSON.stringify(safe));
  const lines = b64.match(new RegExp(`.{1,${WRAP}}`, 'g')) ?? [];
  return [
    readable(safe, week, opts),
    '',
    `--- BACKUP v1 ${b64.length} ${fnv1a(b64)} ---`,
    ...lines,
    '--- END ---',
    '',
  ].join('\n');
}

const fail = reason => ({ ok: false, reason });

function restore(state) {
  const lessons = {};
  for (const [key, rec] of Object.entries(state.lessons)) {
    lessons[key] = rec && typeof rec === 'object' ? { ...rec, claudeErrors: rec.claudeErrors ?? '' } : rec;
  }
  const checks = state.checks.map(c => (c && typeof c === 'object' ? { ...c, transcript: 'transcript' in c ? c.transcript : '' } : c));
  return { ...state, name: '', lessons, checks };
}

export function importResults(text) {
  try {
    const lines = String(text ?? '').split(/\r?\n/);
    // Остання пара «маркер … кінець»: найближчий маркер перед останнім кінцем.
    let sawMarker = false;
    let block = null;
    let start = -1;
    for (let i = 0; i < lines.length; i++) {
      if (START_RE.test(lines[i])) {
        sawMarker = true;
        start = i;
      } else if (END_RE.test(lines[i]) && start >= 0) {
        block = { start, end: i };
        start = -1;
      }
    }
    if (!sawMarker) return fail('not-found');
    if (!block) return fail('damaged');

    const [, version, length, hash] = lines[block.start].match(START_RE);
    if (Number(version) > 1) return fail('newer-version');
    const b64 = lines.slice(block.start + 1, block.end).join('').replace(/\s+/g, '');
    if (b64.length !== Number(length) || fnv1a(b64) !== hash.toLowerCase()) return fail('damaged');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) return fail('damaged');

    const state = JSON.parse(fromBase64(b64));
    if (state && typeof state.version === 'number' && state.version > 1) return fail('newer-version');
    if (!isState(state)) return fail('damaged');
    return { ok: true, state: restore(state) };
  } catch {
    return fail('damaged');
  }
}

export const resultsFileName = (state, week) => `english-${state.profile}-week-${pad2(week)}.txt`;
