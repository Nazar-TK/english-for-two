// Крок «Друга спроба». Виправляє лише доріжка next: бачить правила партнера й просить сказати ще раз.
// В основах – картка зі своїми правилами, у next свої теж є, нижче, для самоперевірки.
import { fill, h, mixed } from '../dom.js';
import { programOf } from '../core/program.js';
import { soundTopics } from '../core/topics.js';
import { marked } from '../parts/marked.js';
import { noteWord } from '../parts/note-word.js';
import { sideOf } from '../parts/side-pick.js';

export function retryStep(app, ctx, done) {
  const { topicTitle } = programOf(app.state);
  const { topics: ids } = ctx.data;
  const leads = sideOf(app) === 1;
  const base = h('ul', { class: 'week-rules' });
  const own = h('ul', { class: 'week-rules' });
  const list = (el, some, topics) => fill(el, some.map(id => {
    const topic = topics?.get(id);
    return h('li', null,
      h('h3', null, h('a', { href: `#/grammar/${id}` }, mixed(topicTitle(id) ?? id))),
      topic && [
        h('p', { class: 'week-wrong' }, 'Не так: ', h('s', { lang: 'en' }, marked(topic.mistake.wrong))),
        h('p', { class: 'week-right' }, 'Правильно: ', h('span', { lang: 'en' }, marked(topic.mistake.right))),
        h('p', null, marked(topic.mistake.why)),
      ]);
  }));
  const draw = topics => {
    list(base, ids.base, topics);
    if (leads) list(own, ids.next, topics);
  };
  draw(ctx.topics);
  // Довідник може ще вантажитись; без нього лишаються назви з посиланнями.
  if (!ctx.topics) app.loadGrammar().then(g => { if (g) draw(soundTopics(g)); }).catch(() => {});

  return h('div', { class: 'step step-retry' },
    h('p', { class: 'lead' }, 'По черзі перекажіть англійською, про що ви домовилися в грі: по 4–5 речень. Слухай партнера й поглядай на картку.'),
    h('section', { class: 'retry-card' },
      h('h2', { lang: 'en' }, 'Try that again?'),
      h('p', null, leads
        ? 'Чуєш помилку на ці правила – не виправляй, а скажи цю фразу. Партнер шукає помилку й каже речення ще раз. Скажи її не більше трьох разів, на інші помилки сьогодні не зважай.'
        : 'Чуєш цю фразу – у реченні є помилка на ці правила. Знайди її за карткою й скажи речення ще раз.'),
      base),
    leads && h('section', { class: 'retry-card' },
      h('h2', null, 'Твої правила'),
      h('p', null, 'Для самоперевірки: пригадай свої речення. Якщо десь тут була помилка, скажи речення ще раз.'),
      own),
    noteWord(app, ctx),
    h('div', { class: 'actions step-actions' },
      h('button', { type: 'button', class: 'btn btn-main', onclick: () => done() }, 'Далі: слова, яких бракувало')));
}
