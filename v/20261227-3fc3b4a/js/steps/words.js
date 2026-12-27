// Крок «Слова теми»: 10 слів у реченнях, потім діалог із ними.
// Діалог спершу на слух: запитання видно одразу, текст – після третьої відповіді чи «Показати текст» (drafts.peek).
// Чернетка: { view: 'list' | 'dialogue', tries: { id: { text, result, also } } }; tries – слова, де натиснуто «Знаю».
// Кожна зміна рахується від збереженого стану, тож інша вкладка нічого не втрачає.
import { fill, h, mixed, onLeave } from '../dom.js';
import { isRepeat, programOf } from '../core/program.js';
import { saveDraft } from '../core/course.js';
import { addWord, gapOf, markKnown, markPhrases, takeBasic } from '../core/words.js';
import { firstResults } from '../core/practice.js';
import { recordAnswers } from '../core/rules.js';
import { canHear, dialogueView } from '../parts/dialogue.js';
import { sayButton } from '../parts/say.js';
import { readSheet, sheetSettled, sheetView } from '../parts/sheet.js';
import { answerOf, wordCard } from '../parts/word-card.js';

const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const OTHER_TAB = 'Це слово тим часом змінилося в іншій вкладці. Тут уже новіше.';

export function wordsStep(app, ctx, done) {
  const { key, data, week } = ctx;
  const words = (data.words ?? []).map(w => ({ ...w, week, kind: 'topic' }));
  const hasTalk = Boolean(data.dialogue?.lines?.length);
  // Що шукати в чужих реченнях: саму відповідь і вираз, як він стоїть у списку.
  const phrasesOf = word => [word.en, answerOf(word)];
  const NEXT_STEP = isRepeat(week) ? 'Далі: вправи' : 'Далі: перевірка';
  const root = h('div', { class: 'step step-words' });
  const news = h('p', { class: 'run-news', role: 'status', tabindex: '-1' });
  const body = h('div');
  root.append(news, body);

  const read = () => {
    const d = app.state.lessons[key]?.drafts?.words;
    return { view: hasTalk && (!words.length || d?.view === 'dialogue') ? 'dialogue' : 'list', tries: isObj(d?.tries) ? d.tries : {} };
  };
  const put = (state, change) => app.update(saveDraft(state, key, 'words', { ...read(), ...change }), { render: false }) !== 'stale';
  const putTry = (state, id, entry) => put(state, { tries: { ...read().tries, [id]: entry } });

  // Стан слова без набраного тексту: за ним видно, що інша вкладка встигла раніше.
  const stateOf = id => {
    const t = read().tries[id];
    return JSON.stringify([t ? [t.result ?? null, Boolean(t.also)] : null, app.state.known.includes(id)]);
  };

  const rows = new Map(); // id → { item, focus, seen, hidden }

  function behind(id) {
    if (stateOf(id) === rows.get(id).seen) return false;
    fillRow(id);
    cover();
    fill(news, OTHER_TAB);
    // Не на кнопку: людина ще може дописувати.
    news.focus();
    return true;
  }

  function tryCard(word, entry) {
    const { id } = word;
    const card = wordCard(word, {
      card: entry, hints: false, player: app.player,
      onText: text => {
        if (!behind(id)) putTry(app.state, id, { text });
      },
      onGrade: (result, text, { also = false } = {}) => {
        if (behind(id)) return false;
        // Знайоме – лише після правильно вписаного; інша форма, одрук і помилка – вчимо як нове.
        const state = result === 'clean' ? markKnown(app.state, id) : addWord(app.state, word, app.today());
        if (!putTry(state, id, { text, result, also })) return false;
        rows.get(id).seen = stateOf(id);
        fill(news);
        cover();
        return true;
      },
      about: c => (c.result === 'clean' ? 'Це слово ти знаєш, у повторення воно не піде.' : 'Вчитимеш як нове: повториться завтра.'),
    });
    return { content: card, focus: () => card.focusCard() };
  }

  function knowIt(word) {
    if (behind(word.id)) return;
    if (!putTry(app.state, word.id, { text: '' })) return;
    app.player?.stop();
    fill(news);
    fillRow(word.id);
    cover();
    rows.get(word.id).focus();
  }

  function plain(word) {
    const { before, answer, after } = gapOf(word.gap);
    const known = app.state.known.includes(word.id);
    const button = !known && h('button', { type: 'button', class: 'btn btn-quiet', 'aria-label': `Знаю: ${word.en}`, onclick: () => knowIt(word) }, 'Знаю');
    const title = h('p', { class: 'word-en', lang: 'en', tabindex: '-1' }, word.en);
    return {
      content: h('div', { class: 'word-plain' },
        h('div', null,
          title,
          h('p', { class: 'word-uk' }, mixed(word.uk)),
          h('p', { class: 'word-text', lang: 'en' }, h('span', null, before, h('mark', null, answer), after), app.player && sayButton(app.player, word.gap, 'f')),
          h('p', { class: 'word-gap-uk' }, mixed(word.gapUk))),
        known ? h('p', { class: 'word-known' }, 'Знаєш') : button),
      focus: () => (button || title).focus(),
    };
  }

  // Рядок, де видно відповідь на відкрите «Знаю», ховаємо до перевірки. Схований рядок сам нічого не ховає,
  // тож два рядки не сховають один одного.
  function cover() {
    const hidden = new Set();
    const phrases = [];
    for (const { word } of rows.values()) {
      const entry = read().tries[word.id];
      if (!entry || entry.result || hidden.has(word.id)) continue;
      phrases.push(...phrasesOf(word));
      for (const { word: other } of rows.values()) {
        const shows = [other.en, other.gap.replace(/[[\]]/g, '')].some(t => markPhrases(t, phrasesOf(word)).some(s => s.on));
        if (other.id !== word.id && shows) hidden.add(other.id);
      }
    }
    for (const [id, row] of rows) {
      if (row.hidden === hidden.has(id)) continue;
      row.hidden = hidden.has(id);
      fillRow(id);
    }
    // На першому малюванні крок ще не на сторінці: довідник шукаємо, коли він там стане.
    queueMicrotask(() => coverSide(phrases));
  }

  // Довідник праворуч теж може показувати відповідь («What do you do?»): такі рядки невидимі, місце лишається.
  // Правило в ньому завантажується окремо, тож стежимо, доки є що ховати.
  let blanks = [];
  let watch = null;
  function coverSide(phrases = []) {
    watch?.disconnect();
    watch = null;
    for (const el of blanks) el.style.visibility = '';
    const side = phrases.length ? root.closest?.('.desk')?.querySelector('.side') : null;
    blanks = side ? [...side.querySelectorAll('li, p, td')].filter(el => markPhrases(el.textContent, phrases).some(s => s.on)) : [];
    for (const el of blanks) el.style.visibility = 'hidden';
    if (!side) return;
    watch = new MutationObserver(() => coverSide(phrases));
    watch.observe(side, { childList: true, subtree: true });
  }
  onLeave(root, () => coverSide());

  const covered = () => ({
    content: h('p', { class: 'note' }, 'Сховано: тут стоїть відповідь на слово, яке ти зараз вписуєш. Відкриється після перевірки.'),
    focus: () => news.focus(),
  });

  function fillRow(id) {
    const row = rows.get(id);
    const entry = read().tries[id];
    const { content, focus } = row.hidden ? covered() : entry ? tryCard(row.word, entry) : plain(row.word);
    Object.assign(row, { focus, seen: stateOf(id) });
    fill(row.item, content);
  }

  // Зберігає вид; коли слова вже прочитано (learn), решта йде в повторення. false – інша вкладка записала раніше.
  function leave(view, learn) {
    let { state } = app;
    const { tries } = read();
    if (learn) for (const w of words) state = addWord(state, w, app.today());
    // «Знаю» без відповіді нічого не доводить: слово вже пішло в повторення, картку закриваємо.
    const settled = Object.fromEntries(Object.entries(tries).filter(([, t]) => t?.result));
    return put(state, { view, tries: learn ? settled : tries });
  }

  function open(view) {
    if (!leave(view, view === 'dialogue')) return;
    app.player?.stop();
    draw();
    root.scrollIntoView?.({ block: 'start' });
    heading.focus({ preventScroll: true });
  }

  function finish() {
    app.player?.stop();
    // У тиждень закріплення нових слів немає: добираємо базові, що чекають у черзі.
    const state = isRepeat(week) ? takeBasic(app.state, week, app.today()) : app.state;
    if (state !== app.state && app.update(state, { render: false }) === 'stale') return;
    done();
  }

  let heading = null;

  function list() {
    heading = h('h2', { class: 'step-sub', tabindex: '-1' }, 'Слова в реченнях');
    rows.clear();
    const items = words.map(word => {
      const item = h('li', { class: 'word-row', 'data-word': word.id });
      rows.set(word.id, { word, item, hidden: false });
      fillRow(word.id);
      return item;
    });
    cover();
    const go = text => h('button', { type: 'button', class: 'btn btn-main', onclick: () => (hasTalk ? open('dialogue') : leave('list', true) && finish()) }, text);
    if (!words.length) {
      return [
        h('p', { class: 'lead' }, 'У цьому уроці нових слів і діалогу немає.'),
        h('div', { class: 'actions step-actions' }, go(NEXT_STEP)),
      ];
    }
    return [
      heading,
      h('p', { class: 'lead' }, 'Прочитай кожне речення вголос. Уже знаєш слово? Натисни «Знаю» і впиши його: правильне в повторення не піде. Решта повториться завтра.'),
      h('ol', { class: 'word-rows' }, items),
      h('div', { class: 'actions step-actions' }, go(hasTalk ? 'До діалогу' : NEXT_STEP)),
    ];
  }

  function talk() {
    const { questions = [] } = data.dialogue;
    const voices = ctx.file?.voices;
    const hears = canHear(app, data.dialogue, voices);
    const drafts = app.state.lessons[key]?.drafts;
    const shown = questions.length
      ? Boolean(drafts?.peek) || sheetSettled(readSheet(app.state, key, 'listen', questions))
      : programOf(app.state).track !== 'next';
    const sheet = questions.length > 0 && sheetView(app, {
      key, field: 'listen', tasks: questions, retry: false, oneSheet: true,
      // Правил запитання не судять. Без запису людина читала текст: у результатах це теж «з текстом».
      finish: (state, run) => recordAnswers(hears ? state : saveDraft(state, key, 'peek', true), firstResults(run), app.today()),
      onDone: () => view.openText(),
    });
    const view = dialogueView(app, data.dialogue, voices, words.flatMap(phrasesOf), {
      open: shown, questions: sheet, onOpen: () => questions.length && app.update(saveDraft(app.state, key, 'peek', true), { render: false }),
    });
    heading = h('h2', { class: 'step-sub', tabindex: '-1' }, mixed(data.dialogue.title));
    return [
      heading,
      h('p', { class: 'lead' }, questions.length && !hears
        ? 'Запис не завантажився, тож прочитай діалог і дай відповіді. Потім прочитай репліки вголос.'
        : questions.length
          ? 'Прочитай запитання, послухай діалог, хоч і кілька разів, і дай відповіді. Потім відкриється текст: прочитай репліки вголос.'
          : 'Діалог зі словами уроку. Спершу зрозумій без перекладу, потім прочитай репліки вголос.'),
      view,
      h('div', { class: 'actions step-actions' },
        h('button', { type: 'button', class: 'btn btn-main', onclick: finish }, NEXT_STEP),
        words.length > 0 && h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => open('list') }, 'Назад до слів')),
    ];
  }

  function draw() {
    fill(news);
    coverSide();
    fill(body, read().view === 'dialogue' ? talk() : list());
  }

  draw();
  return root;
}
