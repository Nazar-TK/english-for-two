import { fill, h } from '../dom.js';
import { copyText } from '../platform.js';
import { lessonKey } from '../core/flow.js';
import { claudePrompt } from '../core/prompt.js';
import { buzz, countdown, remaining } from '../device/timer.js';
import { clockFace } from './clockface.js';
import { missingButton } from '../views/missing.js';
import { button, line, markDrawn, stage, stepDraft } from './parts.js';
import { talk3 } from './talk3.js';

const SECONDS = 12 * 60;
const STOP = "Let's stop here.";

// Що Claude має дати нагоду вжити: свої слова цього тижня й нові фрази заняття.
export function talkPhrases(state, week, lesson) {
  const own = Object.values(state.items).filter(i => i.personal && i.week === week.week).map(i => i.id);
  const fresh = state.lessons[lessonKey(week.week, lesson)]?.introduced ?? [];
  return [...new Set([...own, ...fresh])].map(id => state.items[id]?.en).filter(Boolean);
}

const hourAndMinute = ms => new Date(ms).toLocaleTimeString('uk', { hour: '2-digit', minute: '2-digit' });

export function claude(app, week, lesson, step, done) {
  const key = lessonKey(week.week, lesson);
  const { el, show } = stage();
  const draft = stepDraft(app, key, 'claude', { copied: false, endsAt: null, without: false });

  function open() {
    const { without, endsAt } = draft.get();
    if (without) withoutClaude();
    else if (endsAt) talk(endsAt);
    else prepare();
  }

  // Замість розмови – розповідь у три спроби на запасне питання.
  function withoutClaude() {
    const back = button('Повернутися до Claude', () => {
      draft.set({ without: false });
      open();
    }, 'btn-quiet');
    show(talk3(app, week, lesson, step.fallback, done, back), missingButton(app));
  }

  function prepare() {
    const text = claudePrompt({ topic: step.topic, support: app.state.support, phrases: talkPhrases(app.state, week, lesson) });
    const status = h('p', { role: 'status', hidden: true });
    const byHand = h('div', { class: 'field', hidden: true },
      h('label', { for: 'prompt' }, 'Скопіювати автоматично не вийшло. Виділи цей текст і скопіюй'),
      h('textarea', { id: 'prompt', lang: 'en', rows: 6, readonly: true, value: text }));
    const copy = button('Скопіювати завдання', async () => {
      const copied = await copyText(text);
      if (!el.isConnected) return;
      status.hidden = !copied;
      status.textContent = copied ? 'Скопійовано. Запусти час і відкривай Claude.' : '';
      byHand.hidden = copied;
      if (!copied) byHand.querySelector('textarea').select();
      draft.set({ copied: true });
      lead();
    });
    const begin = button('Почати 12 хвилин', () => {
      const endsAt = Date.now() + SECONDS * 1000;
      draft.set({ endsAt });
      talk(endsAt);
    });
    // Головна кнопка одна: спершу копіювання, потім початок розмови.
    function lead() {
      const { copied } = draft.get();
      copy.classList.toggle('btn-quiet', copied);
      begin.classList.toggle('btn-quiet', !copied);
    }
    lead();
    show(
      h('p', { class: 'task' }, 'Розмова голосом, 12 хвилин. Claude не виправлятиме, доки говорите.'),
      h('ol', { class: 'steps' },
        h('li', null, 'Скопіюй завдання.'),
        h('li', null, 'Встав його в новий чат із Claude.'),
        h('li', null, 'Надішли.'),
        h('li', null, 'Увімкни голос у цьому ж чаті.')),
      copy, status, byHand, begin,
      h('p', null, 'Щоб закінчити й побачити три помилки, скажи:'),
      line(STOP),
      h('div', { class: 'aside' },
        h('p', { class: 'hint' }, 'Немає доступу або вичерпано ліміт? Буде ще одна розповідь у три спроби.'),
        button('Без Claude', () => {
          draft.set({ without: true });
          open();
        }, 'btn-quiet')));
  }

  function talk(endsAt) {
    const face = clockFace(app.state.profile, SECONDS);
    const status = h('p', { role: 'status' }, 'Можеш перейти в Claude: час тут не зіб\'ється.');
    const actions = h('div', { class: 'stack' });
    const back = button('Назад до завдання', () => {
      stopClock();
      draft.set({ endsAt: null });
      open();
    }, 'btn-quiet');
    let stopClock = () => {};

    function over() {
      face.set(0);
      face.note('');
      status.textContent = 'Час вийшов. Скажи останню фразу й подивися на три помилки.';
      fill(actions, button('До трьох помилок', done), back);
      markDrawn();
    }

    show(face.el, status, h('p', null, 'Щоб закінчити, скажи:'), line(STOP), actions, missingButton(app));
    if (remaining(endsAt, Date.now()) === 0) {
      over();
      return;
    }
    face.note(`до ${hourAndMinute(endsAt)}`);
    fill(actions, button('Закінчити раніше', () => {
      stopClock();
      done();
    }, 'btn-quiet'), back);
    stopClock = countdown({
      el: face.el,
      endsAt,
      onTick: face.set,
      onEnd: () => {
        buzz();
        over();
      },
    });
  }

  open();
  return el;
}
