// Крок «Друга спроба»: картка з правилами тижня. Партнер не виправляє, а просить сказати ще раз.
import { fill, h, mixed } from '../dom.js';
import { topicTitle } from '../core/program.js';
import { soundTopics } from '../core/topics.js';
import { marked } from '../parts/marked.js';
import { noteWord } from '../parts/note-word.js';

export function retryStep(app, ctx, done) {
  const rules = h('ul', { class: 'week-rules' });
  const draw = topics => fill(rules, ctx.data.topics.map(id => {
    const topic = topics?.get(id);
    return h('li', null,
      h('h3', null, h('a', { href: `#/grammar/${id}` }, mixed(topicTitle(id) ?? id))),
      topic && [
        h('p', { class: 'week-wrong' }, 'Не так: ', h('s', { lang: 'en' }, marked(topic.mistake.wrong))),
        h('p', { class: 'week-right' }, 'Правильно: ', h('span', { lang: 'en' }, marked(topic.mistake.right))),
        h('p', null, marked(topic.mistake.why)),
      ]);
  }));
  draw(ctx.topics);
  // Довідник може ще вантажитись; без нього лишаються назви з посиланнями.
  if (!ctx.topics) app.loadGrammar().then(g => { if (g) draw(soundTopics(g)); }).catch(() => {});

  return h('div', { class: 'step step-retry' },
    h('p', { class: 'lead' }, 'По черзі перекажіть англійською, про що ви домовилися в грі: по 4–5 речень. Слухай партнера й поглядай на картку.'),
    h('section', { class: 'retry-card' },
      h('h2', { lang: 'en' }, 'Try that again?'),
      h('p', null, 'Чуєш помилку на правила тижня – не виправляй, а скажи цю фразу. Партнер шукає помилку й каже речення ще раз. На інші помилки сьогодні не зважайте.'),
      rules),
    noteWord(app, ctx),
    h('div', { class: 'actions step-actions' },
      h('button', { type: 'button', class: 'btn btn-main', onclick: () => done() }, 'Далі: слова, яких бракувало')));
}
