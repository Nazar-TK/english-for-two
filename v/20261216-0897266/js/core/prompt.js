const STYLE = {
  more: 'Use short, simple sentences and common words.',
  less: 'Speak naturally, the way you would with a friend.',
};

// Готовий текст для голосової розмови з Claude. phrases: англійські рядки.
export function claudePrompt({ topic, support, phrases = [] }) {
  const lines = [
    'Let\'s have a casual conversation in American English for about 12 minutes. I\'m a Ukrainian speaker practicing everyday spoken English.',
    `Topic: ${topic}`,
    STYLE[support] ?? STYLE.less,
    'Talk like a friendly person, not a teacher. Keep each turn to 1-2 sentences and ask one question at a time.',
    'Don\'t correct me while we talk. Informal English like "gonna" or "kinda" is not a mistake.',
    'If I say a Ukrainian word or ask "How do you say...?", give me the English word and keep going.',
  ];
  if (phrases.length > 0) lines.push(`Give me natural chances to use these: ${phrases.join('; ')}`);
  lines.push(
    'When I say "Let\'s stop here", show my 3 most useful mistakes as: what I said -> a natural way to say it -> a short reason in Ukrainian. Skip anything that looks like a speech recognition error.',
    'Say hi and ask me the first question.',
  );
  return lines.join('\n');
}
