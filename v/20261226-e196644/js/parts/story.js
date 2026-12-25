// Аркуш, що є однією історією: п'ять пропусків у зв'язному тексті, спільна перевірка, пояснення наприкінці.
// Кожен пропуск – звичайне завдання прогону; спроби, збереження й кнопки веде parts/sheet.js.
import { h, mixed } from '../dom.js';
import { check } from '../core/answers.js';
import { LAYOUT_HINT, flagRow, isSettled, lineBox, withGap } from './task.js';

export const LISTEN_TWICE = 'Спершу послухай двічі у звичайному темпі.';
const LOOK = {
  story: { title: 'Історія з пропусками', fix: 'Виправ червоні: подумай, що каже сюжет.' },
  heard: { title: 'Історія на слух', fix: 'Послухай ще раз і виправ червоні.' },
};
const ASK = {
  story: tasks => `Прочитай усе, тоді заповни пропуски.${tasks.some(t => t.hint) ? ' У дужках – початкова форма.' : ''}`,
  heard: () => 'Послухай усю історію, тоді впиши пропущене. У кожному пропуску кілька слів.',
};

const passed = e => e?.last === 'right' || e?.last === 'typo';
const isRed = e => Boolean(e) && !passed(e);
const isBlank = text => !(text ?? '').trim();

// Чи є що виправляти: тоді кнопка каже «ще раз».
export const hasRed = (tasks, entries) => tasks.some(t => isRed(entries.get(t.id)) && !isSettled(entries.get(t.id)));

// Підсумок перевірки: [головне, решта]. null – ще нічого не перевіряли.
export function storyResult(kind, tasks, entries, typed, notes) {
  const all = tasks.map(t => entries.get(t.id));
  if (!all.some(Boolean)) return null;
  if (all.every(e => e && isSettled(e) && !e.text)) return ['Пропущено', ''];
  const blank = tasks.filter(t => !entries.get(t.id) && isBlank(typed[t.id])).length;
  const same = tasks.some(t => notes[t.id]?.kind === 'same');
  return [`Правильно ${all.filter(passed).length} з ${tasks.length}.`, [
    hasRed(tasks, entries) && (same ? 'Червоні ще ті самі: зміни їх і перевір знову.' : LOOK[kind].fix),
    blank > 0 && `Лишилося заповнити: ${blank}.`,
  ].filter(Boolean).join(' ')];
}

// meta – lesson.story або lesson.heard; entries – Map id → entry(); sound – кнопки запису, ті самі на весь аркуш;
// onEnter() – Enter в останньому пропуску; flagged – Set id; line – лінія часу теми під поясненнями.
export function storyView({ kind, tasks, meta, entries, typed, notes, lexicon, sound = null, flagged, line = null, onInput, onEnter, onFlag }) {
  const done = tasks.every(t => isSettled(entries.get(t.id)));
  const result = storyResult(kind, tasks, entries, typed, notes);
  const layout = tasks.some(t => notes[t.id]?.kind === 'layout') && h('div', { class: 'verdict is-hint is-note' }, h('p', null, LAYOUT_HINT));
  const inputs = tasks.map((t, i) => {
    const e = entries.get(t.id);
    const settled = isSettled(e);
    return h('input', {
      type: 'text', class: ['answer', e && (passed(e) ? 'is-right' : 'is-wrong')].filter(Boolean).join(' '), lang: 'en',
      value: typed[t.id] ?? e?.text ?? '', readonly: settled, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      'aria-label': `Пропуск ${i + 1}`, 'aria-invalid': !settled && isRed(e) ? 'true' : null,
      oninput: event => {
        if (layout) layout.remove();
        onInput(t.id, event.target.value);
      },
      onkeydown: event => {
        if (event.key !== 'Enter' || event.isComposing) return;
        event.preventDefault();
        if (event.repeat) return;
        const next = inputs.find((_, k) => k > i && !isSettled(entries.get(tasks[k].id)));
        if (next) next.focus();
        else onEnter();
      },
    });
  });

  const why = (t, i) => {
    const e = entries.get(t.id);
    return h('li', { 'data-task': t.id },
      h('p', null, h('b', null, `${i + 1}. `), h('span', { lang: 'en' }, e.last === 'right' ? e.text : t.said ?? t.answers[0]), ' – ', mixed(check(t, e.text, lexicon).why ?? t.why)),
      flagRow(flagged.has(t.id), on => onFlag(t.id, on)));
  };

  return h('section', { class: `gaps-story${kind === 'heard' ? ' is-heard' : ''}` },
    h('h2', null, LOOK[kind].title, ': ', mixed(meta.title)),
    h('p', { class: 'note' }, mixed(tasks[0].ask ?? ASK[kind](tasks))),
    kind === 'heard' && h('p', { class: 'note' }, LISTEN_TWICE),
    sound,
    h('p', { class: 'story-text', lang: 'en' }, tasks.map((t, i) => [i > 0 && ' ', withGap(t.text,
      h('span', { class: 'story-gap', 'data-task': t.id },
        h('sup', { 'aria-hidden': 'true' }, String(i + 1)), inputs[i], t.hint && h('span', { class: 'hint' }, ` (${t.hint})`)))])),
    layout,
    result && h('div', { class: `verdict ${tasks.some(t => isRed(entries.get(t.id))) ? 'is-wrong' : 'is-right'}` },
      h('p', null, h('strong', null, result[0]), result[1] && ` ${result[1]}`),
      done && [h('ol', { class: 'whys' }, tasks.map(why)), h('p', { class: 'story-uk' }, mixed(meta.uk)), lineBox(line)]));
}
