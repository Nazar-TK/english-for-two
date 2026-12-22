import { fill, h } from '../dom.js';
import { formatDay } from '../text.js';
import { askPersist } from '../platform.js';
import { importBackup, progressSummary } from '../core/backup.js';
import { programOf } from '../core/program.js';
import { TRACK_NAMES } from './track-pick.js';

const REASONS = {
  'not-found': 'У цьому тексті копії не видно. Встав текст із файлу копії цілком, як він є: від першого до останнього рядка, разом із рядками --- BACKUP … --- і --- END ---. Або вибери сам файл english-progress-….txt.',
  damaged: 'Копія неповна або змінена. Найнадійніше вибрати сам файл, а не вставляти текст.',
  'old-version': 'Це копія старого курсу. Завдання тепер інші, тому її прогрес сюди не підходить.',
  'newer-version': 'Цю копію зроблено в новішій версії сайту. Онови сторінку й спробуй ще раз.',
};
const EMPTY = 'Спершу встав текст копії або вибери файл.';
const UNREADABLE = 'Файл не відкрився. Вибери його ще раз або встав текст із нього.';

const trackName = state => TRACK_NAMES[programOf(state).track];
const dayText = day => (day ? formatDay(day) : 'ще не було');

// Копія поруч із тим, що є в браузері зараз. Імена потрібні, щоб не відновити копію партнера.
function compare(copy, current) {
  const sides = [copy, current].filter(Boolean);
  const row = (title, value, look = null) => h('tr', { class: look }, h('th', { scope: 'row' }, title), sides.map(s => h('td', null, value(s))));
  const otherName = current && copy.name !== current.name;
  return h('table', { class: 'compare' },
    current && h('thead', null, h('tr', null, h('td'), h('th', { scope: 'col' }, 'У копії'), h('th', { scope: 'col' }, 'Зараз тут'))),
    h('tbody', null,
      row('Чий прогрес', s => s.name, otherName ? 'is-other' : null),
      otherName && h('tr', { class: 'is-other' }, h('td', { colspan: 3 }, 'Імена різні. Перевір, чи це твоя копія.')),
      row('Доріжка', trackName, current && trackName(copy) !== trackName(current) ? 'is-other' : null),
      row('Останнє заняття', s => dayText(progressSummary(s).day)),
      row('Днів із заняттями', s => String(progressSummary(s).days)),
      row('Пройдено уроків', s => String(progressSummary(s).lessons)),
      row('Слів у повторенні', s => String(progressSummary(s).words)),
      row('Відповідей на завдання', s => String(progressSummary(s).answers))));
}

// Чого в копії менше, ніж зараз у браузері: заміна це загубить.
const LESS = [['days', 'днів із заняттями'], ['lessons', 'пройдених уроків'], ['words', 'слів у повторенні'], ['answers', 'відповідей на завдання'], ['rules', 'правил із результатом']];
function lessIn(copy, current) {
  if (!current) return [];
  const a = progressSummary(copy);
  const b = progressSummary(current);
  return LESS.filter(([key]) => a[key] < b[key]).map(([key, text]) => `${text}: ${a[key]} замість ${b[key]}`);
}

// Відновлення з файлу чи тексту: вставити → побачити, що в копії → підтвердити.
// onFound(так чи ні) – копію показано, і головна кнопка тепер тут.
export function restorePanel(app, { onFound = () => {} } = {}) {
  const panel = h('div', { class: 'restore' });

  function ask(typed = '') {
    const message = h('p', { class: 'error', id: 'copy-error', role: 'alert' });
    const area = h('textarea', {
      id: 'copy-text', rows: 4, value: typed, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      'aria-describedby': 'copy-error',
    });
    const check = text => {
      if (!text.trim()) {
        message.textContent = EMPTY;
        return;
      }
      const result = importBackup(text);
      if (result.ok) confirm(result.state, text);
      else message.textContent = REASONS[result.reason];
    };
    const file = h('input', {
      type: 'file', accept: '.txt,text/plain', hidden: true,
      onchange: async () => {
        const chosen = file.files[0];
        file.value = '';
        if (!chosen) return;
        try {
          check(await chosen.text());
        } catch {
          message.textContent = UNREADABLE;
        }
      },
    });
    const pick = h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => file.click() }, 'Вибрати файл');
    onFound(false);
    fill(panel,
      h('p', null, 'Копія – це файл english-progress-….txt. Вибери його або встав його текст.'),
      h('div', { class: 'actions' }, pick, file),
      h('div', { class: 'field' }, h('label', { for: 'copy-text' }, 'Текст копії'), area, message),
      h('div', { class: 'actions' },
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => check(area.value) }, 'Перевірити копію')));
    return pick;
  }

  function confirm(copy, text) {
    const current = app.state;
    const less = lessIn(copy, current);
    const title = h('h3', { tabindex: '-1' }, current ? 'Замінити прогрес цією копією?' : 'Копію знайдено');
    const error = h('p', { class: 'error', role: 'alert' });
    const restore = () => {
      const result = app.replace(copy);
      if (result === 'stale') return;
      if (result === 'full') {
        error.textContent = 'Прогрес не замінено: у браузері немає місця, щоб відкласти теперішній. Звільни місце на диску й спробуй ще раз.';
        return;
      }
      askPersist();
      app.go('#/');
    };
    onFound(true);
    fill(panel,
      title,
      compare(copy, current),
      less.length > 0 && h('p', { class: 'caution' }, `Копія старіша за теперішній прогрес. У ній менше: ${less.join('; ')}. Після заміни цього не стане.`),
      current && h('p', null, 'Теперішній прогрес відкладемо. Повернути його можна буде в налаштуваннях, доки не заміниш прогрес ще раз.'),
      error,
      h('div', { class: 'actions' },
        h('button', { class: 'btn btn-main', type: 'button', onclick: restore }, current ? 'Замінити прогрес копією' : 'Відновити прогрес'),
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => ask(text).focus() }, current ? 'Залишити як є' : 'Скасувати')));
    title.focus();
  }

  ask();
  return panel;
}

// Прогрес, який замінили копією. Повернення міняє їх місцями, тож передумати можна знову.
export function previousPanel(app) {
  const { previous } = app;
  if (!previous) return null;
  const { day, days, lessons, words } = progressSummary(previous);
  const error = h('p', { class: 'error', role: 'alert' });
  const back = () => {
    const result = app.replace(previous);
    if (result === 'stale') return;
    if (result === 'full') error.textContent = 'Прогрес не змінено: у браузері немає місця. Звільни місце на диску й спробуй ще раз.';
    else app.go('#/');
  };
  return h('div', { class: 'previous' },
    h('h3', null, 'До заміни тут був інший прогрес'),
    h('p', null, `Чий: ${previous.name}. Доріжка: ${trackName(previous)}. Останнє заняття: ${dayText(day)}. Днів із заняттями: ${days}. Пройдено уроків: ${lessons}. Слів у повторенні: ${words}.`),
    h('div', { class: 'actions' }, h('button', { class: 'btn btn-quiet', type: 'button', onclick: back }, 'Повернути попередній прогрес')),
    error);
}
