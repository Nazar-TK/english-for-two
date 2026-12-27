// Слабкі правила, перевірка «Я це знаю», додаткові завдання, позначки «Тут щось не так».
// Чисті функції: стан не мутується. Форма запису: розділ 9 дизайну й план завдання 3.
import { topicWeek } from './program.js';

const WEAK_BELOW = 0.7;
const WEAK_LESSONS = 3;
const KNOWN_AT = 0.9;
export const EXTRAS_PER_TOPIC = 2;
const MAX_WEAK_TOPICS = 2;

const blankRule = () => ({ right: 0, total: 0, day: null, known: false, hardDay: null, weakLeft: 0, missed: [], seen: [] });
const ruleOf = (state, topic) => ({ ...blankRule(), ...state.rules[topic] });
const withRule = (state, topic, rule) => ({ ...state, rules: { ...state.rules, [topic]: rule } });
const union = (a, b) => [...new Set([...a, ...b])];
const flaggedIds = state => new Set(state.flags.map(f => f.taskId));

// Лише перші відповіді, без правил: перевірка до пояснення й завдання давніших тем у вправах.
export const recordAnswers = (state, results, today) => withAnswers(state, results, today);

function withAnswers(state, results, today) {
  const answers = { ...state.answers };
  // Перша відповідь за весь час лишається, пізніші її не міняють.
  for (const r of results) if (!answers[r.id]) answers[r.id] = { first: r.ok ? 'right' : 'wrong', text: r.text ?? '', self: Boolean(r.self), day: today };
  return { ...state, answers };
}

export function recordRule(state, topic, results, today) {
  if (!topic) return state;
  const flagged = flaggedIds(state);
  const counted = results.filter(r => !flagged.has(r.id));
  const right = counted.filter(r => r.ok).length;
  const total = counted.length;
  const prev = ruleOf(state, topic);
  // Усе позначене – судити нема з чого: слабкість не міняємо.
  const weakLeft = total === 0 ? prev.weakLeft : (right < total * WEAK_BELOW ? WEAK_LESSONS : 0);
  return withAnswers(withRule(state, topic, { ...prev, right, total, day: today, weakLeft }), results, today);
}

// Лише слабкість, без рахунку: у тижні закріплення на правило припадає замало вправ. Невиміряного правила «не слабким» не записуємо.
export function setWeak(state, topic, weak) {
  const rule = ruleOf(state, topic);
  // Знову слабке: запас додаткових відкриваємо наново, інакше вичерпане правило лишалося б слабким без жодного завдання.
  if (weak) return withRule(state, topic, { ...rule, weakLeft: WEAK_LESSONS, seen: rule.missed });
  return state.rules[topic] ? withRule(state, topic, { ...rule, weakLeft: 0 }) : state;
}

export function recordHard(state, topic, results, today) {
  const flagged = flaggedIds(state);
  const counted = results.filter(r => !flagged.has(r.id));
  const right = counted.filter(r => r.ok).length;
  const passed = counted.length > 0 && right >= counted.length * KNOWN_AT;
  const prev = ruleOf(state, topic);
  const rule = {
    ...prev, day: today, known: passed,
    hardDay: today, // seen поповнюють і додаткові завдання, а це – лише сама спроба
    missed: counted.filter(r => !r.ok).map(r => r.id),
    seen: union(prev.seen, results.map(r => r.id)),
  };
  return { state: withAnswers(withRule(state, topic, rule), results, today), passed };
}

export function flagTask(state, { taskId, text }, today) {
  return { ...state, flags: [...state.flags.filter(f => f.taskId !== taskId), { taskId, text, day: today }] };
}

export function unflagTask(state, taskId) {
  return { ...state, flags: state.flags.filter(f => f.taskId !== taskId) };
}

// Найслабші першими, за рівних – ті, що давніше.
export function weakTopics(state) {
  const ratio = r => (r.total > 0 ? r.right / r.total : 1);
  return Object.entries(state.rules)
    .filter(([, r]) => r.weakLeft > 0)
    .sort(([, a], [, b]) => ratio(a) - ratio(b) || String(a.day ?? '').localeCompare(String(b.day ?? '')))
    .map(([topic]) => topic);
}

// Що ще можна дати з пулу теми: спершу помилки (лише з пулу), потім небачене.
function leftInPool(rule, pool, extraSeen = []) {
  const inPool = new Set(pool);
  const seen = new Set([...rule.seen, ...extraSeen]);
  return union(rule.missed.filter(id => inPool.has(id)), pool.filter(id => !seen.has(id)));
}

export function extraTasks(state, pools, topic) {
  return weakTopics(state)
    .filter(t => t !== topic && pools[t])
    .map(t => ({ t, ids: leftInPool(ruleOf(state, t), pools[t]).slice(0, EXTRAS_PER_TOPIC) }))
    .filter(x => x.ids.length)           // вичерпане правило не займає місце
    .slice(0, MAX_WEAK_TOPICS)
    .flatMap(({ t, ids }) => ids.map(id => ({ topic: t, id })));
}

// Використані додаткові завдання: seen, правильні виходять із missed, неправильні потрапляють у missed.
// right/total не міняються: статистика уроку окрема.
export function recordExtras(state, results, today) {
  let next = state;
  for (const r of results) {
    const rule = ruleOf(next, r.topic);
    const missed = r.ok ? rule.missed.filter(id => id !== r.id) : union(rule.missed, [r.id]);
    next = withRule(next, r.topic, { ...rule, seen: union(rule.seen, [r.id]), missed });
  }
  return withAnswers(next, results, today);
}

// Урок з додатковими завданнями минув: weakLeft тем зі списку -1, не нижче 0.
export function spendExtras(state, topics) {
  let next = state;
  for (const t of topics) {
    if (!next.rules[t]) continue;
    next = withRule(next, t, { ...next.rules[t], weakLeft: Math.max(0, (next.rules[t].weakLeft ?? 0) - 1) });
  }
  return next;
}

// Те саме для виклику після уроку: -1 для кожної теми з used, а слабкі теми, пул яких
// (є в pools) уже вичерпано, перестають бути слабкими. Теми без пулу (файл не завантажився) не чіпає.
export function finishExtras(state, used, pools) {
  let next = spendExtras(state, [...new Set(used.map(u => u.topic))]);
  for (const t of weakTopics(next)) {
    if (!pools[t]) continue;
    const usedIds = used.filter(u => u.topic === t).map(u => u.id);
    if (!leftInPool(ruleOf(next, t), pools[t], usedIds).length) next = withRule(next, t, { ...next.rules[t], weakLeft: 0 });
  }
  return next;
}

// Результат тесту за тижнями програми: одне завдання на тему замало, щоб судити про окреме правило.
// Позначені «Тут щось не так» не рахуються; тижнів без відповідей у списку немає.
export function testByWeek(state, tasks) {
  const flagged = flaggedIds(state);
  const weeks = new Map();
  for (const t of tasks) {
    const answer = state.answers[t.id];
    const week = topicWeek(t.topic);
    if (!answer || !week || flagged.has(t.id)) continue;
    const row = weeks.get(week) ?? { week, right: 0, total: 0 };
    weeks.set(week, { week, right: row.right + (answer.first === 'right' ? 1 : 0), total: row.total + 1 });
  }
  return [...weeks.values()].sort((a, b) => a.week - b.week);
}
