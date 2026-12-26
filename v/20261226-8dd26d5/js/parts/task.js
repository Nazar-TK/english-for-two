// Одне завдання: вигляд і те, як відповідь змінює чернетку аркуша.
// Чернетка: { run, typed: { id: текст у полі }, notes: { id: { kind: 'layout' | 'same' | 'untouched' } | { kind: 'compare', text } } }.
// run – прогін із core/practice.js; typed і notes – те, чого прогін не знає, але має пережити перезавантаження.
import { h, mixed } from '../dom.js';
import { check, lexiconOf, normalize } from '../core/answers.js';
import { compareWith, gapSentence } from '../core/diff.js';
import { createRun, submit } from '../core/practice.js';
import { optionOrder } from '../core/order.js';
import { TENSE_TOPICS } from '../core/program.js';
import { SLOW, sayButton } from './say.js';
import { timeline } from './timeline.js';

const PASSING = new Set(['right', 'typo']);
const CYRILLIC = /\p{Script=Cyrillic}/u;

// Що робити, коли автор не дав ask.
const DEFAULT_ASK = {
  choose: 'Вибери варіант.',
  fill: 'Впиши пропущене.',
  fix: 'Виправ помилку й напиши речення правильно.',
  build: 'Склади речення з цих шматків.',
  translate: 'Переклади англійською.',
  dictate: 'Послухай і запиши.',
  change: 'Зміни речення.',
  story: 'Впиши пропущене.',
  hear: 'Послухай речення, тоді зміни його.',
  heard: 'Послухай історію і впиши пропущене.',
};

const lexicons = new WeakMap();
// Слова тижня для перевірки одруків; один раз на файл.
export function lexiconFor(file) {
  if (!file) return new Set();
  if (!lexicons.has(file)) lexicons.set(file, lexiconOf(file));
  return lexicons.get(file);
}

export const blankDraft = (ids, size, retry) => ({ run: createRun(ids, size, { retry }), typed: {}, notes: {} });

const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

// Чернетка з того самого списку завдань; інакше (вміст тижня змінився чи запис зіпсований) – null.
export function validDraft(draft, ids) {
  const run = draft?.run;
  if (!isObj(draft) || !isObj(run) || !Array.isArray(run.ids) || !isObj(run.entries) || !isObj(draft.typed) || !isObj(draft.notes)) return null;
  return run.ids.length === ids.length && run.ids.every((id, i) => id === ids[i]) ? draft : null;
}

// Чернетку почали з іншим розміром аркуша (стара вкладка): ті самі відповіді, сторінка – перша з незакритим завданням.
export function fitDraft(draft, size) {
  const run = draft?.run;
  if (!run || run.size === size) return draft;
  const [ids, entries] = run.back ? [run.backIds, run.backEntries] : [run.ids, run.entries];
  const open = ids.findIndex(id => !isSettled(entries[id]));
  return { ...draft, run: { ...run, size, page: Math.floor((open < 0 ? ids.length - 1 : open) / size) } };
}

const without = (obj, id) => Object.fromEntries(Object.entries(obj).filter(([k]) => k !== id));

// Завдання закрите: правильно або відповідь уже показано.
export const isSettled = e => Boolean(e && (PASSING.has(e.last) || e.shown));

// Текст у полі, поки людина нічого не вводила. У fix – саме речення з помилкою, щоб його виправити.
export const startText = task => (task.type === 'fix' ? task.text : '');
// У fix надіслано речення як є, з тією самою помилкою.
export const isUnchanged = (task, text) => task.type === 'fix' && normalize(text) === normalize(task.text);
const UNCHANGED = 'Тут є помилка.';
// Enter у fix, якого ще не чіпали: спроби не забираємо.
export const UNTOUCHED = 'Виправ речення й натисни Enter.';

// Лінія часу теми для завдання: лише в часах. topics – Map id → тема з grammar.json.
export const tenseLine = (topics, task) => (TENSE_TOPICS.has(task.topic) ? topics?.get(task.topic)?.timeline ?? null : null);

// Відповідь на завдання. → { draft, verdict }; verdict 'empty' | 'same' | 'layout' | 'compare' | 'right' | 'typo' | 'wrong'.
// Порожнє, розкладка, порівняння й той самий текст удруге спроби не витрачають.
// fix без змін: 'empty', а з asIs (людина справді надіслала речення як є) – помилка.
export function answerDraft(draft, task, text, lexicon, { asIs = false } = {}) {
  const { id } = task;
  const notes = without(draft.notes, id);
  const unchanged = isUnchanged(task, text);
  if (unchanged && !asIs) return { draft, verdict: 'empty' };
  const { verdict } = unchanged ? { verdict: 'wrong' } : check(task, text, lexicon);
  if (verdict === 'empty') return { draft, verdict };
  if (verdict === 'layout') return { draft: { ...draft, notes: { ...notes, [id]: { kind: 'layout' } } }, verdict };
  if (verdict === 'compare') return { draft: { ...draft, notes: { ...notes, [id]: { kind: 'compare', text } } }, verdict };
  const run = submit(draft.run, id, { verdict, text });
  if (run === draft.run) return { draft: { ...draft, notes: { ...notes, [id]: { kind: 'same' } } }, verdict: 'same' };
  return { draft: { ...draft, run, notes }, verdict };
}

// «Так само» чи «Помилка» після порівняння зі зразком.
export function selfDraft(draft, task, same) {
  const note = draft.notes[task.id];
  if (note?.kind !== 'compare') return draft;
  const run = submit(draft.run, task.id, { verdict: same ? 'right' : 'wrong', text: note.text, self: true });
  return { ...draft, run, notes: without(draft.notes, task.id) };
}

/* Вигляд */

const en = text => h('span', { lang: 'en' }, text);
const say = text => (CYRILLIC.test(text) ? mixed(text) : en(text));

// Речення з пропуском: ___ стає позначеним місцем, або полем, або вибраним словом.
export function withGap(text, gap) {
  const [before, ...rest] = text.split('___');
  if (!rest.length) return [text];
  return [before, gap, rest.join('___')];
}

// Лінія часу під поясненням; null, якщо її не намалювати.
export function lineBox(line) {
  const drawn = line && timeline(line);
  return drawn ? h('div', { class: 'task-line' }, drawn) : null;
}

// Речення зі словами, що відрізняються, у позначках.
const withMarks = parts => h('span', { lang: 'en' }, parts.map((p, i) => [i > 0 && ' ', p.on ? h('mark', null, p.text) : p.text]));
const list = (title, words) => words.length > 0 && h('p', null, title, en(words.join(', ')), '.');

// Своє речення поруч із найближчим зразком. Чи це помилка, вирішує людина.
function difference(task, text) {
  const { mine, right, missing, extra } = compareWith(text, task.answers);
  const same = word => other => other.toLowerCase() === word.toLowerCase();
  const moved = extra.filter(w => missing.some(same(w)));
  const rest = words => words.filter(w => !moved.some(same(w)));
  return [
    h('p', null, 'Твоє речення: ', withMarks(mine)),
    h('p', { class: 'sample' }, 'Зразок: ', withMarks(right)),
    list('Бракує: ', rest(missing)),
    list('Зайве або інше: ', rest(extra)),
    list('Не на своєму місці: ', moved),
  ];
}

// Диктант: після першої помилки – лише де саме не збіглося, пояснення підказало б решту.
function dictateVerdict(task, { entry, note, retry, line }, { verdict, typo, why }) {
  const right = PASSING.has(entry.last);
  if (!right && !entry.shown) {
    const { gapped, extra } = gapSentence(entry.text, task.say);
    return h('div', { class: 'verdict is-wrong' },
      h('p', null, h('strong', null, 'Ще ні')),
      gapped ? h('p', null, en(gapped)) : list('Зайве: ', extra),
      note?.kind === 'same' ? h('p', { class: 'same' }, 'Та сама відповідь. Послухай ще раз.') : h('p', null, 'Послухай ще раз і виправ.'));
  }
  return h('div', { class: `verdict ${right ? 'is-right' : 'is-wrong'}` },
    h('p', null, h('strong', null, right ? 'Правильно' : !entry.text ? 'Пропущено' : retry ? 'Ще ні' : 'Не так'), right && verdict === 'typo' && [', але перевір слово: ', en(typo.right)]),
    h('p', { class: 'right-answer' }, !right && 'Правильна відповідь: ', en(task.say)),
    h('p', null, mixed(task.uk)),
    h('p', null, mixed(why ?? task.why)),
    right && lineBox(line));
}

// Пропуск в історії на слух: після першої помилки пояснення видало б відповідь.
const heardAgain = note => h('div', { class: 'verdict is-wrong' },
  h('p', null, h('strong', null, 'Ще ні')),
  h('p', { class: note?.kind === 'same' ? 'same' : null }, note?.kind === 'same' ? 'Та сама відповідь. Послухай ще раз.' : 'Послухай ще раз і виправ.'));

export const LAYOUT_HINT = 'Схоже, увімкнено українську розкладку. Перемкни на англійську й перевір ще раз. Спробу не витрачено.';

// «Тут щось не так» або «Зняти позначку».
export const flagRow = (flagged, onFlag) => h('div', { class: 'flag' }, flagged
  ? [h('span', null, 'Позначено: тут щось не так. '), h('button', { type: 'button', class: 'link', onclick: () => onFlag(false) }, 'Зняти позначку')]
  : h('button', { type: 'button', class: 'link', onclick: () => onFlag(true) }, 'Тут щось не так'));

function verdictView(task, { entry, note, lexicon, onSelf, retry, silent, line }) {
  if (note?.kind === 'layout') {
    return h('div', { class: 'verdict is-hint is-note' },
      h('p', null, LAYOUT_HINT));
  }
  if (note?.kind === 'untouched') {
    return h('div', { class: 'verdict is-hint is-note' }, h('p', null, UNTOUCHED));
  }
  if (note?.kind === 'compare') {
    return h('div', { class: 'verdict is-compare is-note' },
      h('p', null, 'Такого варіанта немає в списку, тож порівняй зі зразком.'),
      difference(task, note.text),
      h('p', null, 'Твоя відповідь означає те саме й без помилок?'),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => onSelf(true) }, 'Так само'),
        h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => onSelf(false) }, 'Помилка')));
  }
  if (!entry) return null;
  if (silent) return h('p', { class: 'task-said' }, entry.text ? 'Записано' : 'Записано: не знаю');
  const unchanged = entry.last === 'wrong' && isUnchanged(task, entry.text);
  const result = unchanged ? { verdict: 'wrong', why: `${UNCHANGED} ${entry.shown ? task.why : 'Знайди її й виправ речення.'}` } : check(task, entry.text, lexicon);
  if (task.type === 'dictate') return dictateVerdict(task, { entry, note, retry, line }, result);
  if (task.type === 'heard' && !isSettled(entry)) return heardAgain(note);
  const self = result.verdict === 'compare';
  const sample = self ? compareWith(entry.text, task.answers).sample : task.said ?? task.answers[0]; // said – як звучало в історії
  const why = h('p', null, mixed(result.why ?? task.why));
  if (PASSING.has(entry.last)) {
    return h('div', { class: 'verdict is-right' },
      result.verdict === 'typo'
        ? h('p', null, h('strong', null, 'Правильно, але перевір слово: ', en(result.typo.right)))
        : h('p', null, h('strong', null, 'Правильно')),
      self && h('p', null, 'Зразок: ', en(sample)),
      why,
      lineBox(line));
  }
  return h('div', { class: 'verdict is-wrong' },
    // Одна спроба: «Ще ні» обіцяло б другу.
    h('p', null, h('strong', null, self ? 'Помилка' : !entry.text ? 'Пропущено' : retry ? 'Ще ні' : 'Не так')),
    why,
    entry.shown
      ? h('p', { class: 'right-answer' }, self ? 'Зразок: ' : 'Правильна відповідь: ', say(sample))
      : h('p', null, 'Спробуй ще раз.'),
    note?.kind === 'same' && !entry.shown && h('p', { class: 'same' }, 'Та сама відповідь. Подивись на пояснення вище.'));
}

// Кнопки запису: sound – { voice, text }. Немає запису – завдання не зробити: кажемо, як його пропустити.
export function listenRow(sound, player, settled, onSkip) {
  const missing = () => h('div', { class: 'task-missing' },
    h('p', { class: 'note' }, 'Запис не завантажився. Онови сторінку або пропусти завдання: воно не рахуватиметься.'),
    h('p', null, h('button', { type: 'button', class: 'btn btn-quiet', onclick: onSkip }, 'Пропустити')));
  if (!sound || !player?.has(sound.voice, sound.text)) return !settled && missing();
  // Файл є у списку, але сам не завантажився: той самий вихід, щойно це видно.
  let offer = null;
  const onTrouble = () => {
    if (settled || offer) return;
    offer = missing();
    row.after(offer);
  };
  const say = look => sayButton(player, sound.text, sound.voice, { visible: true, onTrouble, ...look });
  const row = h('div', { class: 'actions task-listen' }, say(), say({ rate: SLOW, label: 'Повільніше' }));
  return row;
}

function body(task, { entry, value, settled, silent, number, player, sound, onInput, onAnswer, onEnter, onSkip }) {
  const label = `Відповідь до завдання ${number ?? ''}`.trim();
  const input = () => h('input', {
    type: 'text', class: 'answer', lang: 'en', value, readonly: settled, autocomplete: 'off', autocapitalize: 'off',
    spellcheck: 'false', 'aria-label': label, 'aria-invalid': !settled && entry?.last === 'wrong' ? 'true' : null,
    oninput: event => onInput(event.target.value),
    onkeydown: event => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      if (!event.repeat) onEnter();
    },
    // У fix поле починається з речення з помилкою: виділяємо його, щоб можна було й переписати, й виправити.
    onfocus: event => { if (!settled && task.type === 'fix' && event.target.value === task.text) event.target.select?.(); },
  });
  if (task.type === 'choose') {
    const right = settled && !silent && PASSING.has(entry?.last);
    const shownGap = h('span', { class: right ? 'gap is-filled' : 'gap' }, right || (silent && entry?.text) ? entry.text : h('span', { class: 'sr' }, 'пропуск'));
    return [
      // Запитання до діалогу тексту не має: воно саме в ask.
      task.text && h('p', { class: 'task-text', lang: CYRILLIC.test(task.text) ? null : 'en' }, withGap(task.text, shownGap)),
      h('div', { class: 'options', role: 'group', 'aria-label': `Варіанти до завдання ${number ?? ''}`.trim() },
        optionOrder(task.id, task.options).map(option => {
          const chosen = entry?.text === option;
          const mark = silent ? (chosen && 'is-said') : (settled && option === task.answers[0]) ? 'is-right' : chosen && entry?.last === 'wrong' ? 'is-wrong' : null;
          return h('button', {
            type: 'button', class: ['option', mark].filter(Boolean).join(' '), lang: CYRILLIC.test(option) ? null : 'en',
            'aria-pressed': chosen ? 'true' : 'false', disabled: settled, onclick: () => onAnswer(option),
          }, option);
        })),
    ];
  }
  if (['fill', 'story', 'heard'].includes(task.type)) {
    return [
      task.type === 'heard' && listenRow(sound, player, settled, onSkip),
      h('p', { class: 'task-text', lang: 'en' }, withGap(task.text, input()),
        task.hint && h('span', { class: 'hint' }, ` (${task.hint})`)),
    ];
  }
  if (task.type === 'change') {
    return [
      h('p', { class: 'task-from' }, 'Було: ', en(task.from)),
      task.uk && h('p', { class: 'task-from-uk' }, mixed(task.uk)),
      h('p', { class: 'task-text' }, mixed(task.do)),
      input(),
    ];
  }
  if (task.type === 'hear') {
    return [
      listenRow({ voice: task.voice, text: task.say }, player, settled, onSkip),
      h('p', { class: 'task-text' }, mixed(task.do)),
      input(),
    ];
  }
  if (task.type === 'build') {
    return [
      h('ul', { class: 'parts', lang: 'en', 'aria-label': 'Шматки речення' }, task.parts.map(p => h('li', null, p))),
      input(),
    ];
  }
  if (task.type === 'translate') return [h('p', { class: 'task-text' }, mixed(task.uk)), input()];
  if (task.type === 'dictate') {
    return [
      listenRow({ voice: task.voice, text: task.say }, player, settled, onSkip),
      task.names && h('p', { class: 'note' }, 'Ім\'я чи назва: ', en(task.names.join(', '))),
      input(),
    ];
  }
  return [h('p', { class: 'task-text', lang: 'en' }, task.text), input()];
}

// Завдання на аркуші. entry – з practice.entry(); text – введене в поле; note – підказка, що спроби не витратила.
// onInput(text), onEnter() – Enter у полі, onAnswer(text) – вибір варіанта, onSelf(same), onFlag(on).
// silent – тест: без оцінки й пояснень, onGiveUp – «Не знаю».
// player – програвач; sound – { voice, text }, запис усієї історії для heard; locked – крок ланцюжка, що чекає на попередній. onSkip – «Пропустити», коли запису немає. retry – чи буде друга спроба; line – лінія часу під правильною відповіддю (null – без неї).
export function taskView(task, { entry = null, text, note = null, number = null, flagged = false, lexicon = new Set(), retry = true, silent = false, line = null, player = null, sound = null, locked = false, onInput = () => {}, onEnter = () => {}, onCheck = null, onAnswer = () => {}, onSelf = () => {}, onGiveUp = () => {}, onSkip = () => {}, onFlag = () => {}, readOnly = false } = {}) {
  const num = number !== null && h('span', { class: 'task-num', 'aria-hidden': 'true' }, String(number));
  if (locked) return h('li', { class: 'task is-locked', 'data-task': task.id }, num, h('p', { class: 'note' }, 'Відкриється після попереднього кроку'));
  // readOnly – перегляд пройденого: лише показати, нічого не дати змінити.
  const settled = readOnly || isSettled(entry);
  const state = readOnly && !entry ? 'is-empty' : settled && silent ? 'is-said' : settled ? (PASSING.has(entry.last) ? 'is-right' : 'is-wrong') : 'is-open';
  const value = text ?? entry?.text ?? startText(task);
  return h('li', { class: `task ${state}${!settled && entry?.last === 'wrong' ? ' is-retry' : ''}`, 'data-task': task.id },
    h('div', { class: 'task-head' },
      num,
      h('p', { class: task.type === 'choose' && !task.text ? 'task-ask is-main' : 'task-ask' }, mixed(task.ask ?? DEFAULT_ASK[task.type] ?? ''))),
    h('div', { class: 'task-body' }, body(task, { entry, value, settled, silent, number, player, sound, onInput, onAnswer, onEnter, onSkip })),
    // Своя перевірка в кожного поля: не треба заповнювати весь аркуш, щоб дізнатися про одне речення.
    readOnly && !entry && h('p', { class: 'note' }, 'Без відповіді'),
    onCheck && !settled && !silent && task.type !== 'choose' && h('p', { class: 'task-check' },
      h('button', { type: 'button', class: 'btn btn-quiet', 'aria-label': `Перевірити завдання ${number ?? ''}`.trim(), onclick: onCheck }, 'Перевірити')),
    verdictView(task, { entry, note, lexicon, onSelf, retry, silent, line }),
    task.type === 'hear' && settled && entry && h('p', { class: 'task-heard' }, 'У записі: ', en(task.say)),
    silent && !settled && h('p', { class: 'task-skip' }, h('button', { type: 'button', class: 'link', onclick: onGiveUp }, 'Не знаю')),
    !readOnly && flagRow(flagged, onFlag));
}
