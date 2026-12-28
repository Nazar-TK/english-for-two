// Що робити зі зміною з іншої вкладки. result – відповідь session.reload().
// lost – дія в цій вкладці не записалася; first – прогресу тут ще не було; typing – людина саме пише;
// quiet – екран, на якому нема чого загубити (граматика); before – повідомлення, яке вже видно.
// → { notice, redraw, told }, told – чи є про що сказати людині.
export function reactTo(result, { lost, first, typing, quiet, before }) {
  if (result === 'same' || result === 'quiet') return { notice: before, redraw: false, told: false };
  const unreadable = result === 'unreadable';
  if (quiet && !lost && !first && !unreadable) return { notice: readable(before), redraw: false, told: false };
  const waiting = !unreadable && !lost && !first && typing;
  // Незбережену дію пам'ятаємо, доки людина не натисне «Зрозуміло»: наступне повідомлення її не перекриває.
  return { notice: { lost: lost || Boolean(before?.lost), waiting, unreadable }, redraw: !unreadable && !waiting, told: true };
}

// Запис знову читається: просити перезавантажити сторінку вже не треба.
const readable = before => (!before?.unreadable ? before : before.lost ? { ...before, unreadable: false } : null);
