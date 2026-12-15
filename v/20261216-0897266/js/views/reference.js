import { fill, h } from '../dom.js';
import { backLink } from '../ui.js';
import { plural, searchKey } from '../text.js';
import { startedWeeks } from '../core/flow.js';
import { button, mixed } from '../steps/parts.js';

// Що з відомого підходить під запит, новіше перше: свої слова, слова без перекладу, фрази курсу.
export function findPhrases(state, query) {
  const key = searchKey(query);
  const fits = ({ uk, en = '' }) => searchKey(uk).includes(key) || searchKey(en).includes(key);
  const items = Object.values(state.items).filter(fits);
  return {
    own: items.filter(i => i.personal).reverse(),
    waiting: state.missing.filter(m => m.status === 'new' && fits(m)).reverse(),
    course: items.filter(i => !i.personal).sort((a, b) => b.week - a.week),
  };
}

// Правило й мала порція так, щоб знайти потрібне поглядом посеред розмови: спершу готові речення, пояснення згорнуті.
const ruleSheet = ({ rule, small }) => [
  h('ul', { class: 'glance' }, rule.how.map(({ pattern, example }) => h('li', null,
    h('p', { class: 'say-line', lang: 'en' }, example),
    h('p', { class: 'hint' }, mixed(pattern))))),
  h('div', { class: 'swap' },
    h('p', { class: 'fix-wrong', lang: 'en' }, h('del', null, rule.mistake.wrong)),
    h('p', { class: 'say-line', lang: 'en' }, rule.mistake.right)),
  h('h3', null, mixed(small.title)),
  h('ul', { class: 'glance is-row' }, small.examples.map(text => h('li', null, h('p', { class: 'say-line', lang: 'en' }, text)))),
  h('details', { class: 'fold' },
    h('summary', null, 'Пояснення'),
    h('div', { class: 'fold-body' },
      h('p', null, mixed(rule.when)),
      h('p', null, mixed(rule.mistake.why)),
      h('p', null, mixed(small.text)))),
];

// Один тиждень. Найновіший розгорнутий, решта чекає під своєю назвою.
function weekBlock(app, n, newest) {
  const el = h('section', { class: 'stack' });
  async function load() {
    fill(el, h('p', { class: 'loading hint' }, `Завантажую тиждень ${n}…`));
    // undefined – не завантажився, null – файлу ще немає.
    const week = await app.loadWeek(n).catch(() => undefined);
    if (week === undefined) {
      fill(el,
        h('p', { class: 'note', role: 'alert' }, `Тиждень ${n} не завантажився. Перевір інтернет. Фрази нижче працюють і без нього.`),
        button('Спробувати ще раз', () => load().catch(app.fail), 'btn-quiet btn-small'));
    } else if (week === null) {
      fill(el, h('p', { class: 'note' }, `Тиждень ${n} ще не готовий.`));
    } else if (newest) {
      fill(el, h('h2', null, mixed(week.rule.title)), ruleSheet(week));
    } else {
      fill(el, h('details', { class: 'fold' },
        h('summary', null, h('span', null, `Тиждень ${n}. `, mixed(week.rule.title))),
        h('div', { class: 'fold-body' }, ruleSheet(week))));
    }
  }
  load().catch(app.fail);
  return el;
}

const row = ({ uk, en }) => h('li', { class: 'word-row is-taken' },
  en ? h('p', { class: 'say-line', lang: 'en' }, en) : h('p', { class: 'word-uk' }, uk),
  h('p', { class: 'hint' }, en ? mixed(uk) : 'Чекає на переклад'));

function phraseBlock(app) {
  const found = h('div', { class: 'stack' });
  const status = h('p', { class: 'hint', role: 'status' });
  const group = (title, entries) => entries.length > 0 && [
    h('h3', null, title),
    h('ul', { class: 'word-list' }, entries.map(row)),
  ];
  function draw() {
    const query = input.value;
    const { own, waiting, course } = findPhrases(app.state, query);
    const total = own.length + waiting.length + course.length;
    status.textContent = total > 0
      ? plural(total, 'фраза', 'фрази', 'фраз')
      : searchKey(query) ? 'Нічого не знайдено. Спробуй коротше або іншою мовою.' : 'Фрази з\'являться, щойно візьмеш перші в занятті.';
    fill(found, group('Твої слова', [...waiting, ...own]), group('Фрази курсу', course));
  }
  const input = h('input', {
    id: 'search', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search',
    oninput: draw,
    onkeydown: e => { if (e.key === 'Enter') input.blur(); },
  });
  draw();
  return {
    input,
    el: h('section', { class: 'stack' },
      h('div', { class: 'field' },
        h('label', { class: 'search-label', for: 'search' }, 'Знайти фразу'),
        input,
        status),
      found),
  };
}

export function reference(app) {
  const weeks = startedWeeks(app.state);
  if (weeks.length === 0) {
    return h('section', { class: 'screen' },
      backLink(),
      h('h1', null, 'Довідник'),
      h('p', { class: 'lead' }, 'Правило тижня й твої фрази з\'являться тут після першого заняття.'));
  }
  const phrases = phraseBlock(app);
  return h('section', { class: 'screen reference' },
    h('div', { class: 'bar' },
      backLink(),
      h('button', { class: 'link', type: 'button', onclick: () => {
        phrases.el.scrollIntoView();
        phrases.input.focus({ preventScroll: true });
      } }, 'Знайти фразу')),
    h('h1', { class: 'hint' }, `Довідник, тиждень ${weeks[0]}`),
    weeks.map((n, i) => weekBlock(app, n, i === 0)),
    phrases.el);
}
