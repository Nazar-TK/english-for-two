// Сторінка «Мої слова»: усі слова й фрази, які людина вчить, за тижнями. Лише показує, нічого не змінює.
import { fill, h, mixed, onLeave } from '../dom.js';
import { formatDay } from '../text.js';
import { programOf } from '../core/program.js';
import { wordList } from '../core/words.js';
import { sayButton } from '../parts/say.js';
import { layout } from './layout.js';

export function words(app) {
  const body = h('div', null, h('p', { class: 'lead loading' }, 'Завантажую слова…'));
  const screen = layout(app, {
    at: { page: 'words' },
    main: h('div', { class: 'lesson' }, h('h1', { tabindex: '-1' }, 'Мої слова'), body),
  });
  onLeave(screen, () => app.player?.stop());

  const row = (w, { next = true } = {}) => h('li', null,
    h('span', { lang: 'en' }, w.en), ' – ', mixed(w.uk),
    next && w.dueDay && h('span', { class: 'note' }, ` · наступне повторення ${formatDay(w.dueDay)}`),
    app.player && w.gap && sayButton(app.player, w.gap, 'f'));
  const part = (title, list) => list.length > 0 && h('section', null, h('h3', null, title), h('ul', { class: 'past-list' }, list.map(w => row(w))));

  function draw(files) {
    const groups = wordList(app.state, files);
    if (!groups.length) {
      fill(body, h('p', { class: 'lead' }, 'Тут з\'являться слова з уроків.'));
      return;
    }
    fill(body, groups.map(g => h('section', { class: 'words-week' },
      h('h2', null, `Тиждень ${g.week}`),
      part('Слова уроків', g.lessons),
      part('Базові слова', g.basic),
      part('Свої фрази', g.own),
      g.known.length > 0 && h('details', { class: 'extra' },
        h('summary', null, `Уже знаю: ${g.known.length}`),
        h('ul', { class: 'past-list' }, g.known.map(w => row(w, { next: false })))))));
  }

  // Файли тижнів – для тексту слів «Уже знаю» й озвучки. Не прийшов файл – показуємо без нього.
  const weeks = [...new Set(Object.values(app.state.words).map(w => w.week).concat(
    app.state.known.map(id => Number(/^[wn](\d+)-/.exec(id)?.[1])).filter(Boolean)))];
  const { track } = programOf(app.state);
  Promise.all(weeks.map(async n => {
    try {
      await app.player?.load?.(n, track);
      return [n, await app.loadWeek(n)];
    } catch {
      return [n, null];
    }
  })).then(list => {
    if (screen.isConnected) draw(new Map(list.filter(([, f]) => f)));
  }, err => app.fail(err, screen));
  return screen;
}
