// Перегляд пройденого кроку: що людина відповідала, правильні варіанти й пояснення.
// Лише малює з чернеток уроку і нічого не записує: ні в прогрес, ні в статистику.
import { h, mixed } from '../dom.js';
import { practiceTasks } from '../core/course.js';
import { isRepeat } from '../core/program.js';
import { repeatTasks } from '../core/repeat.js';
import { heardText } from '../core/story.js';
import { rulePartsOf } from '../parts/rule-parts.js';
import { lexiconFor, taskView } from '../parts/task.js';
import { topicRows } from '../parts/topic-rows.js';

const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const RESULT = { clean: 'без підказки', hint: 'з підказкою', miss: 'з помилкою' };

// Запис завдання для перегляду: остання відповідь (з повтору помилок, якщо він був) і правильний варіант.
function shownEntry(run, id) {
  const e = isObj(run?.entries) ? run.entries[id] : null;
  if (!isObj(e)) return null;
  const again = isObj(run.backEntries) && isObj(run.backEntries[id]) ? run.backEntries[id] : e;
  return { tries: e.tries, first: e.first, last: again.last, text: again.text ?? '', shown: true };
}

// sound – запис «Історії на слух»: під кожним її пропуском.
function sheet(tasks, draft, lexicon, player = null, sound = null) {
  const run = draft?.run;
  return h('ol', { class: 'tasks' }, (tasks ?? []).map((task, i) =>
    taskView(task, { entry: shownEntry(run, task.id), number: i + 1, readOnly: true, lexicon, player, sound })));
}

const pairs = (list, a, b) => h('ul', { class: 'past-list' }, list.map(x => h('li', null,
  h('span', { lang: 'en' }, x[a]), ' – ', mixed(x[b] ?? ''))));

function wordRows(app, done) {
  const rows = Object.entries(isObj(done) ? done : {})
    .map(([id, result]) => ({ word: app.state.words[id], result }))
    .filter(x => x.word);
  return rows.length
    ? h('ul', { class: 'past-list' }, rows.map(({ word, result }) => h('li', null,
      h('span', { lang: 'en' }, word.en), ' – ', mixed(word.uk), `: ${RESULT[result] ?? '—'}`)))
    : h('p', null, 'Слів тут не було.');
}

function ruleView(app, data, drafts, lexicon) {
  return rulePartsOf(data.rule ?? [], app).map(({ title, body, question: q }, i) => h('section', { class: 'rule-part' },
    h('h2', null, `${i + 1}. `, mixed(title)),
    body,
    q && h('div', { class: 'rule-q' }, h('h3', null, 'Перевір себе'), sheet([q], drafts[`q-${q.id}`], lexicon))));
}

function roles(roleplay) {
  return [
    roleplay.scene && h('p', null, mixed(roleplay.scene)),
    (roleplay.roles ?? []).map(role => h('section', null,
      h('h2', null, mixed(role.name)),
      h('ul', null, (role.goals ?? []).map(g => h('li', null, mixed(g)))),
      role.phrases?.length > 0 && h('ul', { class: 'past-list', lang: 'en' }, role.phrases.map(p => h('li', null, mixed(p)))))),
  ];
}

export function pastStep(app, ctx, id) {
  const { data, key, week } = ctx;
  const lexicon = ctx.lexicon ?? lexiconFor(ctx.file);
  const drafts = app.state.lessons[key]?.drafts ?? {};
  const body = (() => {
    switch (id) {
      case 'review': return [wordRows(app, drafts.review?.done),
        isObj(drafts.warmupWords?.done) && [h('h2', null, 'Розминка без оцінки'), wordRows(app, drafts.warmupWords.done)]];
      case 'recap': return sheet(data.recap, drafts.recap, lexicon);
      case 'check': return [sheet(data.check, drafts.check, lexicon),
        drafts.known && [h('h2', null, 'Я це знаю'), sheet(data.hard, drafts.known, lexicon)]];
      case 'rule': return ruleView(app, data, drafts, lexicon);
      case 'practice': {
        const rec = app.state.lessons[key];
        const tasks = isRepeat(week) ? repeatTasks(data, app.state, rec) : practiceTasks(data, rec);
        return [isRepeat(week) && topicRows(app.state, tasks), sheet(tasks, drafts.practice, lexicon, app.player,
        data.heard && { voice: data.heard.voice, text: heardText(data.practice.filter(t => t.type === 'heard')) }),
        Array.isArray(drafts.extras?.tasks) && drafts.extras.tasks.length > 0
          && [h('h2', null, 'Додаткові завдання'), sheet(drafts.extras.tasks, drafts.extraSheet, lexicon)]];
      }
      case 'words': {
        const tries = isObj(drafts.words?.tries) ? drafts.words.tries : {};
        return [
          h('ul', { class: 'past-list' }, (data.words ?? []).map(w => h('li', null,
            h('span', { lang: 'en' }, w.en), ' – ', mixed(w.uk),
            app.state.known.includes(w.id) ? ': уже знаю' : tries[w.id]?.result ? `: ${RESULT[tries[w.id].result] ?? '—'}` : ''))),
          data.dialogue && [h('h2', null, mixed(data.dialogue.title)),
            data.dialogue.questions && sheet(data.dialogue.questions, drafts.listen, lexicon), h('ul', { class: 'past-list' }, data.dialogue.lines.map(line => h('li', null,
            h('strong', null, line.who), ': ', h('span', { lang: 'en' }, line.en), ' – ', mixed(line.uk))))],
        ];
      }
      case 'speak': return [
        h('p', { class: 'note' }, 'Записи голосу не зберігаються, тож тут питання й зразки.'),
        (data.speak ?? []).map(s => h('section', { class: 'speak-sample' },
          h('h2', { lang: 'en' }, s.q),
          s.points && h('ul', null, s.points.map(p => h('li', null, mixed(p)))),
          h('p', { class: 'sample', lang: 'en' }, s.sample))),
      ];
      case 'warmup': return [h('h2', null, 'Основи'), pairs(data.warmup?.base ?? [], 'en', 'uk'), h('h2', null, 'Говорити'), pairs(data.warmup?.next ?? [], 'en', 'uk')];
      case 'infogap': return [
        data.infogap?.goal && h('p', null, mixed(data.infogap.goal)),
        (data.infogap?.sides ?? []).map(side => h('section', null, h('h2', null, mixed(side.name)),
          h('ul', null, side.facts.map(f => h('li', null, mixed(f)))),
          h('ul', null, side.ask.map(q => h('li', null, mixed(q)))))),
      ];
      case 'roleplay':
      case 'retry': return roles(data.roleplay ?? {});
      case 'retell': return [data.retell?.task && h('p', null, mixed(data.retell.task)), h('ul', null, (data.retell?.points ?? []).map(p => h('li', null, mixed(p))))];
      case 'missing': {
        const own = Object.values(app.state.words).filter(w => w.kind === 'own' && w.week === week);
        return own.length ? pairs(own, 'en', 'uk') : h('p', null, 'Своїх слів цього тижня немає.');
      }
      default: return null;
    }
  })();
  return h('div', { class: 'step step-past' }, body);
}
