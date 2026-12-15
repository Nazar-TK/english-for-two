import { fill, h } from '../dom.js';
import { LETTER, backLink, choice } from '../ui.js';
import { copyText, sendFile } from '../platform.js';
import { exportResults, resultsFileName, resultsText } from '../core/backup.js';
import { currentWeek, forgetWord, startedWeeks, weekStatus } from '../core/flow.js';
import { button, confirmDelete, guardTaps, markDrawn, mixed } from '../steps/parts.js';

// Який тиждень передавати: останній закритий, а доки такого немає – поточний.
export const resultsWeek = state => Math.max(1, currentWeek(state) - 1);

const TOGGLES = [
  ['claudeErrors', 'Додати помилки з розмов із Claude'],
  ['transcripts', 'Додати тексти розповідей, темп і паузи'],
];

export function results(app) {
  let week = resultsWeek(app.state);
  // Щоразу вимкнені: дозвіл дають на один раз, а не назавжди.
  const opts = { claudeErrors: false, transcripts: false };
  let asking = null;

  const sheet = h('div', { class: 'sheet', tabindex: '0', role: 'group', 'aria-label': 'Текст файлу' });
  const note = h('p', { class: 'note' });
  const words = h('div', { class: 'fold-body', tabindex: '-1' });
  const wordsTitle = h('summary', null);
  const wordsFold = h('details', { class: 'fold' }, wordsTitle, words);
  const status = h('p', { role: 'status' });
  const byHand = h('div', null);

  // Усе, що показує вміст файлу, малюється разом: перегляд ніколи не відстає від того, що піде.
  function draw() {
    const lines = resultsText(app.state, week, opts).split('\n');
    fill(sheet, lines.map((text, i) => [i > 0 && '\n', text && mixed(text)]));
    note.hidden = weekStatus(app.state, week).complete;
    note.textContent = `Тиждень ${week} ще триває. Надіслати можна й зараз, але повніше буде після четвертого заняття.`;
    status.textContent = '';
    fill(byHand);
    drawWords();
  }

  // Слова всіх тижнів: у копії є кожне, навіть якщо в тексті цього тижня його немає.
  function drawWords() {
    const list = [...app.state.missing].reverse();
    wordsFold.hidden = list.length === 0;
    wordsTitle.textContent = `Прибрати щось із «+ слово» (${list.length})`;
    fill(words, h('ul', { class: 'word-list' }, list.map(({ id, uk, en, status: kind }) => h('li', { class: 'word-row is-line' },
      h('div', null,
        h('p', { class: 'word-uk' }, uk),
        en && h('p', { lang: 'en' }, en)),
      asking === id
        ? confirmDelete(kind === 'picked' ? 'Видалити? Зникне і з повторень, повернути не вийде.' : 'Видалити? Повернути не вийде.', () => {
          asking = null;
          app.update(forgetWord(app.state, id), { render: false });
          draw();
          again();
        }, () => {
          asking = null;
          again();
        })
        : h('button', { class: 'link', type: 'button', 'aria-label': `Видалити: ${uk}`, onclick: () => {
          asking = id;
          again();
        } }, 'Видалити')))));
  }

  function again() {
    drawWords();
    markDrawn();
    words.focus({ preventScroll: true });
  }

  const file = () => [resultsFileName(app.state, week), exportResults(app.state, week, opts)];

  function send() {
    const [name, text] = file();
    markDrawn();
    // Без await перед цим: iPhone відкриває меню лише в самому дотику.
    sendFile(name, text).then(result => {
      fill(byHand);
      status.textContent = {
        shared: 'Перевір у месенджері, чи файл надіслано.',
        closed: '',
        downloaded: `Файл ${name} завантажується. Знайди його в завантаженнях і надішли.`,
      }[result];
    }).catch(app.fail);
  }

  async function copy() {
    const [, text] = file();
    const copied = await copyText(text);
    // Поки копіювали, могли змінити перемикач: показуємо лише те, що відповідає екрану.
    if (!sheet.isConnected || text !== file()[1]) return;
    fill(byHand);
    status.textContent = copied ? 'Скопійовано разом із копією прогресу. Вставляй одним повідомленням і повністю.' : '';
    if (copied) return;
    const area = h('textarea', { id: 'by-hand', rows: 6, readonly: true, value: text });
    fill(byHand, h('div', { class: 'field' },
      h('label', { for: 'by-hand' }, 'Скопіювати автоматично не вийшло. Виділи цей текст повністю й скопіюй'),
      area));
    area.select?.();
  }

  const weeks = [...new Set([week, ...startedWeeks(app.state)])].sort((a, b) => a - b);
  const weekChoice = weeks.length > 1 && choice('week', 'Тиждень', weeks.map(n => [n, String(n)]), week, n => {
    week = n;
    draw();
  });
  if (weekChoice) weekChoice.classList.add('is-many');

  const screen = h('section', { class: 'screen' },
    backLink(),
    h('h1', null, 'Результати'),
    h('p', { class: 'lead' }, `Надішли їх тому, хто веде курс. Імені у файлі немає, лише буква ${LETTER[app.state.profile]}.`),
    weekChoice && h('div', { class: 'field' }, h('h2', null, 'Тиждень'), weekChoice),
    note,
    h('div', { class: 'field' },
      h('h2', null, 'Що побачать'),
      sheet,
      h('p', { class: 'hint' }, 'У файлі під цим текстом є ще копія всього прогресу без імені: заняття, фрази, слова. З неї курс можна відновити на іншому телефоні.')),
    h('div', null, TOGGLES.map(([key, text]) => h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: false, onchange: e => {
        opts[key] = e.target.checked;
        draw();
      } }), text)),
      h('p', { class: 'hint' }, 'Без цих позначок їх не буде й у курсі, відновленому з файлу.')),
    wordsFold,
    button('Надіслати файлом', send),
    button('Скопіювати текст', () => copy().catch(app.fail), 'btn-quiet'),
    h('div', null, status, byHand),
    h('p', { class: 'hint' }, 'Файл надійніший: довгий текст месенджер може розбити на частини.'),
    h('a', { class: 'link', href: '#/settings' }, 'Відновити прогрес із копії'));
  guardTaps(screen);
  draw();
  return screen;
}
