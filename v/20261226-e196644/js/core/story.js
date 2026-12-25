// Історії: п'ять звичайних завдань підряд, які разом складають один текст.
const KINDS = ['story', 'heard'];

// Вид історії, коли весь список – вона одна; інакше null.
export const isStory = tasks => KINDS.find(kind => tasks.length > 0 && tasks.every(t => t.type === kind)) ?? null;

// Текст «Історії на слух» так, як він звучить: said – вимова, якщо вона інша за answers[0] (he's, а не he is).
export const heardText = tasks => tasks.map(t => t.text.replace('___', () => t.said ?? t.answers[0])).join(' ');
