import { NEXT_ONLY, TOPIC_IDS, programOf } from './program.js';
import { nextLesson } from './course.js';

// Теми довідника, які можна показати. Одна зіпсована тема не має ламати списку, карти й пошуку.
const isText = v => typeof v === 'string' && v !== '';
const isTexts = v => Array.isArray(v) && v.every(isText);
const isPairs = v => Array.isArray(v) && v.every(p => isText(p?.en) && isText(p?.uk));

const isSound = t => [t?.id, t?.title, t?.uk, t?.short, t?.mistake?.wrong, t?.mistake?.right, t?.mistake?.why].every(isText)
  && isTexts(t.search) && isTexts(t.hints) && isTexts(t.see) && isTexts(t.table?.head)
  && Array.isArray(t.table.rows) && t.table.rows.every(isTexts) && isPairs(t.compare);

const known = new WeakMap();

// → Map: id → тема, у порядку файлу. Про зіпсовану кажемо в консолі, раз на завантажений файл.
export function soundTopics(grammar) {
  if (!known.has(grammar)) {
    const sound = new Map();
    // more – сторінки доріжки next. Окремо, бо скрипти в кеші браузера чекають рівно 48 topics.
    [...grammar.topics, ...(grammar.more ?? [])].forEach((t, i) => {
      if (isSound(t)) sound.set(t.id, t);
      else console.error(`Граматика: тему ${t?.id ?? ''} (за програмою ${[...TOPIC_IDS, ...NEXT_ONLY][i]}) зіпсовано, її пропущено`);
    });
    known.set(grammar, sound);
  }
  return known.get(grammar);
}

// Слова-маркери карти часів: лише теми своєї доріжки з тижнів, до яких людина дійшла.
export function marksFor(grammar, state) {
  const { topicWeek } = programOf(state);
  const now = nextLesson(state)?.week ?? Infinity;
  return (grammar.marks ?? []).filter(({ topic }) => topicWeek(topic) && topicWeek(topic) <= now);
}
