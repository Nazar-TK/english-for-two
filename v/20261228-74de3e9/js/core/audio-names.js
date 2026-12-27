// Імена файлів озвучки й список текстів тижня. Чисті функції: працюють у Node (скрипти) і в браузері (програвач).
// Той самий хеш є в scripts/make-audio.py; тест перевіряє, що вони збігаються.

import { heardText } from './story.js';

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
export const AUDIO_NAME = /^[fm][2-4]?-[0-9a-f]{8}\.mp3$/;

// Голоси курсу; які це моделі – у scripts/make-audio.py. f4 і m4 – британські.
export const VOICE_CODES = ['f', 'f2', 'f3', 'f4', 'm', 'm2', 'm3', 'm4'];
export const voiceOf = code => (VOICE_CODES.includes(code) ? code : 'f');
// Темп «Почуй і зміни» та «Історії на слух»; решта – звичайний темп make-audio.py.
export const LIVELY = 1.1;

export const audioName = (voice, text) => `${voice}-${fnv1a(speechText(text))}.mp3`;

// Усе, що в тижні озвучується: [{ voice, text, speed? }] без повторів (той самий текст тим самим голосом один раз).
export function audioTexts(week) {
  const voices = week?.voices ?? {};
  const out = [];
  const seen = new Map(); // ім'я -> { text, speed }
  const add = (voice, raw, speed) => {
    const text = speechText(raw ?? '');
    if (!text) return;
    const name = audioName(voice, text);
    if (seen.has(name)) {
      const was = seen.get(name);
      if (was.text !== text) throw new Error(`Два різні тексти мають однакове ім'я ${name}: «${was.text}» і «${text}»`);
      // Ім'я файлу темпу не знає: один із двох записів загубився б.
      if (was.speed !== speed) throw new Error(`Той самий текст тим самим голосом у двох темпах (${voice}): «${text}»`);
      return;
    }
    seen.set(name, { text, speed });
    out.push({ voice, text, ...(speed && { speed }) });
  };
  for (const word of week?.basic ?? []) add('f', word.gap);
  for (const lesson of week?.lessons ?? []) {
    if (Array.isArray(lesson.rule)) for (const step of lesson.rule) for (const ex of step.examples ?? []) add('f', ex.en);
    else for (const row of lesson.rule?.when ?? []) add('f', row.en);
    for (const word of lesson.words ?? []) add('f', word.gap);
    for (const line of lesson.dialogue?.lines ?? []) add(voiceOf(voices[line.who]), line.en);
    for (const t of lesson.practice ?? []) {
      if (t.type === 'dictate') add(voiceOf(t.voice), t.say);
      if (t.type === 'hear') add(voiceOf(t.voice), t.say, LIVELY);
    }
    if (lesson.heard) add(voiceOf(lesson.heard.voice), heardText((lesson.practice ?? []).filter(t => t.type === 'heard')), LIVELY);
    for (const item of lesson.speak ?? []) add('f', item.sample);
  }
  return out;
}
