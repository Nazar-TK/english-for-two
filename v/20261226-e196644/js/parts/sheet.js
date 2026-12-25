// Аркуш завдань: по кілька на екрані, перевірка, друга спроба, повернення помилок.
// Спільний для вправ, перевірки, «Я це знаю» й тесту. Стан – у чернетці (parts/task.js), тож переживає перезавантаження.
import { fill, h, mixed } from '../dom.js';
import { canTurn, entry, sheet, submit, turn } from '../core/practice.js';
import { saveDraft } from '../core/course.js';
import { flagTask, unflagTask } from '../core/rules.js';
import { heardText, isStory } from '../core/story.js';
import { hasRed, storyResult, storyView } from './story.js';
import { answerDraft, blankDraft, fitDraft, isSettled, lineBox, listenRow, selfDraft, startText, taskView, UNTOUCHED, validDraft } from './task.js';

// Де лежить чернетка: типово drafts[field] уроку key.
export const lessonStore = (key, field) => ({
  read: state => state.lessons[key]?.drafts?.[field],
  write: (state, draft) => saveDraft(state, key, field, draft),
});

// Чернетка аркуша з прогресу, якщо вона про ці самі завдання.
export const readSheet = (state, key, field, tasks) => validDraft(lessonStore(key, field).read(state), tasks.map(t => t.id));
// Усі завдання поточного аркуша закриті (для oneSheet – аркуш пройдено).
export const sheetSettled = draft => Boolean(draft && !draft.run.done && canTurn(draft.run));
export const sheetDone = draft => Boolean(draft?.run.done);

// Тихий аркуш (тест): читач екрана теж не каже, правильно чи ні.
const SILENT = { layout: 'схоже, українська розкладка', compare: 'порівняй зі зразком' };
const SAID = { right: 'правильно', typo: 'правильно, але з одруком', wrong: 'ще ні', layout: 'схоже, українська розкладка', compare: 'порівняй зі зразком', same: 'та сама відповідь' };
const OTHER_TAB = 'Цей аркуш тим часом змінено в іншій вкладці. Тут уже новіше; введене в незакриті поля лишилося.';
// Людина дописувала в поле, яке закрилося: доки між клавішами менше ніж стільки мс, вони нікуди не потрапляють.
// Довше за TYPING_LIMIT не чекаємо, навіть якщо людина пише без пауз.
const TYPING_PAUSE = 800;
const TYPING_LIMIT = 2000;
const LEFT_OUT = 'Це завдання вже виконано в іншій вкладці, тож решту тексту не додано.';
// Стільки мс після того, як фокус поставив скрипт, Enter на варіанті не відповідає: це ще другий натиск у попередньому полі.
const ENTER_REST = 500;
const runOf = d => JSON.stringify(d?.run ?? null);

// tasks – завдання по черзі; size – скільки на аркуші; retry – друга спроба й повернення помилок.
// oneSheet – один аркуш без «Далі»: щойно все закрито, аркуш пройдено.
// finish(state, run) – зміна прогресу, що зберігається разом з останньою відповіддю; onDone(run) – після неї.
// onChange(draft) – після кожної збереженої зміни. heading(task) – заголовок групи над завданням, коли він міняється; tip(task) – порада під ним.
// lineOf(task) – лінія часу під правильною відповіддю або null. grammar – проміс: довідник завантажено, lineOf уже знає лінії.
// pageLabel(page, pages) – свій лічильник замість «Аркуш N з M» або null; на повернення помилок не діє.
// stories: { story, heard } уроку – аркуш, де всі завдання з однієї історії, показуємо зв'язним текстом.
// silent – тест: відповідь лише записується, без оцінки, пояснень і правильного варіанта; є «Не знаю».
export function sheetView(app, {
  key, field, tasks, size = 4, retry = true, oneSheet = false, silent = false, lexicon = new Set(),
  finish = state => state, onDone = () => {}, onChange = () => {}, heading = null, tip = () => null, lineOf = () => null, grammar = null,
  store = lessonStore(key, field), pageLabel = () => null, stories = null,
}) {
  const ids = tasks.map(t => t.id);
  const byId = new Map(tasks.map(t => [t.id, t]));
  const perSheet = oneSheet ? ids.length : size;
  const blank = () => blankDraft(ids, perSheet, retry);
  const read = () => fitDraft(validDraft(store.read(app.state), ids), perSheet);
  let draft = read() ?? blank();
  // Прогін, який бачив цей екран. Інша вкладка могла записати новіший: тоді беремо його, а не затираємо.
  const fresh = runOf(blank());
  let seenRun = runOf(draft);
  const isDone = d => (oneSheet ? sheetSettled(d) || d.run.done : d.run.done);

  const count = h('p', { class: 'run-count' });
  let lastKey = null;
  // Коли фокус востаннє поставив скрипт; null – далі людина пішла сама через Tab. Новий аркуш теж відкривають Enter.
  let movedAt = performance.now();
  const tooSoon = event => movedAt !== null && event.timeStamp - movedAt < ENTER_REST
    && event.target.tagName.toUpperCase() === 'BUTTON' && !event.target.classList.contains('run-next');
  const out = h('div', {
    onkeydown: event => {
      // Затиснутий Enter: після кожної відповіді фокус іде далі, і він вибирав би варіанти сам.
      if (event.key === 'Enter' && (event.repeat || tooSoon(event))) event.preventDefault();
      lastKey = event.timeStamp;
    },
    onkeyup: event => { if (event.key === 'Tab') movedAt = null; },
  });

  // Фокус пішов з поля, де людина ще пише. Решта набраного не має ні відповідати на інше завдання, ні гортати сторінку.
  // Клік, Tab чи перехід в інше поле – людина вже бачить, де вона: далі клавіші діють. host – новий екран, якщо аркуша вже немає.
  function dropRest(host = null) {
    if (lastKey === null) return;
    const start = lastKey;
    let last = lastKey;
    const { body } = document;
    const stop = () => {
      body.removeEventListener('keydown', drop, true);
      body.removeEventListener('pointerdown', stop, true);
      body.removeEventListener('focusin', moved, true);
    };
    const moved = event => { if (out.contains(event.target)) stop(); };
    const drop = event => {
      if (event.key === 'Tab' || event.timeStamp - last >= TYPING_PAUSE || event.timeStamp - start >= TYPING_LIMIT) {
        stop();
        return;
      }
      last = event.timeStamp;
      if (event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key.length !== 1 || status.textContent === LEFT_OUT) return;
      if (!news.isConnected) host?.prepend?.(news, status);
      fill(news, LEFT_OUT);
      status.textContent = LEFT_OUT;
    };
    body.addEventListener('keydown', drop, true);
    body.addEventListener('pointerdown', stop, true);
    body.addEventListener('focusin', moved, true);
  }
  const status = h('p', { class: 'sr', role: 'status' });
  const news = h('p', { class: 'run-news', 'aria-hidden': 'true' });
  const root = h('div', { class: 'run' }, count, out, news, status);

  // Інша вкладка змінила прогін: беремо збережене. Введене лишаємо лише там, де завдання ще відкрите.
  // true – було що брати, екран перемальовано, дію треба повторити.
  function adopt(typed) {
    const stored = read();
    if ((stored ? runOf(stored) : fresh) === seenRun) return false;
    if (!stored) {
      // Чернетку там прибрали: тут нічого не починаємо наново, щоб не записати результат удруге.
      fill(out);
      fill(news, OTHER_TAB);
      status.textContent = OTHER_TAB;
      toTitle();
      dropRest();
      return true;
    }
    const keep = Object.entries(typed).filter(([id]) => sheet(stored.run).includes(id) && !isSettled(entry(stored.run, id)));
    const wasDone = isDone(draft);
    draft = { ...stored, typed: { ...stored.typed, ...Object.fromEntries(keep) }, notes: {} };
    seenRun = runOf(draft);
    const focused = document.activeElement;
    const typingIn = keep.find(([id]) => focused && out.querySelector(`[data-task="${id}"] input`) === focused)?.[0];
    draw();
    status.textContent = OTHER_TAB;
    fill(news, OTHER_TAB);
    onChange(draft);
    // Аркуш закрито там: тут його не відкриваємо й не записуємо вдруге, лише йдемо далі.
    // Фокус на заголовок, а не на кнопку: людина ще може дописувати, і Enter натиснув би її.
    if (!wasDone && isDone(draft)) {
      const around = [];
      for (let el = root.parentNode; el; el = el.parentNode) around.push(el);
      onDone(draft.run);
      toTitle();
      dropRest(around.find(el => el.isConnected));
    } else if (typingIn) controlOf(typingIn)?.focus();
    else {
      focusNext();
      dropRest();
    }
    return true;
  }

  const toTitle = () => document.body.querySelector('h1')?.focus();

  // false – інша вкладка встигла раніше, екран уже перемальовано.
  function save(next) {
    if (adopt(next.typed)) return false;
    const closing = !isDone(draft) && isDone(next);
    let state = store.write(app.state, next);
    if (closing) state = finish(state, next.run);
    if (app.update(state, { render: false }) === 'stale') return false;
    draft = next;
    seenRun = runOf(next);
    onChange(next);
    if (closing) {
      draw();
      onDone(next.run);
    }
    return true;
  }

  const current = () => sheet(draft.run);
  // Крок ланцюжка чекає на попередній. Поверненій помилці попередній не потрібен: «Було» в ній своє.
  const locked = id => {
    const task = byId.get(id);
    return task.type === 'change' && task.uk === undefined && !draft.run.back && !isSettled(entry(draft.run, ids[ids.indexOf(id) - 1]));
  };
  const open = id => !locked(id) && !isSettled(entry(draft.run, id));
  // Порівняння зі зразком чекає на «Так само» чи «Помилка»: туди й фокус.
  const controlOf = id => out.querySelector(`[data-task="${id}"] .is-note button`)
    ?? out.querySelector(`[data-task="${id}"] input:not([readonly]), [data-task="${id}"] .option:not([disabled])`);

  // Після перевірки: туди, де ще треба щось зробити.
  function focusNext(first = []) {
    const target = [...first, ...current()].find(id => open(id) && controlOf(id));
    const el = target ? controlOf(target) : out.querySelector('.run-next');
    el?.focus();
    movedAt = performance.now();
    // Відповідь на другу спробу зазвичай пишуть заново: виділений текст замінюється першою ж літерою.
    if (el?.tagName === 'INPUT') el.select();
  }

  function onInput(id, text) {
    const next = { ...draft, typed: { ...draft.typed, [id]: text } };
    if (draft.notes[id]) next.notes = Object.fromEntries(Object.entries(draft.notes).filter(([k]) => k !== id));
    out.querySelector(`[data-task="${id}"] .is-note`)?.remove();
    out.querySelector(`[data-task="${id}"] .same`)?.remove();
    save(next);
  }

  // fix, у якому ще нічого не писали.
  const untouched = id => byId.get(id).type === 'fix' && draft.typed[id] === undefined && !entry(draft.run, id);

  // Enter у полі. Незаймане fix він ніколи не рахує: фокус туди міг поставити скрипт після попередньої відповіді.
  // У тихому аркуші спроба одна, тож сусіднє недописане поле він не забирає.
  function enter(id) {
    if (!untouched(id)) {
      checkAll({ only: id });
      return;
    }
    draft = { ...draft, notes: { ...draft.notes, [id]: { kind: 'untouched' } } };
    draw();
    status.textContent = UNTOUCHED;
    controlOf(id)?.focus();
  }

  // button – натиснуто кнопку, а не Enter; only – лише це завдання.
  function checkAll({ button = false, only = null } = {}) {
    let next = draft;
    const said = [];
    // Незаймане fix – відповідь, лише коли натиснуто кнопку й більше перевіряти нічого.
    // Інакше перевірка сусіднього завдання чи порожнього поля забирала б у нього спробу.
    const asIs = [];
    let empty = false;
    const answer = (id, text) => {
      const result = answerDraft(next, byId.get(id), text, lexicon, { asIs: true });
      next = result.draft;
      if (result.verdict === 'empty') empty = true;
      else said.push(id);
    };
    for (const id of current()) {
      const task = byId.get(id);
      if (task.type === 'choose' || !open(id) || (only && id !== only)) continue;
      const text = next.typed[id] ?? entry(next.run, id)?.text ?? startText(task);
      if (untouched(id)) asIs.push(id);
      else answer(id, text);
    }
    if (button && !said.length && !empty) for (const id of asIs) answer(id, startText(byId.get(id)));
    if (!said.length) {
      status.textContent = 'Спершу впиши відповідь.';
      fill(note, 'Спершу впиши відповідь.');
      return;
    }
    if (!save(next)) return;
    announce(said);
    if (isDone(draft)) return;
    draw();
    focusNext(said);
  }

  function announce(said) {
    const kind = storyNow();
    if (kind) {
      const { list, entries } = storyParts();
      status.textContent = [said.some(id => draft.notes[id]?.kind === 'layout') && 'Схоже, українська розкладка.', ...(storyResult(kind, list, entries, draft.typed, draft.notes) ?? [])].filter(Boolean).join(' ');
      return;
    }
    status.textContent = said.map(id => {
      const e = entry(draft.run, id);
      const kind = draft.notes[id]?.kind ?? e?.last;
      if (silent) return `Завдання ${ids.indexOf(id) + 1}: ${SILENT[kind] ?? 'записано'}.`;
      return `Завдання ${ids.indexOf(id) + 1}: ${kind === 'wrong' && e.shown ? 'не так' : SAID[kind] ?? ''}.`;
    }).join(' ');
  }

  function choose(id, option) {
    const { draft: next, verdict } = answerDraft(draft, byId.get(id), option, lexicon);
    if (verdict === 'empty') return;
    if (!save(next)) return;
    announce([id]);
    if (isDone(draft)) return;
    draw();
    focusNext([id]);
  }

  // «Не знаю» у тесті: чесна відповідь замість вгадування.
  function giveUp(id) {
    const { [id]: _gone, ...typed } = draft.typed;
    if (!save({ ...draft, typed, run: submit(draft.run, id, { verdict: 'wrong', text: '' }) })) return;
    announce([id]);
    if (isDone(draft)) return;
    draw();
    focusNext([id]);
  }

  // Історія на слух: один запис на всі пропуски.
  const heard = tasks.filter(t => t.type === 'heard');
  const sound = stories?.heard && heard.length ? { voice: stories.heard.voice, text: heardText(heard) } : null;
  let soundRow = null; // кнопки одні на аркуш: перемальовування не має зупиняти запис
  // Вид історії на поточному аркуші; null – звичайні завдання або повернення помилок.
  const storyNow = () => (stories && !draft.run.back ? isStory(current().map(id => byId.get(id))) : null);

  // Запису немає: завдання закрито й позначено, тож ні в правило, ні в «На слух» воно не йде.
  function skip(list) {
    const left = list.filter(id => !isSettled(entry(draft.run, id)));
    const flagged = left.reduce((state, id) => flagTask(state, { taskId: id, text: '' }, app.today()), app.state);
    if (app.update(flagged, { render: false }) === 'stale') return;
    const run = left.reduce((r, id) => submit(r, id, { verdict: 'wrong', text: '', self: true, skipped: true }), draft.run);
    if (!save({ ...draft, run })) return;
    if (isDone(draft)) return;
    draw();
    focusNext(left);
  }

  function self(id, same) {
    if (!save(selfDraft(draft, byId.get(id), same))) return;
    announce([id]);
    if (isDone(draft)) return;
    draw();
    focusNext([id]);
  }

  function flag(id, on) {
    const text = draft.typed[id] ?? entry(draft.run, id)?.text ?? '';
    const state = on ? flagTask(app.state, { taskId: id, text }, app.today()) : unflagTask(app.state, id);
    if (app.update(state, { render: false }) === 'stale') return;
    draw();
    out.querySelector(`[data-task="${id}"] .flag button`)?.focus();
  }

  function next() {
    const run = turn(draft.run);
    if (run === draft.run) return;
    app.player?.stop();
    if (!save({ run, typed: {}, notes: {} })) return;
    if (run.done) return;
    draw();
    root.scrollIntoView?.({ block: 'start' });
    focusNext();
  }

  const note = h('p', { class: 'note', 'aria-hidden': 'true' });

  const views = new Map(); // id → завдання на екрані

  // Лінії часу поточного аркуша: id → лінія.
  function linesNow() {
    const { run } = draft;
    const lines = new Map();
    // Одна спроба: лінію часу показуємо, коли перевірено весь аркуш, інакше вона підказує решту.
    if (!run.retry && !canTurn(run)) return lines;
    const drawn = new Set();
    for (const id of current()) {
      const task = byId.get(id);
      const e = entry(run, id);
      // Одна на тему: під першою правильною відповіддю аркуша, інакше той самий малюнок стояв би під кожною.
      if (drawn.has(task.topic) || !isSettled(e) || e.last === 'wrong') continue;
      const line = lineOf(task);
      if (!line) continue;
      drawn.add(task.topic);
      lines.set(id, line);
    }
    return lines;
  }

  // Після перезавантаження аркуш малюється раніше, ніж приходить довідник: домальовуємо лінії, не чіпаючи полів і фокуса.
  function addLines() {
    for (const [id, line] of linesNow()) {
      const verdict = views.get(id)?.querySelector('.verdict');
      const box = verdict && !verdict.querySelector('.task-line') && lineBox(line);
      if (box) verdict.append(box);
    }
  }

  // Завдання поточного аркуша та їхні записи: для історії.
  function storyParts() {
    const list = current().map(id => byId.get(id));
    return { list, entries: new Map(list.map(t => [t.id, entry(draft.run, t.id)])) };
  }

  function drawStory(kind, flagged, lines) {
    const { list, entries } = storyParts();
    if (kind === 'heard') {
      soundRow ??= h('div', null, listenRow(sound, app.player, false, () => skip(list.map(t => t.id))));
      if (canTurn(draft.run)) soundRow.querySelector('.task-missing')?.remove();
    }
    return storyView({
      kind, tasks: list, meta: stories[kind], entries, typed: draft.typed, notes: draft.notes, lexicon, flagged,
      sound: kind === 'heard' ? soundRow : null, line: [...lines.values()][0] ?? null,
      onInput, onEnter: () => checkAll({ button: true }), onFlag: flag,
    });
  }

  function draw() {
    const { run } = draft;
    fill(note);
    fill(news);
    if (run.done) {
      fill(count);
      fill(out);
      return;
    }
    const pages = Math.ceil((run.back ? run.backIds : run.ids).length / run.size);
    fill(count, run.back ? 'Ще раз ті, де була помилка' : !oneSheet && pages > 1 ? pageLabel(run.page, pages) ?? `Аркуш ${run.page + 1} з ${pages}` : null);
    const flagged = new Set(app.state.flags.map(f => f.taskId));
    const lines = linesNow();
    views.clear();
    const kind = storyNow();
    const items = [];
    let group = null;
    for (const id of kind ? [] : current()) {
      const task = byId.get(id);
      const title = heading?.(task) ?? null;
      if (title && title !== group) items.push(h('li', { class: 'task-group' }, h('h2', null, mixed(title)), tip(task) && h('p', { class: 'note' }, tip(task))));
      group = title;
      const number = run.back ? run.backIds.indexOf(id) + 1 : ids.indexOf(id) + 1;
      views.set(id, taskView(task, {
        entry: entry(run, id), text: draft.typed[id], note: draft.notes[id], number: oneSheet && ids.length === 1 ? null : number,
        flagged: flagged.has(id), lexicon, retry: run.retry, silent, line: lines.get(id), player: app.player, locked: locked(id),
        onInput: text => onInput(id, text), onEnter: () => enter(id), onCheck: () => checkAll({ button: true, only: id }), onAnswer: option => choose(id, option),
        onSelf: same => self(id, same), onGiveUp: () => giveUp(id), onSkip: () => skip([id]), sound: task.type === 'heard' ? sound : null, onFlag: on => flag(id, on),
      }));
      items.push(views.get(id));
    }
    // Кнопка під аркушем потрібна, коли полів кілька: одне перевіряє його власна. У тесті кнопок у полів немає.
    const typed = current().filter(id => open(id) && byId.get(id).type !== 'choose').length;
    const typing = silent || kind ? typed > 0 : typed > 1;
    const again = kind && hasRed(storyParts().list, storyParts().entries);
    const settled = canTurn(run);
    fill(out, h('form', { class: 'run-form', novalidate: true, onsubmit: event => { event.preventDefault(); checkAll({ button: true }); } },
      kind ? drawStory(kind, flagged, lines) : h('ol', { class: 'tasks' }, items),
      (typing || (settled && !oneSheet)) && h('div', { class: 'actions run-actions' },
        typing && h('button', { type: 'submit', class: 'btn btn-main' }, silent ? 'Записати' : again ? 'Перевірити ще раз' : kind ? 'Перевірити' : 'Перевірити все'),
        settled && !oneSheet && h('button', { type: 'button', class: 'btn btn-main run-next', onclick: next }, 'Далі'),
        note)));
  }

  draw();
  grammar?.then(addLines);
  return root;
}
