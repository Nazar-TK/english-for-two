import { h } from '../dom.js';
import { partnerOf } from '../ui.js';
import { missingButton } from '../views/missing.js';
import { button, mixed, stage } from './parts.js';

const english = texts => h('ul', null, texts.map(text => h('li', { lang: 'en' }, text)));

export function infogap(app, week, lesson, step, done) {
  const { profile } = app.state;
  const { el, show } = stage();
  const { intro, facts, ask } = step[profile];
  show(
    h('p', null, mixed(step.goal)),
    h('p', { class: 'hint' }, mixed(intro)),
    h('section', { class: 'part', 'data-who': profile },
      h('h2', null, 'Знаєш лише ти. Розкажи, не показуй'),
      english(facts)),
    h('section', { class: 'part is-open', 'data-who': partnerOf(profile) },
      h('h2', null, 'Спитай у партнера'),
      english(ask)),
    button('Домовились, далі', done),
    missingButton(app));
  return el;
}
