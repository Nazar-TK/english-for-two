import { cleanName, isState, tidy } from './store.js';

// Рядки допускають пробіли й лапки "> " від поштовика перед маркером.
const START_RE = /^[\s>]*---[ \t]+BACKUP[ \t]+v(\d+)[ \t]+(\d+)[ \t]+([0-9a-fA-F]{8})[ \t]+---[ \t]*$/;
const END_RE = /^[\s>]*---[ \t]+END[ \t]+---[ \t]*$/;
const VERSION = 2;
const WRAP = 76;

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

// Для підпису копії й порівняння її з поточним прогресом.
// days – у скільки різних днів щось робили (уроки, відповіді, повторення слів); words – слів у повторенні.
export function progressSummary(state) {
  const recs = Object.values(state?.lessons ?? {});
  const lessons = recs.filter(l => l?.status === 'done').length;
  const words = Object.values(state?.words ?? {});
  const days = new Set([
    ...recs.flatMap(l => [l?.startedDay, l?.doneDay]),
    ...Object.values(state?.answers ?? {}).map(a => a?.day),
    ...words.flatMap(w => (Array.isArray(w?.history) ? w.history.map(x => x?.day) : [])),
  ].filter(d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)));
  const answers = Object.keys(state?.answers ?? {}).length;
  const rules = Object.values(state?.rules ?? {}).filter(r => r?.day).length;
  return { day: state?.lastActiveDay ?? null, days: days.size, lessons, words: words.length, answers, rules };
}

// Увесь стан, разом з іменами. Імен немає лише в читабельній частині зверху.
export function exportBackup(state) {
  const b64 = toBase64(JSON.stringify(state));
  const { day, lessons } = progressSummary(state);
  const body = b64.match(new RegExp(`.{1,${WRAP}}`, 'g')) ?? [];
  return [
    'Це копія твого прогресу в курсі англійської, лише для тебе. Нікому її не показуй.',
    'Щоб відновити: відкрий сайт, Налаштування → Відновити з копії, встав увесь цей текст.',
    `Останнє заняття: ${day ?? 'ще не було'}. Пройдено уроків: ${lessons}.`,
    '',
    `--- BACKUP v${VERSION} ${b64.length} ${fnv1a(b64)} ---`,
    ...body,
    '--- END ---',
    '',
  ].join('\n');
}

const fail = reason => ({ ok: false, reason });
const versionFail = version => (version < VERSION ? fail('old-version') : version > VERSION ? fail('newer-version') : null);

export function importBackup(text) {
  try {
    const lines = String(text ?? '').split(/\r?\n/);
    // Остання пара «маркер … кінець»: найближчий маркер перед останнім кінцем.
    let marker = -1;
    let block = null;
    for (let i = 0; i < lines.length; i++) {
      if (START_RE.test(lines[i])) marker = i;
      else if (marker >= 0 && END_RE.test(lines[i])) {
        block = { start: marker, end: i };
        marker = -1;
      }
    }
    // Маркер після останнього повного блока: наступна копія обірвана, попередню мовчки не беремо.
    const startAt = marker >= 0 ? marker : block?.start;
    if (startAt === undefined) return fail('not-found');
    const [, version, length, hash] = lines[startAt].match(START_RE);
    const wrong = versionFail(Number(version));
    if (wrong) return wrong;
    if (marker >= 0) return fail('damaged');

    const b64 = lines.slice(block.start + 1, block.end).map(l => l.replace(/^[\s>]+/, '')).join('').replace(/\s+/g, '');
    if (b64.length !== Number(length) || fnv1a(b64) !== hash.toLowerCase()) return fail('damaged');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) return fail('damaged');

    const state = JSON.parse(fromBase64(b64));
    if (!isState(state)) return fail('damaged');
    return { ok: true, state: { ...tidy(state), name: cleanName(state.name, 'Ти'), partner: cleanName(state.partner, 'Партнер') } };
  } catch {
    return fail('damaged');
  }
}

export const backupFileName = day => `english-progress-${day}.txt`;
