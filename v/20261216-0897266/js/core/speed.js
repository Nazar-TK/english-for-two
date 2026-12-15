// Темп мовлення. Чого не виміряно, те null: нуль означав би, що виміряли й вийшов нуль.

// Слово – будь-що з літерою чи цифрою, тож «I'm» одне, а тире й крапки не рахуються.
export const countWords = text => text.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;

export function wordsPerMinute(text, seconds) {
  return seconds > 0 ? Math.round((countWords(text) * 60) / seconds) : 0;
}

// Запис про один замір розповіді для state.checks.
export function speechCheck({ week, day, transcript, seconds, pauses, ease, phrasesUsed = [] }) {
  const text = (transcript ?? '').trim();
  return {
    week,
    day,
    words: text ? countWords(text) : null,
    // 0 – розповідь закінчили, щойно почали: міряти нічого.
    seconds: seconds || null,
    wpm: text && seconds > 0 ? wordsPerMinute(text, seconds) : null,
    pauses: pauses ?? null,
    ease: ease ?? null,
    phrasesUsed,
    transcript: text || null,
  };
}
