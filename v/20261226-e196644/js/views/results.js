import { fill, h } from '../dom.js';
import { plural } from '../text.js';
import { copyText, sendFile } from '../platform.js';
import { WEEKS } from '../core/program.js';
import { resultsFileName, resultsText, startTest, weeksWithProgress } from '../core/results.js';
import { layout } from './layout.js';

const SENT = {
  shared: 'Перевір, чи файл справді збережено.',
  closed: '',
  downloaded: name => `Файл ${name} завантажується. Шукай його в теці «Завантаження».`,
};

// Стартовий тест у файл потрапляє лише за тижнями.
async function testPart(app) {
  if (!app.state.tests?.start?.doneDay) return startTest(app.state, []);
  try {
    const file = await app.loadTest();
    return file?.tasks ? startTest(app.state, file.tasks) : null;
  } catch {
    return null;
  }
}

// Екран «Результати для Claude»: вибрати тижні, побачити весь текст, зберегти файл або скопіювати.
export function results(app) {
  const files = new Map();          // номер → { file } | { failed }
  let testRows;                     // undefined, поки не питали
  let ticket = 0;
  let text = '';

  const status = h('p', { class: 'note', role: 'status' });
  const warn = h('div', { 'aria-live': 'polite' });
  const body = h('pre', { class: 'results-text', tabindex: '0', 'aria-label': 'Текст файлу результатів' });
  const count = h('p', { class: 'note' });
  const boxes = WEEKS.map(w => h('input', {
    type: 'checkbox', id: `rw-${w.n}`, value: String(w.n), checked: weeksWithProgress(app.state).includes(w.n),
    onchange: () => refresh(),
  }));
  const picked = () => boxes.filter(b => b.checked).map(b => Number(b.value));

  const download = h('button', { class: 'btn btn-main', type: 'button', disabled: true, onclick: async () => {
    const name = resultsFileName(app.today());
    const result = await sendFile(name, text);
    const message = SENT[result];
    status.textContent = typeof message === 'function' ? message(name) : message;
  } }, 'Завантажити файл');
  const copy = h('button', { class: 'btn btn-quiet', type: 'button', disabled: true, onclick: async () => {
    if (await copyText(text)) {
      status.textContent = 'Текст скопійовано.';
      return;
    }
    // Без дозволу браузера виділяємо текст: лишається натиснути Ctrl+C.
    const range = document.createRange();
    range.selectNodeContents(body);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    status.textContent = 'Браузер не дозволив скопіювати. Текст виділено нижче, натисни Ctrl+C.';
  } }, 'Скопіювати');

  async function refresh() {
    const mine = ++ticket;
    const weeks = picked();
    status.textContent = '';
    if (weeks.length === 0) {
      text = '';
      fill(warn);
      body.textContent = 'Вибери хоча б один тиждень, і тут з\'явиться текст.';
      count.textContent = '';
      download.disabled = true;
      copy.disabled = true;
      return;
    }
    body.textContent = 'Збираю текст…';
    download.disabled = true;
    copy.disabled = true;
    await Promise.all(weeks.filter(n => !files.get(n)?.file).map(async n => {
      try {
        const file = await app.loadWeek(n);
        files.set(n, file ? { file } : { failed: 'ще не готовий' });
      } catch {
        files.set(n, { failed: 'не завантажився' });
      }
    }));
    testRows ??= await testPart(app);
    if (mine !== ticket || !body.isConnected) return;

    const loaded = Object.fromEntries(weeks.filter(n => files.get(n)?.file).map(n => [n, files.get(n).file]));
    const lost = weeks.filter(n => !loaded[n]);
    text = resultsText(app.state, weeks, loaded, { test: testRows });
    body.textContent = text;
    count.textContent = `${plural(text.split('\n').length - 1, 'рядок', 'рядки', 'рядків')}. Це весь файл, більше в ньому нічого немає.`;
    download.disabled = false;
    copy.disabled = false;
    const retry = h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => {
      for (const n of lost) files.delete(n);
      refresh();
    } }, 'Спробувати ще раз');
    fill(warn, lost.length > 0 && h('div', { class: 'next is-ahead' },
      h('div', null,
        h('p', null, h('strong', null, `Не завантажено тижнів: ${lost.length}`)),
        h('p', null, lost.map(n => `Тиждень ${n}: ${files.get(n).failed}`).join('. '), '. У тексті їхні завдання показано лише за номерами.', lost.some(n => files.get(n).failed === 'не завантажився') && ' Перевір інтернет і спробуй ще раз.')),
      retry));
  }

  const setAll = pick => () => {
    boxes.forEach(b => { b.checked = pick(Number(b.value)); });
    refresh();
  };
  const withProgress = weeksWithProgress(app.state);

  const screen = layout(app, {
    at: { page: 'settings' },
    main: [
      h('h1', null, 'Результати для Claude'),
      h('p', { class: 'lead' }, 'Файл для розбору: скільки правильних відповідей на кожне правило, самі помилки, слова, що не запам\'ятовуються. Імен у ньому немає. Перед збереженням ти бачиш увесь текст.'),
      h('fieldset', { class: 'weeks-pick' },
        h('legend', null, 'Які тижні взяти'),
        h('div', { class: 'weeks-grid' }, WEEKS.map((w, i) => h('div', { class: 'check' }, boxes[i], h('label', { for: `rw-${w.n}` }, `Тиждень ${w.n}`)))),
        h('div', { class: 'actions' },
          h('button', { class: 'btn btn-quiet', type: 'button', onclick: setAll(n => withProgress.includes(n)) }, 'Лише з прогресом'),
          h('button', { class: 'btn btn-quiet', type: 'button', onclick: setAll(() => true) }, 'Усі тижні'))),
      warn,
      h('div', { class: 'actions results-actions' }, download, copy, status),
      count,
      body,
    ],
  });
  refresh();
  return screen;
}
