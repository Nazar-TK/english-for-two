// Тексти завдань для Claude, які сайт складає з уроку. Імен у них немає: людина копіює їх сама.

const WHO = {
  base: 'I am starting English from the basics.',
  next: 'I know the basics and I am learning to speak.',
};
const EXPLAIN = {
  base: 'Explain mistakes in Ukrainian, in one or two short sentences.',
  next: 'Explain in simple English; switch to Ukrainian only if I ask.',
};

// questions – speak уроку: { q, points? }. Розповідь має план, його теж даємо.
export function speakPrompt({ track, topic, questions }) {
  const list = questions.map((s, i) => [`${i + 1}. ${s.q}`, ...(s.points ?? []).map(p => `   - ${p}`)].join('\n'));
  return [
    `Let's practice speaking English. ${WHO[track] ?? WHO.base} Today's grammar rule: ${topic}.`,
    'Ask me these questions one at a time and wait for my spoken answer:',
    list.join('\n'),
    '',
    'After each answer:',
    '- First repeat back exactly what you heard, word for word, mistakes included. Do not correct anything silently.',
    '- If you are not sure what I said, ask me to repeat it instead of guessing the correct form.',
    '- Name at most three mistakes, the lesson rule first: what I said, how to say it better, and why.',
    `- ${EXPLAIN[track] ?? EXPLAIN.base}`,
    '- Then ask me to say it again, correctly, and move on to the next question.',
    '',
    'At the end of the conversation, give me a list of all mistakes, including the ones you did not mention, each with the correct sentence, so I can add them to my own phrases.',
  ].join('\n');
}
