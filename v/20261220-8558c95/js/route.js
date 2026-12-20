// Адреса екрана: '#/lesson/1/3' → { name: 'lesson', params: { week: 1, lesson: 3 } }. Невідома → null.
import { TOPIC_IDS, WEEKS } from './core/program.js';

const PLAIN = ['grammar', 'review', 'test', 'results', 'settings'];
// Сторінки граматики, які не належать одній темі.
const TABLES = ['tenses', 'irregular-verbs', 'prepositions'];
const NUMBER = '([1-9]\\d?)';

export function parseRoute(hash) {
  const path = hash.replace(/^#?\/?/, '');
  if (path === '') return { name: 'home', params: {} };
  if (PLAIN.includes(path)) return { name: path, params: {} };

  const byWeek = new RegExp(`^(week|basic)/${NUMBER}$`).exec(path);
  if (byWeek) return known({ name: byWeek[1], params: { week: Number(byWeek[2]) } });
  const lesson = new RegExp(`^lesson/${NUMBER}/([1-4])$`).exec(path);
  if (lesson) return known({ name: 'lesson', params: { week: Number(lesson[1]), lesson: Number(lesson[2]) } });
  const topic = /^grammar\/([a-z-]+)$/.exec(path)?.[1];
  return TOPIC_IDS.includes(topic) || TABLES.includes(topic) ? { name: 'grammar', params: { id: topic } } : null;
}

const known = route => (route.params.week <= WEEKS.length ? route : null);
