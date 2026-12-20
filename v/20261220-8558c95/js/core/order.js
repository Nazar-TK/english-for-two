// Порядок варіантів у choose. У файлах правильний часто стоїть на тому самому місці,
// тож показуємо їх перемішаними: однаково після перезавантаження й в обох вкладках, але по-різному в різних завданнях.

// fnv1a, 32 біти: зерно з id завдання.
function hash(text) {
  let h = 0x811c9dc5;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

// mulberry32: маленький генератор із зерном, дає числа від 0 до 1.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Новий масив з тими самими варіантами; вхідний не змінюється.
export function optionOrder(id, options) {
  const out = [...options];
  const next = random(hash(id));
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
