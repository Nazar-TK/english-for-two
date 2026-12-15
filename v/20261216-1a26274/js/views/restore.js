import { fill, h } from '../dom.js';
import { LETTER } from '../ui.js';
import { formatDay } from '../text.js';
import { askPersist } from '../platform.js';
import { importResults } from '../core/backup.js';

const REASONS = {
  'not-found': 'Тут немає копії прогресу. Вона починається рядком «--- BACKUP» і закінчується рядком «--- END ---». Скопіюй повідомлення повністю або вибери файл.',
  damaged: 'Копія неповна або змінена. Месенджер міг розбити довгий текст на частини, тож краще вибери файл.',
  'newer-version': 'Копію зроблено в новішій версії курсу. Закрий курс повністю й відкрий знову, щоб він оновився, і спробуй ще раз.',
};
const EMPTY = 'Спершу встав текст копії або вибери файл.';
const UNREADABLE = 'Файл не відкрився. Вибери його ще раз або встав текст копії.';

// Відновлення з тексту чи файлу: вставити → побачити, що в копії → підтвердити.
export function restorePanel(app) {
  const panel = h('div', { class: 'stack' });

  function showInput(error = '', typed = '') {
    const area = h('textarea', {
      id: 'copy-text', rows: 5, value: typed, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      'aria-describedby': 'copy-error',
    });
    const message = h('p', { class: 'error', id: 'copy-error', role: 'alert' }, error);
    const check = text => {
      if (!text.trim()) {
        message.textContent = EMPTY;
        return;
      }
      const result = importResults(text);
      if (result.ok) showFound(result.state, text);
      else message.textContent = REASONS[result.reason];
    };
    const file = h('input', {
      type: 'file', accept: '.txt,text/plain', hidden: true,
      onchange: async () => {
        if (!file.files[0]) return;
        try {
          check(await file.files[0].text());
        } catch {
          message.textContent = UNREADABLE;
        }
        file.value = '';
      },
    });
    fill(panel,
      h('div', { class: 'field' },
        h('label', { for: 'copy-text' }, 'Встав весь текст копії'),
        area),
      message,
      h('button', { class: 'btn', type: 'button', onclick: () => check(area.value) }, 'Перевірити копію'),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => file.click() }, 'Вибрати файл'),
      file);
    return area;
  }

  function showFound(copy, text) {
    const current = app.state;
    const needName = !current?.name;
    const name = h('input', { id: 'copy-name', type: 'text', maxlength: 40, autocomplete: 'given-name' });
    const error = h('p', { class: 'error', role: 'alert' });
    const heading = h('h3', { tabindex: '-1' }, 'Копію знайдено');
    const restore = () => {
      const finalName = needName ? name.value.trim() : current.name;
      if (!finalName) {
        error.textContent = 'Впиши ім\'я: у копії його немає.';
        name.focus();
        return;
      }
      app.update({ ...copy, name: finalName }, { render: false });
      askPersist();
      app.go('#/');
    };
    fill(panel,
      heading,
      h('dl', { class: 'facts' },
        h('div', null, h('dt', null, 'Профіль'), h('dd', null, LETTER[copy.profile])),
        h('div', null, h('dt', null, 'Остання активність'), h('dd', null, formatDay(copy.lastActiveDay)))),
      current && h('p', { class: 'caution' },
        'Прогрес на цьому телефоні заміниться цією копією. Повернути його не вийде.',
        copy.profile !== current.profile
          && ` Увага: зараз тут профіль ${LETTER[current.profile]}, а стане ${LETTER[copy.profile]}.`),
      needName && h('div', { class: 'field' },
        h('label', { for: 'copy-name' }, 'Твоє ім\'я'),
        name,
        h('p', { class: 'hint' }, 'У копії імені немає. Воно лишається на цьому телефоні.')),
      error,
      h('button', { class: 'btn', type: 'button', onclick: restore }, current ? 'Замінити прогрес' : 'Відновити'),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => showInput('', text).focus() }, 'Скасувати'));
    heading.focus();
  }

  showInput();
  return panel;
}
