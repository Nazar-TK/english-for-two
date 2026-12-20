import { fill, h } from '../dom.js';
import { backupButton } from '../warning.js';
import { nameFields } from '../parts/names.js';
import { previousPanel, restorePanel } from '../parts/restore.js';
import { layout } from './layout.js';

export function settings(app) {
  // Обгортка, щоб після зміни імен оновити й навігацію, не втрачаючи повідомлення.
  const screen = h('div');

  function draw(message = '') {
    const names = nameFields(app.state);
    const button = h('button', { class: 'btn btn-main', type: 'submit' }, 'Зберегти імена');
    const save = event => {
      event.preventDefault();
      const value = names.read();
      if (!value) return;
      const result = app.update({ ...app.state, ...value }, { render: false });
      if (result === 'stale') return;
      draw(result === 'failed' ? 'Імена змінено, але лише доки сторінка відкрита.' : 'Імена збережено.').focus();
    };
    fill(screen, layout(app, {
      at: { page: 'settings' },
      main: [
        h('h1', null, 'Налаштування'),
        h('section', { class: 'block' },
          h('h2', null, 'Імена'),
          h('p', null, 'Їх видно лише тут, у цьому браузері.'),
          h('form', { novalidate: true, onsubmit: save },
            names.el,
            h('div', { class: 'actions' }, button, h('p', { class: 'note', role: 'status' }, message)))),
        h('section', { class: 'block' },
          h('h2', null, 'Копія прогресу'),
          h('p', null, 'Прогрес лежить лише в цьому браузері. Якщо очистити його дані або змінити ноутбук, повернути прогрес можна тільки з копії. У файлі є імена й усі відповіді, тому нікому його не надсилай.'),
          h('div', { class: 'actions' }, backupButton(app, 'btn-quiet'))),
        h('section', { class: 'block' },
          h('h2', null, 'Результати для Claude'),
          h('p', null, 'Файл про правила, помилки й слова, які не запам\'ятовуються: після тижнів 5, 10, 15 і 20 його можна показати Claude. Імен у ньому немає. Перед збереженням видно весь текст.'),
          h('div', { class: 'actions' }, h('a', { class: 'btn btn-quiet', href: '#/results' }, 'Відкрити результати'))),
        h('section', { class: 'block' },
          h('h2', null, 'Відновити з копії'),
          previousPanel(app),
          restorePanel(app)),
      ],
    }));
    return button;
  }

  draw();
  return screen;
}
