const MONTHS = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
  'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];

// plural(9, 'фраза', 'фрази', 'фраз') → '9 фраз'
export function plural(n, one, few, many) {
  const tens = n % 100;
  const ones = n % 10;
  if (tens >= 11 && tens <= 14) return `${n} ${many}`;
  if (ones === 1) return `${n} ${one}`;
  return `${n} ${ones >= 2 && ones <= 4 ? few : many}`;
}

// '2026-03-01' → '1 березня 2026'. Дата може прийти з чужої копії, тож зіпсована не кидає помилку.
export function formatDay(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
  const month = m && MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : 'невідома дата';
}

// Ділить рядок на українські й англійські шматки: [{ text, en }]. Порядок і всі символи зберігаються.
export function splitLang(text) {
  if (!/[а-яіїєґ]/i.test(text)) return [{ text, en: true }];
  const parts = [];
  let last = 0;
  for (const { 0: found, index } of text.matchAll(/-?[A-Za-z](?:[A-Za-z0-9'’ ,/.…?!-]*[A-Za-z0-9.…?!])?/g)) {
    if (index > last) parts.push({ text: text.slice(last, index), en: false });
    parts.push({ text: found, en: true });
    last = index + found.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), en: false });
  return parts;
}

// Текст для порівняння в пошуку: регістр, вид апострофа й зайві пробіли не важать.
export const searchKey = text => text.normalize('NFC').toLowerCase()
  .replace(/['’‘ʼ`´′]/g, '').replace(/\s+/g, ' ').trim();
