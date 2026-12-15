// Адреса екрана: '#/lesson/1/3' → { name: 'lesson', params: { week: 1, lesson: 3 } }. Невідома → null.
const PLAIN = ['review', 'reference', 'results', 'diagnostic', 'settings'];

export function parseRoute(hash) {
  const path = hash.replace(/^#?\/?/, '');
  if (path === '') return { name: 'home', params: {} };
  if (PLAIN.includes(path)) return { name: path, params: {} };
  const m = /^lesson\/([1-9]\d?)\/([1-4])$/.exec(path);
  return m ? { name: 'lesson', params: { week: Number(m[1]), lesson: Number(m[2]) } } : null;
}
