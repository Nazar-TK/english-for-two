import { fill, h } from '../dom.js';
import { backupButton } from '../warning.js';
import { nameFields } from '../parts/names.js';
import { TRACK_NAMES, trackPick } from '../parts/track-pick.js';
import { previousPanel, restorePanel } from '../parts/restore.js';
import { isUntouched } from '../core/course.js';
import { restartState } from '../core/store.js';
import { programOf } from '../core/program.js';
import { layout } from './layout.js';

export function settings(app) {
  // Обгортка, щоб після зміни імен чи доріжки оновити й навігацію, не втрачаючи повідомлення.
  const screen = h('div');

  // Доріжку можна змінити, доки в уроках немає відповідей: ключі уроків у доріжках однакові.
  function trackBlock(message) {
    const { track } = programOf(app.state);
    const block = (...content) => h('section', { class: 'block' }, h('h2', null, 'Доріжка'), content);
    if (!isUntouched(app.state)) {
      return { el: block(h('p', null, h('strong', null, TRACK_NAMES[track])), h('p', null, 'Доріжку вже не змінити: в уроках є відповіді, і прогрес прив\'язаний до них.')) };
    }
    const pick = trackPick(track);
    const button = h('button', { class: 'btn btn-quiet', type: 'submit' }, 'Зберегти доріжку');
    const save = event => {
      event.preventDefault();
      // Урок могла почати інша вкладка, поки тут лишався старий екран.
      if (!isUntouched(app.state)) {
        draw();
        return;
      }
      const result = app.update({ ...app.state, track: pick.read(), lessons: pick.read() === track ? app.state.lessons : {} }, { render: false });
      if (result === 'stale') return;
      draw({ track: result === 'failed' ? 'Доріжку змінено, але лише доки сторінка відкрита.' : 'Доріжку збережено.' }).track.focus();
    };
    return {
      button,
      el: block(
        h('p', null, 'Змінити можна, доки в уроках немає жодної відповіді.'),
        h('form', { novalidate: true, onsubmit: save }, pick.el,
          h('div', { class: 'actions' }, button, h('p', { class: 'note', role: 'status' }, message)))),
    };
  }

  // Почати курс заново: спершу підтвердження, тоді теперішній стан іде на полицю, як при відновленні з копії.
  function restartBlock(message) {
    const status = h('p', { class: 'note', role: 'status' }, message);
    const box = h('div', { class: 'actions' });
    const ask = () => {
      fill(box,
        h('p', null, h('strong', null, 'Точно почати заново?')),
        h('button', { type: 'button', class: 'btn btn-main', onclick: go }, 'Так, почати заново'),
        h('button', { type: 'button', class: 'btn btn-quiet', onclick: idle }, 'Скасувати'));
      box.querySelector('button')?.focus();
    };
    function idle() {
      fill(box, h('button', { type: 'button', class: 'btn btn-quiet', onclick: ask }, 'Почати заново'), status);
    }
    function go() {
      const result = app.replace(restartState(app.state, app.today()));
      if (result === 'stale') return;
      if (result === 'full') {
        fill(status, 'Не вдалося відкласти теперішній прогрес, тож нічого не змінено.');
        idle();
        return;
      }
      draw({ restart: 'Курс починається з нуля. Попередній прогрес відкладено: його можна повернути нижче.' });
    }
    idle();
    return h('section', { class: 'block' },
      h('h2', null, 'Почати курс заново'),
      h('p', null, 'Уроки, слова й статистика почнуться з нуля. Імена, доріжка й стартовий тест лишаються. Спершу збережи копію прогресу й результати для Claude.'),
      box);
  }

  function draw(said = {}) {
    const tracks = trackBlock(said.track);
    const names = nameFields(app.state);
    const button = h('button', { class: 'btn btn-main', type: 'submit' }, 'Зберегти імена');
    const save = event => {
      event.preventDefault();
      const value = names.read();
      if (!value) return;
      const result = app.update({ ...app.state, ...value }, { render: false });
      if (result === 'stale') return;
      draw({ names: result === 'failed' ? 'Імена змінено, але лише доки сторінка відкрита.' : 'Імена збережено.' }).names.focus();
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
            h('div', { class: 'actions' }, button, h('p', { class: 'note', role: 'status' }, said.names)))),
        tracks.el,
        h('section', { class: 'block' },
          h('h2', null, 'Копія прогресу'),
          h('p', null, 'Прогрес лежить лише в цьому браузері. Якщо очистити його дані або змінити ноутбук, повернути прогрес можна тільки з копії. У файлі є імена й усі відповіді, тому нікому його не надсилай.'),
          h('div', { class: 'actions' }, backupButton(app, 'btn-quiet'))),
        h('section', { class: 'block' },
          h('h2', null, 'Результати для Claude'),
          h('p', null, 'Файл про правила, помилки й слова, які не запам\'ятовуються: після тижнів 1, 5, 10, 15 і 20 його можна показати Claude. Імен у ньому немає. Перед збереженням видно весь текст.'),
          h('div', { class: 'actions' }, h('a', { class: 'btn btn-quiet', href: '#/results' }, 'Відкрити результати'))),
        restartBlock(said.restart),
        h('section', { class: 'block' },
          h('h2', null, 'Відновити з копії'),
          previousPanel(app),
          restorePanel(app)),
      ],
    }));
    return { names: button, track: tracks.button };
  }

  draw();
  return screen;
}
