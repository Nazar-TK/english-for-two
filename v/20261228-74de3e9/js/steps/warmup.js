// Крок «Розминка»: тут 5 речень, які перекладає партнер, а його екран – з моїми. Чернетка: { open: номери відкритих }.
import { fill, h, mixed } from '../dom.js';
import { lessonKey, saveDraft } from '../core/course.js';
import { sideOf } from '../parts/side-pick.js';

export function warmupStep(app, ctx, done) {
  const { key, data, week } = ctx;
  const opened = () => {
    const list = app.state.lessons[key]?.drafts?.warmup?.open;
    return Array.isArray(list) ? list : [];
  };
  const left = [1, 2, 3].filter(n => app.state.lessons[lessonKey(week, n)]?.status !== 'done');
  const lines = sideOf(app) === 1 ? data.warmup.base : data.warmup.next;
  const items = lines.map(() => h('li'));

  function show(i) {
    // Додаємо до збереженого, тож відкрите в іншій вкладці не зникає.
    const open = [...new Set([...opened(), i])].sort((a, b) => a - b);
    if (app.update(saveDraft(app.state, key, 'warmup', { open }), { render: false }) === 'stale') return;
    draw();
    // На саме речення: читач екрана його прочитає, а другий Enter нічого не відкриє.
    items[i].querySelector('strong')?.focus();
  }

  const draw = () => lines.forEach((s, i) => fill(items[i],
    h('p', { class: 'warm-uk' }, mixed(s.uk)),
    opened().includes(i)
      ? h('strong', { class: 'warm-en', lang: 'en', tabindex: '-1' }, s.en)
      : h('button', { type: 'button', class: 'btn btn-quiet', 'aria-label': `Показати англійською: ${s.uk}`, onclick: () => show(i) }, 'Показати')));

  draw();
  return h('div', { class: 'step step-warmup' },
    h('div', { class: 'caution' },
      h('p', null, h('strong', null, 'Переконайтеся, що обоє пройшли уроки 1–3')),
      left.length > 0 && h('p', null, `У тебе ще не пройдено: ${left.length === 1 ? 'урок' : 'уроки'} ${left.join(', ')}. `,
        h('a', { href: `#/week/${week}` }, 'До тижня'))),
    h('p', { class: 'lead' }, 'Сядьте поруч, кожен зі своїм ноутбуком. Ці п\'ять речень перекладає ', h('em', null, app.state.partner), ': прочитай українське вголос, вислухай переклад, тоді відкрий відповідь і звір. Наступне речення – навпаки: твої п\'ять на екрані партнера.'),
    h('ol', { class: 'warm' }, items),
    h('div', { class: 'actions step-actions' },
      h('button', { type: 'button', class: 'btn btn-main', onclick: () => done() }, 'Далі: різна інформація')));
}
