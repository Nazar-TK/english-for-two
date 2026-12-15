import { fill, h } from '../dom.js';
import { LETTER, halves, partnerOf, profilePicker } from '../ui.js';
import { askPersist, isStandalone, phoneKind } from '../platform.js';
import { emptyState } from '../core/store.js';
import { restorePanel } from './restore.js';

const steps = items => h('ol', { class: 'steps' }, items.map(text => h('li', null, text)));

const GUIDES = {
  iphone: {
    title: 'iPhone, Safari',
    body: () => [
      steps([
        'Торкни «Поширити»: це квадрат зі стрілкою вгору. Якщо її не видно, вона під кнопкою з трьома крапками.',
        'Прокрути вниз і вибери «На Початковий екран».',
        'Торкни «Додати».',
      ]),
    ],
  },
  android: {
    title: 'Samsung',
    body: () => [
      h('h3', null, 'У Chrome'),
      steps([
        'Відкрий меню ⋮ угорі праворуч.',
        'Вибери «Додати на головний екран», потім «Установити».',
      ]),
      h('h3', null, 'У Samsung Internet'),
      steps([
        'Відкрий меню ≡ унизу праворуч.',
        'Вибери «Додати сторінку на», потім «Головний екран».',
      ]),
    ],
  },
};

// Новий телефон: початковий екран → хто ти → або відновлення з копії.
// app.broken – прогрес тут уже був, але не прочитався: спершу кажемо про це.
export function welcome(app) {
  const screen = h('section', { class: 'screen' });
  const show = (...content) => {
    fill(screen, content);
    window.scrollTo(0, 0);
  };

  const first = () => (isStandalone() ? who() : install());
  let back = who;

  function lost() {
    back = lost;
    show(
      h('h1', null, 'Збережений прогрес не відкрився'),
      h('p', { class: 'lead' }, 'Дані курсу на цьому телефоні пошкоджено. Якщо в тебе є копія, віднови прогрес із неї: вона є в кожному файлі з результатами тижня.'),
      h('button', { class: 'btn', type: 'button', onclick: restore }, 'Відновити з копії'),
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => {
        back = who;
        first();
        screen.parentNode.focus();
      } }, 'Почати спочатку'),
      h('p', { class: 'hint' }, 'Копії немає? Перш ніж починати спочатку, скажи тому, хто веде курс: можливо, дані ще вдасться врятувати.'));
  }

  function install() {
    const kind = phoneKind();
    const order = kind === 'android' ? ['android', 'iphone'] : ['iphone', 'android'];
    show(
      h('div', { class: 'cover' }, halves('both')),
      h('h1', null, 'Англійська удвох'),
      h('p', { class: 'lead' }, 'Спершу додай курс на початковий екран і відкривай його звідти. Так прогрес не загубиться.'),
      order.map(id => h('details', { class: 'fold', open: kind === null || kind === id },
        h('summary', null, GUIDES[id].title),
        h('div', { class: 'fold-body' }, GUIDES[id].body()))),
      h('p', null, 'Іконка вже є? Закрий цю сторінку й відкрий курс із неї.'),
      h('div', { class: 'aside' },
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => { who(); screen.parentNode.focus(); } },
          'Продовжити в браузері'),
        h('p', { class: 'hint' }, 'Ризик: Safari на iPhone може стерти прогрес, якщо не відкривати курс 7 днів. А якщо додати іконку пізніше, на iPhone доведеться почати спочатку або відновити копію.')));
  }

  function who() {
    let profile = null;
    const role = h('p', { class: 'hint center' }, 'Торкни свою половину.');
    const name = h('input', { id: 'name', type: 'text', maxlength: 40, autocomplete: 'given-name' });
    const error = h('p', { class: 'error', role: 'alert' });
    const submit = event => {
      event.preventDefault();
      const typed = name.value.trim();
      if (!profile) error.textContent = 'Вибери букву: торкни ліву або праву половину кола.';
      else if (!typed) {
        error.textContent = 'Впиши ім\'я.';
        name.focus();
      } else {
        app.update(emptyState(profile, typed, app.today()), { render: false });
        askPersist();
        app.go('#/');
      }
    };
    show(
      h('h1', null, 'Хто ти в парі?'),
      h('p', { class: 'lead' }, 'Домовтеся, хто А, а хто Б. Від букви залежать ролі в заняттях разом.'),
      h('form', { class: 'stack', novalidate: true, onsubmit: submit },
        profilePicker(null, side => {
          profile = side;
          error.textContent = '';
          document.documentElement.dataset.profile = side;
          role.textContent = `Ти ${LETTER[side]}. На другому телефоні має бути ${LETTER[partnerOf(side)]}.`;
        }),
        role,
        h('div', { class: 'field' },
          h('label', { for: 'name' }, 'Твоє ім\'я'),
          name,
          h('p', { class: 'hint' }, 'Лишається на цьому телефоні.')),
        error,
        h('button', { class: 'btn', type: 'submit' }, 'Почати курс')),
      h('button', { class: 'link', type: 'button', onclick: restore }, 'Відновити з копії'));
  }

  function restore() {
    show(
      h('button', { class: 'back', type: 'button', onclick: () => back() }, 'Назад'),
      h('h1', null, 'Відновити з копії'),
      h('p', { class: 'lead' }, 'Копія є в кожному файлі з результатами тижня.'),
      restorePanel(app));
    screen.parentNode.focus();
  }

  if (app.broken) lost();
  else first();
  return screen;
}
