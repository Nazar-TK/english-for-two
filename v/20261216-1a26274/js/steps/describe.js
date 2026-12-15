import { h } from '../dom.js';
import { lessonKey } from '../core/flow.js';
import { missingButton } from '../views/missing.js';
import { button, count, line, stage, stepDraft } from './parts.js';

// Порядок, коли слово загубилося: однаковий щотижня, тому живе тут, а не в даних.
const rescue = () => [
  h('h2', null, 'Коли бракує слова'),
  h('ol', { class: 'rescue' },
    h('li', null, 'Скажи простіше. Не ', h('span', { lang: 'en' }, 'exhausted'), ', а ', h('span', { lang: 'en' }, 'very tired'), '.'),
    [
      ['Опиши.', "It's a thing you use to…"],
      ['Спитай англійською.', 'How do you say…?'],
    ].map(([uk, en]) => h('li', null, uk, ' ', h('span', { lang: 'en' }, en))),
    h('li', null, 'Встав українське слово й говори далі. ',
      h('span', { lang: 'en' }, 'I need a… ', h('span', { lang: 'uk' }, 'викрутка'), '… to fix it.'))),
];

export function describe(app, week, lesson, step, done) {
  const { profile } = app.state;
  const { el, show } = stage();
  const words = step[profile];
  // Місце в списку своє для кожної букви: слова в А і Б різні.
  const draft = stepDraft(app, lessonKey(week.week, lesson), `describe-${profile}`, { at: 0 });

  function next() {
    const { at } = draft.get();
    const word = words[at];
    if (!word) {
      show(
        h('p', { class: 'task' }, 'Твої слова закінчилися. Якщо в партнера ще є, вгадуй далі.'),
        rescue(),
        button('Далі', done),
        missingButton(app));
      return;
    }
    show(
      count('Твоє слово', at + 1, words.length),
      h('p', null, 'Поясни англійською, не називаючи. Партнер вгадує, тоді навпаки.'),
      h('div', { class: 'word-now' }, line(word.en), h('p', { class: 'hint' }, word.uk)),
      button(at + 1 < words.length ? 'Наступне слово' : 'Готово', () => {
        draft.set({ at: at + 1 });
        next();
      }),
      rescue(),
      missingButton(app));
  }

  next();
  return el;
}
