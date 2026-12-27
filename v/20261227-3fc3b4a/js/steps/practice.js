// Крок «Вправи»: дві частини по 15 завдань, у тижні 1 по 12 (після «Я це знаю» – лише на слух), потім додаткові на слабкі правила, потім пропозиція зупинитися.
import { fill, h, mixed } from '../dom.js';
import { HEARD, advance, practiceTasks, saveDraft, sheetSizeOf } from '../core/course.js';
import { firstResults } from '../core/practice.js';
import { extraTasks, finishExtras, recordAnswers, recordExtras, recordRule, weakTopics } from '../core/rules.js';
import { isRepeat, programOf } from '../core/program.js';
import { failedTopics, recordRepeat, repeatTasks } from '../core/repeat.js';
import { plural } from '../text.js';
import { blankDraft, fitDraft, lexiconFor, tenseLine } from '../parts/task.js';
import { readSheet, sheetDone, sheetView } from '../parts/sheet.js';
import { LISTEN_TWICE } from '../parts/story.js';
import { topicRows } from '../parts/topic-rows.js';

const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
// Частина вправ – рівно стільки аркушів.
const PART_SHEETS = 3;
function partLabel(page, pages) {
  if (pages !== 2 * PART_SHEETS) return null;
  const label = `Частина ${page < PART_SHEETS ? 1 : 2}, аркуш ${page % PART_SHEETS + 1} з ${PART_SHEETS}`;
  return page === PART_SHEETS ? `Половину вправ зроблено. Можна зупинитися: відповіді збережено. ${label}` : label;
}
// Заголовки груп і поради: лише в уроках на 30 вправ.
const GROUPS = { change: 'Зміни одну деталь', dictate: 'Диктант', hear: 'Почуй і зміни' };
const ALOUD = 'Послухай. Спершу скажи відповідь уголос, тоді пиши.';
// Додаткові завдання, як їх збережено в чернетці: { items: [{ topic, id }], tasks, pools }.
const validExtras = x => isObj(x) && Array.isArray(x.items) && Array.isArray(x.tasks) && isObj(x.pools)
  && x.items.length === x.tasks.length && x.items.every((it, i) => it?.id === x.tasks[i]?.id);

export function practiceStep(app, ctx, done) {
  const { key, data, week } = ctx;
  const { topicTitle, topicWeek, track } = programOf(app.state);
  const topic = data.topic;
  const lexicon = ctx.lexicon ?? lexiconFor(ctx.file);
  const root = h('div', { class: 'step step-practice' });
  const rec = () => app.state.lessons[key];
  const size = sheetSizeOf(data);
  const repeat = isRepeat(week);
  // Порядок закріплення записуємо ще до першої відповіді: інша вкладка чи інший урок його вже не змінять.
  // Після 'stale' app.state уже новіший, і нижче беремо порядок звідти.
  if (repeat && !rec()?.drafts?.practice) {
    app.update(saveDraft(app.state, key, 'practice', blankDraft(repeatTasks(data, app.state, null).map(t => t.id), size, true)), { render: false });
  }
  const practice = (repeat ? repeatTasks(data, app.state, rec()) : practiceTasks(data, rec()))
    .map(t => (track === 'next' && t.type === 'hear' && !t.ask ? { ...t, ask: ALOUD } : t));
  const byId = new Map(practice.map(t => [t.id, t]));
  // Завдання на слух правила не судять: не почути -s і не знати про -s – різні речі.
  const isHeard = r => HEARD.has(byId.get(r.id)?.type);
  const isOwn = r => !isHeard(r) && (repeat || (byId.get(r.id)?.topic ?? topic) === topic);
  let preparing = false;
  const lineOf = task => tenseLine(ctx.topics, task);

  // Кінець основного круга. Слабкі правила запам'ятовуємо до запису уроку: додаткові – за минулі помилки.
  // Правило судимо лише за письмовими на тему уроку; на слух і завдання давніших тем – тільки у відповіді.
  // Після «Я це знаю» письмових немає: обліку правила не чіпаємо й додаткових не даємо.
  function mainFinish(state, run) {
    const today = app.today();
    const results = firstResults(run);
    if (repeat) {
      // Правило, яке щойно знову стало слабким, повернеться в наступних уроках, а не одразу.
      const failed = failedTopics(state, practice, results);
      const weak = weakTopics(state).filter(t => !failed.includes(t));
      return recordRepeat(saveDraft(state, key, 'weak', weak), practice, results, today);
    }
    const next = saveDraft(state, key, 'weak', rec()?.known ? [] : weakTopics(state));
    if (!results.some(isOwn)) return recordAnswers(next, results, today);
    return recordAnswers(recordRule(next, topic, results.filter(isOwn), today), results.filter(r => !isOwn(r)), today);
  }

  const close = state => advance(state, key, app.today(), 'practice');

  function extrasFinish(state, run, extras) {
    const today = app.today();
    const topicOf = new Map(extras.items.map(it => [it.id, it.topic]));
    const results = firstResults(run).map(r => ({ ...r, topic: topicOf.get(r.id) }));
    return close(finishExtras(recordExtras(state, results, today), extras.items, extras.pools));
  }

  // Завдання «Я це знаю» слабких правил: їхні тижні вантажимо; що не завантажилось – мовчки пропускаємо.
  async function prepare() {
    if (preparing) return;
    preparing = true;
    const weak = (Array.isArray(rec()?.drafts?.weak) ? rec().drafts.weak : []).filter(t => t !== topic && topicWeek(t));
    const files = new Map();
    await Promise.all([...new Set(weak.map(topicWeek))].map(async n => {
      try {
        files.set(n, n === week && ctx.file ? ctx.file : await app.loadWeek(n));
      } catch {
        // Без цього тижня: додаткових на його правила сьогодні не буде.
      }
    }));
    // Поки файли йшли, екран закрили чи відновили копію: той прогрес уже не про цей екран.
    if (!root.isConnected) return null;
    const pools = {};
    const tasks = new Map();
    for (const t of weak) {
      const hard = files.get(topicWeek(t))?.lessons?.find(l => l.topic === t)?.hard;
      if (!Array.isArray(hard)) continue;
      pools[t] = hard.map(x => x.id);
      for (const x of hard) tasks.set(x.id, x);
    }
    preparing = false;
    if (rec()?.step !== 'practice' || rec()?.drafts?.extras) {
      draw();
      return show();
    }
    const items = extraTasks(app.state, pools, topic);
    const used = Object.fromEntries(Object.entries(pools).filter(([t]) => items.some(it => it.topic === t)));
    const state = items.length
      ? saveDraft(app.state, key, 'extras', { items, tasks: items.map(it => tasks.get(it.id)), pools: used })
      : close(app.state);
    if (app.update(state, { render: false }) === 'stale') return null;
    draw();
    return show();
  }

  // Після перемальовування сторінка коротшає: показуємо, що далі, і ставимо туди фокус.
  function show() {
    const target = root.querySelector('.run');
    const offerEl = root.querySelector('.offer');
    (target ?? offerEl)?.scrollIntoView?.({ block: target ? 'start' : 'center' });
    (root.querySelector('.run input, .run .option') ?? root.querySelector('.offer .btn-main'))?.focus({ preventScroll: true });
  }

  // Що буде з помилками. Без чисел: скільки завдань і в яких уроках, залежить від запасу й інших слабких правил.
  function after() {
    const name = mixed(topicTitle(topic) ?? topic);
    return (app.state.rules[topic]?.weakLeft ?? 0) > 0
      ? ['Правило «', name, '» ще повернеться: додамо кілька завдань на нього в наступних уроках.']
      : ['Правило «', name, '» засвоєно добре, окремо повертатися не треба.'];
  }

  function offer() {
    const d = readSheet(app.state, key, 'practice', practice);
    // Рахуємо так само, як правило: позначене «Тут щось не так» не йде в рахунок.
    const flagged = new Set(app.state.flags.map(f => f.taskId));
    const all = d ? firstResults(d.run) : [];
    const counted = all.filter(r => !flagged.has(r.id));
    const results = counted.filter(isOwn);
    const heard = counted.filter(isHeard);
    const older = counted.length - results.length - heard.length;
    const marked = all.length - counted.length;
    return h('section', { class: 'next offer' },
      h('div', null,
        results.length > 0 && h('p', null, h('strong', null, `Вправи: ${results.filter(r => r.ok).length} з ${results.length} з першої спроби.`)),
        heard.length > 0 && h('p', null, `На слух: ${heard.filter(r => r.ok).length} з ${heard.length} з першої спроби.`),
        older > 0 && h('p', null, `Ще ${plural(older, 'завдання', 'завдання', 'завдань')} – на попередні правила.`),
        marked > 0 && h('p', null, `Позначені «Тут щось не так» не рахуємо: ${marked}.`),
        repeat ? topicRows(app.state, practice) : results.length > 0 && h('p', null, after()),
        h('p', null, 'Лишилося говоріння. Його можна пройти зараз або іншого дня.')),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn-main', onclick: () => app.go(ctx.href) }, 'Далі: скажи вголос'),
        h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => app.go(`#/week/${week}`) }, 'Зупинитися')));
  }

  // Таблиця правила збоку відкрита в частині 1; у частині 2, на поверненні помилок і після «Я це знаю» – згорнута.
  const tellPart = d => ctx.onPart?.(!rec()?.known && !d?.run.back && !d?.run.done && (d?.run.page ?? 0) < PART_SHEETS);

  function draw() {
    const main = readSheet(app.state, key, 'practice', practice);
    tellPart(fitDraft(main, size)); // стара чернетка рахує аркуші по чотири
    if (!sheetDone(main)) {
      fill(root,
        h('p', { class: 'lead' }, `${rec()?.known ? `${size === 5 ? `${plural(practice.length, 'завдання', 'завдання', 'завдань')} на слух` : plural(practice.length, 'диктант', 'диктанти', 'диктантів')}. Слухати можна скільки завгодно` : `${plural(practice.length, 'завдання', 'завдання', 'завдань')}${repeat ? ' на правила минулих тижнів, спершу ті, що даються найважче' : ', від легших до складніших'}`}. Помилка – не страшно: буде пояснення й друга спроба, а наприкінці таке завдання повернеться ще раз.`),
        sheetView(app, {
          key, field: 'practice', tasks: practice, size, retry: true, lexicon, lineOf, grammar: ctx.grammar, pageLabel: partLabel,
          ...(size === 5 && { stories: { story: data.story, heard: data.heard }, heading: t => GROUPS[t.type], tip: t => (t.type === 'hear' ? LISTEN_TWICE : null) }),
          finish: mainFinish, onChange: tellPart, onDone: () => draw(), // далі draw сам готує додаткові
        }));
      return;
    }
    if (rec()?.step !== 'practice') {
      fill(root, offer());
      return;
    }
    const extras = rec().drafts?.extras;
    if (!validExtras(extras)) {
      fill(root, h('p', { class: 'lead loading' }, 'Ще мить…'));
      prepare().catch(err => app.fail(err, root));
      return;
    }
    // Додаткові вже пройдено, а крок лишився тут (урок із порядку, де далі йшли слова): закриваємо, облік уже зроблено.
    if (sheetDone(readSheet(app.state, key, 'extraSheet', extras.tasks))) {
      if (app.update(close(app.state), { render: false }) !== 'stale') fill(root, offer());
      return;
    }
    const topicOf = new Map(extras.items.map(it => [it.id, it.topic]));
    const words = new Set([...lexicon, ...lexiconFor({ tasks: extras.tasks })]);
    fill(root,
      h('p', { class: 'lead' }, 'Ще кілька завдань на правила, де раніше було забагато помилок.'),
      sheetView(app, {
        key, field: 'extraSheet', tasks: extras.tasks, size: 4, retry: true, lexicon: words, lineOf, grammar: ctx.grammar,
        heading: t => `Ще раз про: ${topicTitle(topicOf.get(t.id)) ?? ''}`,
        finish: (state, run) => extrasFinish(state, run, extras),
        onDone: () => { draw(); show(); },
      }));
  }

  draw();
  return root;
}
