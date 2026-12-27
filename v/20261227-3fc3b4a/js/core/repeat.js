// Тижні закріплення: порядок вправ від найслабших правил, облік і підсумок за темами. Чисті функції.
import { HEARD } from './course.js';
import { programOf } from './program.js';
import { recordAnswers, setWeak } from './rules.js';

// Стільки перших вправ (аркуші 1 і 2) ідуть від найслабших правил цієї людини.
const SORTED = 10;
const SHEET = 5;
const written = tasks => tasks.filter(t => !HEARD.has(t.type));

// Чим менше, тим раніше: слабкі, тоді не виміряні, тоді решта; усередині – за часткою правильних.
function rank(rule) {
  // Після «Я це знаю» вправ не було: частку беремо з тієї спроби.
  const [right, total] = rule?.total > 0 ? [rule.right, rule.total] : [(rule?.seen?.length ?? 0) - (rule?.missed?.length ?? 0), rule?.seen?.length ?? 0];
  const share = total > 0 ? right / total : rule?.known ? 1 : null;
  const group = rule?.weakLeft > 0 ? 0 : share === null ? 1 : 2;
  return [group, share ?? 0];
}
const compare = (a, b) => a[0] - b[0] || a[1] - b[1];

// tasks – перші вправи уроку → їхні id у порядку для цієї людини. Ланцюжок change лишається цілим і на одному аркуші.
export function weakOrder(tasks, state) {
  const units = [];
  tasks.forEach((t, i) => {
    if (t.type === 'change' && tasks[i - 1]?.type === 'change') units.at(-1).push(t);
    else units.push([t]);
  });
  const sorted = units
    .map(unit => ({ unit, rank: unit.map(t => rank(state.rules[t.topic])).sort(compare)[0] }))
    .sort((a, b) => compare(a.rank, b.rank))
    .map(x => x.unit);
  const at = sorted.findIndex(unit => unit.length > 1);
  // Перед ланцюжком лише окремі завдання, тож at – це і його місце.
  if (at >= 0 && at < SHEET && at + sorted[at].length > SHEET) {
    const [chain] = sorted.splice(at, 1);
    sorted.splice(SHEET, 0, chain);
  }
  return sorted.flat().map(t => t.id);
}

// Вправи уроку для цієї людини. Порядок записано в прогоні: розпочаті вправи не переставляються.
export function repeatTasks(data, state, rec) {
  const byId = new Map(data.practice.map(t => [t.id, t]));
  const saved = rec?.drafts?.practice?.run?.ids;
  const ids = Array.isArray(saved) && saved.length === byId.size && new Set(saved).size === byId.size && saved.every(id => byId.has(id))
    ? saved
    : [...weakOrder(data.practice.slice(0, SORTED), state), ...data.practice.slice(SORTED).map(t => t.id)];
  return ids.map(id => byId.get(id));
}

// okOf(id): true, false або null, якщо не рахується → рядок на кожну тему, у порядку завдань.
function byTopic(tasks, okOf) {
  const rows = new Map();
  for (const t of written(tasks)) {
    const row = rows.get(t.topic) ?? { topic: t.topic, right: 0, total: 0 };
    const ok = okOf(t.id);
    rows.set(t.topic, ok === null ? row : { ...row, right: row.right + (ok ? 1 : 0), total: row.total + 1 });
  }
  return [...rows.values()];
}
const flaggedIds = state => new Set(state.flags.map(f => f.taskId));
function lessonRows(state, tasks, results) {
  const flagged = flaggedIds(state);
  const ok = new Map(results.map(r => [r.id, r.ok]));
  return byTopic(tasks, id => (flagged.has(id) ? null : ok.get(id) ?? null));
}
export const isFailed = r => r.total - r.right >= 2;

// Теми, де в цьому уроці дві помилки й більше.
export const failedTopics = (state, tasks, results) => lessonRows(state, tasks, results).filter(isFailed).map(r => r.topic);

// На правило тут 1–4 вправи, тож його відсоток не чіпаємо: лише слабкість. Одна вправа нічого не доводить.
export function recordRepeat(state, tasks, results, today) {
  const { topicWeek } = programOf(state);
  let next = state;
  for (const row of lessonRows(state, tasks, results)) {
    if (!topicWeek(row.topic)) continue; // тема не зі своєї доріжки: додаткових завдань на неї немає
    if (isFailed(row)) next = setWeak(next, row.topic, true);
    else if (row.total >= 2 && row.right === row.total) next = setWeak(next, row.topic, false);
  }
  return recordAnswers(next, results, today);
}

// Підсумок за збереженими першими відповідями. total 0 – не виміряно.
export function repeatRows(state, tasks) {
  const flagged = flaggedIds(state);
  return byTopic(tasks, id => (flagged.has(id) || !state.answers[id] ? null : state.answers[id].first === 'right'));
}
