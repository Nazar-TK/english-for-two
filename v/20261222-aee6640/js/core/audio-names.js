// Імена файлів озвучки й список текстів тижня. Чисті функції: працюють у Node (скрипти) і в браузері (програвач).
// Той самий хеш є в scripts/make-audio.py; тест перевіряє, що вони збігаються.

// Текст для озвучки: без фігурних і квадратних дужок, з одинарними пробілами.
// Єдине місце очищення: ім'я файлу рахується з очищеного тексту, тож програвач чистить так само.
export const speechText = text => String(text).replace(/[{}[\]]/g, '').replace(/\s+/g, ' ').trim();

// fnv1a, 32 біти, по байтах UTF-8: однаково в JS і Python.
function fnv1a(text) {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

// Вигляд імені файлу: програвач бере з index.json лише такі рядки.
export const AUDIO_NAME = /^[fm]-[0-9a-f]{8}\.mp3$/;

// voice: 'f' або 'm'.
export const audioName = (voice, text) => `${voice}-${fnv1a(speechText(text))}.mp3`;

// Усе, що в тижні озвучується: [{ voice, text }] без повторів (той самий текст тим самим голосом один раз).
export function audioTexts(week) {
  const voices = week?.voices ?? {};
  const out = [];
  const seen = new Map(); // ім'я -> текст
  const add = (voice, raw) => {
    const text = speechText(raw ?? '');
    if (!text) return;
    const name = audioName(voice, text);
    if (seen.has(name)) {
      if (seen.get(name) !== text) throw new Error(`Два різні тексти мають однакове ім'я ${name}: «${seen.get(name)}» і «${text}»`);
      return;
    }
    seen.set(name, text);
    out.push({ voice, text });
  };
  for (const word of week?.basic ?? []) add('f', word.gap);
  for (const lesson of week?.lessons ?? []) {
    for (const step of lesson.rule ?? []) for (const ex of step.examples ?? []) add('f', ex.en);
    for (const word of lesson.words ?? []) add('f', word.gap);
    for (const line of lesson.dialogue?.lines ?? []) add(voices[line.who] === 'm' ? 'm' : 'f', line.en);
    for (const t of lesson.practice ?? []) if (t.type === 'dictate') add(t.voice === 'm' ? 'm' : 'f', t.say);
    for (const item of lesson.speak ?? []) add('f', item.sample);
  }
  return out;
}
