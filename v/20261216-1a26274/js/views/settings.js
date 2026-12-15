import { h } from '../dom.js';
import { LETTER, backLink, choice, partnerOf, profilePicker } from '../ui.js';
import { currentWeek, setPrefs, setProfile } from '../core/flow.js';
import { restorePanel } from './restore.js';

// Усе зберігається одразу й без перемальовування: людина ще в полі.
export function settings(app) {
  const { state } = app;
  const week = currentWeek(state);
  const save = next => app.update(next, { render: false });
  const roleText = profile => `Ти ${LETTER[profile]}, у партнера має бути ${LETTER[partnerOf(profile)]}. Якщо змінити букву, прогрес лишиться.`;
  const role = h('p', { class: 'hint center' }, roleText(state.profile));
  const name = h('input', {
    id: 'name', type: 'text', maxlength: 40, autocomplete: 'given-name', value: state.name,
    oninput: () => { if (name.value.trim()) save(setPrefs(app.state, { name: name.value.trim() })); },
    onchange: () => { name.value = app.state.name; },
  });

  return h('section', { class: 'screen is-loose' },
    backLink(),
    h('h1', null, 'Налаштування'),
    h('p', { class: 'lead' }, 'Зміни діють одразу.'),
    h('div', { class: 'field' },
      h('label', { for: 'name' }, 'Ім\'я'),
      name,
      h('p', { class: 'hint' }, 'Лишається на цьому телефоні.')),
    h('div', { class: 'field' },
      h('h2', null, 'Твоя буква'),
      profilePicker(state.profile, side => {
        save(setProfile(app.state, side));
        role.textContent = roleText(side);
      }),
      role),
    h('div', { class: 'field' },
      h('h2', null, 'Підказки в завданнях'),
      choice('support', 'Підказки в завданнях', [['more', 'Більше'], ['less', 'Менше']], state.support,
        support => save(setPrefs(app.state, { support })))),
    h('div', { class: 'field' },
      h('h2', null, 'Нових фраз на тиждень'),
      choice('load', 'Нових фраз на тиждень', [[15, '15'], [20, '20'], [25, '25']], state.weeks[week]?.load ?? 20,
        load => save(setPrefs(app.state, { load }))),
      h('p', { class: 'hint' }, `Для тижня ${week}. Далі курс підбирає кількість за твоїми відповідями.`)),
    h('details', { class: 'fold' },
      h('summary', null, 'Відновити з копії'),
      h('div', { class: 'fold-body' }, restorePanel(app))));
}
