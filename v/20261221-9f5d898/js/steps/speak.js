// Крок «Скажи вголос»: відповідь уголос, потім зразок і два питання до себе. На оцінку не впливає.
// Чернетка: { at: номер питання, open: чи відкрито зразок }. Запис живе лише в цій сторінці: ні в прогрес, ні в мережу.
import { fill, h, mixed, onLeave } from '../dom.js';
import { saveDraft } from '../core/course.js';
import { programOf } from '../core/program.js';
import { speakPrompt } from '../core/prompts.js';
import { claudeTask } from '../parts/claude-task.js';
import { phraseForm } from '../parts/phrase-form.js';
import { canRecord, createRecorder } from '../device/recorder.js';
import { sayButton } from '../parts/say.js';
import { enterGuard } from '../parts/word-card.js';

const OTHER_TAB = 'Цей крок тим часом змінився в іншій вкладці. Тут уже новіше.';

// Необов'язковий запис однієї відповіді. stop() – зупинити, якщо пише; close() – прибрати все.
function voiceNote(app) {
  const root = h('div', { class: 'voice' });
  let phase = 'idle'; // idle | asking | on | saving | done | failed
  let recorder = null;
  let url = null;
  let audio = null;
  let closed = false;

  // keep – лишити фокус тут: кнопка під ним щойно зникла.
  function set(next) {
    const keep = root.contains(document.activeElement);
    phase = next;
    draw();
    if (keep) (root.querySelector('button') ?? root.querySelector('audio') ?? root.querySelector('p'))?.focus();
  }

  async function start() {
    app.player?.stop();
    recorder = createRecorder({ onEnd: () => { stop(); } });
    const mine = recorder;
    set('asking');
    const result = await mine.start();
    if (closed || recorder !== mine || phase !== 'asking') return;
    set(result === 'recording' ? 'on' : 'failed');
  }

  async function stop() {
    if (phase === 'asking') {
      recorder.cancel();
      recorder = null;
      set('idle');
      return;
    }
    if (phase !== 'on') return;
    set('saving');
    const { blob } = await recorder.stop();
    if (closed) return;
    if (!blob.size) {
      set('idle');
      return;
    }
    url = URL.createObjectURL(blob);
    audio = h('audio', { controls: true, src: url, 'aria-label': 'Твій запис', onplay: () => app.player?.stop() });
    set('done');
  }

  function close() {
    closed = true;
    recorder?.cancel();
    audio?.pause?.();
    if (url) URL.revokeObjectURL(url);
    url = null;
  }

  function draw() {
    const note = text => h('p', { class: 'note', role: 'status', tabindex: '-1' }, text);
    const button = (text, onclick) => h('button', { type: 'button', class: 'btn btn-quiet', onclick }, text);
    if (phase === 'done') fill(root, h('p', { class: 'note' }, 'Твій запис. Він зникне, щойно перейдеш далі.'), audio);
    else if (phase === 'failed') fill(root, button('Спробувати ще раз', start), note('Мікрофон недоступний. Запис не обов\'язковий: скажи відповідь уголос і відкрий зразок.'));
    else if (phase === 'asking') fill(root, button('Не записувати', stop), note('Дозволь мікрофон у вікні браузера.'));
    else if (phase === 'on') fill(root, button('Зупинити запис', stop), note('Запис іде. Говори.'));
    else if (phase === 'saving') fill(root, note('Ще мить…'));
    else fill(root, button('Записати себе', start), h('p', { class: 'note' }, 'За бажанням, щоб послухати себе. Запис нікуди не йде з цієї сторінки.'));
  }

  draw();
  // Замовкнути, бо звучатиме зразок: запис зупиняється й лишається на сторінці.
  const hush = () => {
    audio?.pause?.();
    stop();
  };
  return { root, stop, close, hush };
}

export function speakStep(app, ctx, done) {
  const { key, data } = ctx;
  const items = data.speak;
  const root = h('div', { class: 'step step-speak', onkeydown: enterGuard().onkeydown });
  const news = h('p', { class: 'run-news', role: 'status' });
  const body = h('div');
  // Розбір з Claude – за бажанням: зразок і самоперевірка лишаються, урок проходиться й без нього.
  const { track, topicTitle } = programOf(app.state);
  const prompt = speakPrompt({ track, topic: (data.topic && topicTitle(data.topic)) ?? data.title ?? '', questions: items });
  const claude = h('section', { class: 'speak-claude' },
    claudeTask(prompt, 'Розібрати з Claude', 'За бажанням: скопіюй завдання, встав у Claude й відповідай голосом. Claude повторить, що почув, і назве помилки. Виправлені речення додай нижче як свої фрази.'),
    phraseForm(app));
  root.append(news, body, claude);

  const read = () => {
    const d = app.state.lessons[key]?.drafts?.speak;
    const at = Number.isInteger(d?.at) ? Math.min(Math.max(d.at, 0), items.length - 1) : 0;
    return { at, open: d?.open === true };
  };
  let shown = read();
  let voice = null;
  let drawnAt = null;
  let target = null;
  onLeave(root, () => voice?.close());

  function move(next, also = () => {}) {
    const now = read();
    const behind = now.at !== shown.at || now.open !== shown.open;
    if (!behind && app.update(saveDraft(app.state, key, 'speak', next), { render: false }) === 'stale') return;
    if (!behind) also();
    app.player?.stop();
    shown = behind ? now : next;
    draw();
    fill(news, behind && OTHER_TAB);
    target?.focus();
  }

  function draw() {
    const { at, open } = shown;
    const item = items[at];
    const last = at === items.length - 1;
    // Запис належить питанню: відкритий зразок його не прибирає, наступне питання – прибирає.
    if (drawnAt !== at) {
      voice?.close();
      voice = canRecord() ? voiceNote(app) : null;
      drawnAt = at;
    }
    const story = Boolean(item.points);
    const question = h('h2', story ? { tabindex: '-1' } : { class: 'speak-q', lang: 'en', tabindex: '-1' }, story ? 'Розповідь на 1–2 хвилини' : item.q);
    const sample = open && h('h3', { tabindex: '-1' }, 'Зразок');
    target = sample || question;
    const say = open && app.player && sayButton(app.player, item.sample, 'f');
    if (say) say.addEventListener('click', () => voice?.hush());
    fill(body,
      h('p', { class: 'lead' }, story
        ? 'Розкажи зв\'язно, про себе й уголос. План – лише опора: порядок можна змінити. Потім відкрий зразок і порівняй. Оцінки тут немає.'
        : 'Відповідай про себе, вголос і один раз: 2–4 речення. Потім відкрий зразок і порівняй. Оцінки тут немає.'),
      h('p', { class: 'run-count' }, `Питання ${at + 1} з ${items.length}`),
      question,
      story && [h('p', { class: 'speak-q', lang: 'en' }, item.q), h('ul', { class: 'speak-points' }, item.points.map(p => h('li', null, mixed(p))))],
      voice?.root,
      open ? [
        h('section', { class: 'speak-sample' },
          sample,
          h('p', { class: 'sample', lang: 'en' }, item.sample),
          say),
        h('section', { class: 'speak-self' },
          h('h3', null, 'Перевір свою відповідь'),
          h('ul', null, item.self.map(q => h('li', null, mixed(q)))),
          h('p', null, 'Щось не так? Скажи це речення ще раз, уже правильно.')),
        h('div', { class: 'actions step-actions' },
          h('button', { type: 'button', class: 'btn btn-main', onclick: () => (last ? done() : move({ at: at + 1, open: false })) }, last ? 'Закінчити урок' : 'Наступне питання')),
      ] : h('div', { class: 'actions step-actions' },
        h('button', { type: 'button', class: 'btn btn-main', onclick: () => move({ at, open: true }, () => voice?.stop()) }, 'Показати зразок')));
  }

  draw();
  return root;
}
