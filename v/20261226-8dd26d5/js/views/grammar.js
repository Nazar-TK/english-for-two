import { fill, h, mixed } from '../dom.js';
import { plural } from '../text.js';
import { PARTS, TOPIC_IDS, WEEKS, programOf } from '../core/program.js';
import { nextLesson, rememberTopic } from '../core/course.js';
import { findAll } from '../core/search.js';
import { marksFor, soundTopics } from '../core/topics.js';
import { topicPage } from '../parts/topic-page.js';
import { sureTable } from '../parts/rule-parts.js';
import { tenseMap } from '../parts/tense-map.js';
import { prepositionTables, verbTable } from '../parts/tables.js';
import { layout } from './layout.js';

const link = id => `#/grammar/${id}`;
const heading = text => h('h1', { tabindex: '-1' }, mixed(text));

/* Список тем і пошук */

// Правила своєї доріжки, для яких сторінка вже є.
const ownTopics = (topics, { topicIds, topicTitle, topicWeek }) => h('section', { class: 'own-topics' },
  h('h2', null, 'Твоя доріжка'),
  h('ul', { class: 'pages' }, topicIds.filter(id => topics.has(id)).map(id => h('li', null,
    h('a', { href: link(id) }, mixed(topicTitle(id))), ' ', h('span', null, `тиждень ${topicWeek(id)}`)))));

const index = (topics, program) => [
  h('div', { class: 'books' },
    h('a', { class: 'book-map', href: link('tenses') },
      h('strong', null, 'Карта всіх часів'), ' ',
      h('span', null, 'Що було, що зараз і що буде: усі часи курсу на одній лінії.')),
    h('a', { href: link('irregular-verbs') }, h('strong', null, 'Неправильні дієслова'), ' ', h('span', { lang: 'en' }, 'go, went, gone')),
    h('a', { href: link('prepositions') }, h('strong', null, 'Прийменники'), ' ', h('span', { lang: 'en' }, 'in, on, at, to'))),
  program.track !== 'base' && [ownTopics(topics, program), h('h2', { class: 'base-topics' }, 'Основи')],
  h('div', { class: 'topics' }, PARTS.map((part, p) => h('section', null,
    h('h2', null, mixed(part)),
    WEEKS.filter(w => w.part === p && w.kind === 'new').map(w => h('div', null,
      program.track === 'base' && h('h3', null, `Тиждень ${w.n}`), // номери тижнів основ в іншій доріжці чужі
      h('ul', null, w.lessons.filter(l => topics.has(l.topic)).map(({ topic }) => h('li', null,
        h('a', { href: link(topic) }, mixed(topics.get(topic).title)))))))))),
];

const TIPS = ['питання', 'did', 'present perfect'];

function list(app, grammar) {
  const program = programOf(app.state);
  const status = h('p', { class: 'found-count', role: 'status' });
  const out = h('div');
  const results = h('div', { hidden: true });
  const all = h('div', null, index(soundTopics(grammar), program));
  const input = h('input', { type: 'search', id: 'grammar-search', value: app.query, autocomplete: 'off', spellcheck: 'false', maxlength: 80,
    placeholder: 'Наприклад: doesn\'t, питання, present perfect' });
  let weeks = null; // null, доки не шукали
  let failed = false;

  // Слова – лише з тижнів, до яких людина дійшла. Беремо файли, щойно почався пошук.
  async function loadWords() {
    weeks = [];
    const last = nextLesson(app.state)?.week ?? WEEKS.length;
    const files = await Promise.allSettled(WEEKS.slice(0, last).map(w => app.loadWeek(w.n)));
    weeks = files.map(f => f.value).filter(Boolean);
    failed = files.some(f => f.status === 'rejected');
    show();
  }

  const items = (title, own) => h('section', { class: 'found' },
    h('h2', null, title),
    h('ul', null, own.map(r => h('li', null, h('a', { href: r.href }, mixed(r.title)), h('p', null, mixed(r.note))))));

  // Порядок пошуку не міняємо. Дієслова й прийменники ділять теми на «за назвою» і «згадано в тексті».
  function sections(found) {
    const from = found.findIndex(r => r.kind === 'verb' || r.kind === 'preposition');
    const groupOf = (r, i) => (r.near ? 4 : r.kind === 'word' ? 3 : r.kind === 'topic' ? (from >= 0 && i > from ? 2 : 0) : r.kind === 'page' ? 0 : 1);
    return ['Правила', 'Дієслова й прийменники', 'Ще згадано в правилах', 'Слова', 'Можливо, ти шукаєш']
      .map((title, n) => [title, found.filter((r, i) => groupOf(r, i) === n)])
      .filter(([, own]) => own.length > 0)
      .map(([title, own]) => items(title, own));
  }

  // Кнопка зникне разом зі старим написом: фокус іде на нову або в поле.
  const reload = h('button', { class: 'btn btn-quiet', type: 'button', onclick: async () => {
    reload.disabled = true;
    try {
      await loadWords();
    } catch (err) {
      app.fail(err, results);
    }
    reload.disabled = false;
    (reload.isConnected ? reload : input).focus();
  } }, 'Завантажити слова');

  const nothing = query => h('div', { class: 'next' }, h('div', null,
    h('p', null, h('strong', null, `Нічого не знайдено: «${query}»`)),
    h('p', null, 'Спробуй коротше: одне слово або лише його початок, українською чи англійською. Наприклад:'),
    h('div', { class: 'actions' }, TIPS.map(tip => h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => {
      input.value = tip;
      search();
      input.focus();
    } }, mixed(tip))))));

  function show() {
    const query = input.value.trim();
    all.hidden = query !== '';
    results.hidden = query === '';
    const found = query ? findAll(query, grammar, weeks ?? [], program) : [];
    // Той самий текст не переписуємо, інакше читач екрана повторював би його після кожної літери.
    const count = !query ? '' : found.length ? `Знайдено: ${plural(found.length, 'результат', 'результати', 'результатів')}` : 'Нічого не знайдено';
    if (status.textContent !== count) status.textContent = count;
    status.classList.toggle('sr', found.length === 0);
    fill(out, query && (found.length ? sections(found) : nothing(query)),
      query && failed && h('div', { class: 'no-words' },
        h('p', { class: 'note' }, 'Слова з уроків не завантажились, тож тут лише граматика.'), reload));
  }

  function search() {
    // У пам'яті, не в адресі: запит може містити особисте. Після «Назад» пошук на місці.
    app.query = input.value.trim();
    show();
    if (app.query && !weeks) loadWords().catch(err => app.fail(err, results));
  }

  input.addEventListener('input', search);
  fill(results, out);
  search();
  return [
    heading('Граматика'),
    h('form', { class: 'search', role: 'search', onsubmit: event => {
      event.preventDefault();
      results.querySelector('a')?.focus();
    } },
    h('label', { for: 'grammar-search' }, 'Пошук у граматиці й словах уроків'), input),
    status, results, all,
  ];
}

/* Сторінки */

function topic(app, grammar, id) {
  const { topicTitle, topicWeek } = programOf(app.state);
  const i = TOPIC_IDS.indexOf(id);
  const week = topicWeek(id);
  const near = (other, name, text) => other && h('a', { href: link(other), class: name }, h('span', null, text), ' ', h('strong', null, mixed(topicTitle(other))));
  return [
    topicPage(soundTopics(grammar).get(id)),
    week && h('p', { class: 'rule-week' }, 'Це правило вчимо на ', h('a', { href: `#/week/${week}` }, `тижні ${week}`), '.'),
    i >= 0 && h('nav', { class: 'around', 'aria-label': 'Сусідні теми' },
      near(TOPIC_IDS[i - 1], 'is-before', 'Попередня тема'), near(TOPIC_IDS[i + 1], 'is-after', 'Наступна тема')),
  ];
}

// Росте разом із курсом: щотижня додаються часи, які вже були.
function tenseMarks(rows) {
  const part = (title, sure) => {
    const own = rows.filter(r => r.sure === sure);
    return own.length > 0 && [h('h3', null, title), sureTable(own)];
  };
  return rows.length > 0 && h('section', { class: 'map-marks' },
    h('h2', null, 'Слова-маркери'),
    h('p', null, 'Спершу зміст, а маркер – як перевірка: у розмові його часто немає. Тут лише часи, які вже були в уроках.'),
    part('Надійні: є таке слово – майже напевно так', true),
    part('Оманливі: самі не вирішують, дивись на зміст', false));
}

const PAGES = {
  tenses: {
    title: 'Карта всіх часів',
    show: (grammar, state) => [heading('Карта всіх часів'), tenseMap(grammar, { next: programOf(state).track === 'next' }), tenseMarks(marksFor(grammar, state))],
  },
  'irregular-verbs': {
    title: 'Неправильні дієслова',
    show: grammar => [
      heading('Неправильні дієслова'),
      h('p', { class: 'lead' }, mixed('Друга форма – для Past Simple: I went. Третя – після have, has і had: I have gone.')),
      verbTable(grammar.irregular),
    ],
  },
  prepositions: {
    title: 'Прийменники',
    show: grammar => [
      heading('Прийменники'),
      h('p', { class: 'lead' }, 'Вчи разом із прикладом: слово в слово вони перекладаються рідко.'),
      prepositionTables(grammar.prepositions),
    ],
  },
};

// #/grammar – пошук і всі теми; #/grammar/<id> – правило або загальна таблиця.
export function grammar(app, { id = null }) {
  const title = !id ? 'Граматика' : PAGES[id]?.title ?? programOf(app.state).topicTitle(id) ?? programOf({ track: 'next' }).topicTitle(id);
  const body = h('div', { class: id === 'tenses' || !id ? 'wide' : null },
    heading(title), h('p', { class: 'lead loading' }, 'Завантажую граматику…'));

  // Заголовок під фокусом замінюється новим: фокус переходить на нього.
  function swap(content) {
    const focused = document.activeElement === body.querySelector('h1');
    fill(body, content);
    if (focused) body.querySelector('h1').focus();
  }

  async function load() {
    let file = null;
    let offline = false;
    try {
      file = await app.loadGrammar();
    } catch (err) {
      offline = Boolean(err.offline);
    }
    const isTopic = Boolean(id && !PAGES[id]);
    if (!file || (isTopic && !soundTopics(file).has(id))) {
      const retry = h('button', { class: 'btn btn-main', type: 'button', onclick: async () => {
        retry.disabled = true;
        try {
          await load();
          (body.querySelector('button.btn-main') ?? body.querySelector('h1')).focus();
        } catch (err) {
          app.fail(err, body);
        }
      } }, 'Спробувати ще раз');
      swap([heading(title), h('div', { class: 'next is-ahead' },
        h('div', null,
          h('p', null, h('strong', null, 'Граматика не завантажилась')),
          h('p', null, offline
            ? 'Перевір інтернет і спробуй ще раз.'
            : 'Сайт не віддав файл довідника. Якщо повтор не допоможе, скажи тому, хто веде курс. Уроки й прогрес на місці.')),
        retry)]);
      return;
    }
    swap(!id ? list(app, file) : isTopic ? topic(app, file, id) : PAGES[id].show(file, app.state));
    if (isTopic && body.isConnected && app.state.recent[0] !== id) app.update(rememberTopic(app.state, id), { render: false });
  }
  load().catch(err => app.fail(err, body));

  return layout(app, { at: { page: 'grammar', list: !id }, main: body });
}
