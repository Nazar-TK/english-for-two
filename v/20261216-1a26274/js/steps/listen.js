import { h } from '../dom.js';
import { lessonKey } from '../core/flow.js';
import { findVoice, speakLine, stopSpeaking } from '../device/speech.js';
import { button, stage, stepDraft } from './parts.js';

const pause = ms => new Promise(resolve => { setTimeout(resolve, ms); });

export function listen(app, week, lesson, step, done) {
  const key = lessonKey(week.week, lesson);
  const { el, show } = stage();
  const draft = stepDraft(app, key, 'listen', { text: false });
  const people = [...new Set(step.lines.map(l => l.who))];
  // Двоє людей – дві половини кола: перша ліворуч, друга праворуч.
  const side = who => (people.indexOf(who) % 2 === 1 ? 'b' : 'a');
  let turn = 0;

  // Кнопка, яка озвучує весь діалог або зупиняє його. onLine(i) – репліка, що звучить, -1 – тиша.
  function playButton(label, onLine, onEnd = () => {}) {
    let playing = false;
    const el2 = button(label, async () => {
      if (playing) {
        turn += 1;
        stopSpeaking();
        return;
      }
      turn += 1;
      const mine = turn;
      playing = true;
      el2.textContent = 'Зупинити';
      let result = 'spoken';
      for (let i = 0; i < step.lines.length && mine === turn && el2.isConnected; i += 1) {
        const { who, en } = step.lines[i];
        onLine(i);
        result = await speakLine(en, { pitch: side(who) === 'b' ? 0.8 : 1.1 });
        if (result === 'unavailable') break;
        await pause(250);
      }
      playing = false;
      onLine(-1);
      el2.textContent = 'Послухати ще раз';
      if (el2.isConnected) onEnd(result);
    });
    return el2;
  }

  function withoutText() {
    const half = { a: null, b: null };
    for (const s of ['a', 'b']) {
      half[s] = h('div', { class: `voice voice-${s}` }, h('span', { class: 'voice-half' }),
        people[s === 'a' ? 0 : 1] && h('span', { lang: 'en' }, people[s === 'a' ? 0 : 1]));
    }
    const toText = button('Показати текст', () => {
      turn += 1;
      draft.set({ text: true });
      withText(true);
    }, 'btn-quiet');
    const play = playButton('Послухати діалог', i => {
      const now = i < 0 ? null : side(step.lines[i].who);
      for (const s of ['a', 'b']) half[s].toggleAttribute('data-speaking', s === now);
    }, result => {
      if (result === 'unavailable') {
        withText(false);
        return;
      }
      play.classList.add('btn-quiet');
      toText.classList.remove('btn-quiet');
    });
    show(
      h('p', { class: 'task' }, 'Спершу лише слухай: хто ці люди й про що говорять?'),
      h('div', { class: 'duo', 'aria-hidden': 'true' }, half.a, half.b),
      play, toText);
  }

  function withText(hasVoice) {
    const rows = step.lines.map(({ who, en, uk }) => h('li', { class: `say say-${side(who)}` },
      h('p', { class: 'say-who', lang: 'en' }, who),
      h('p', { class: 'say-line', lang: 'en' }, en),
      h('p', { class: 'hint' }, uk)));
    const play = hasVoice && playButton('Послухати з текстом', i => rows.forEach((row, n) => {
      row.toggleAttribute('data-speaking', n === i);
      if (n === i) row.scrollIntoView({ block: 'nearest' });
    }), result => { if (result === 'unavailable') withText(false); });
    if (play) play.classList.add('btn-quiet');
    show(
      hasVoice
        ? h('p', { class: 'task' }, 'Тепер із текстом. Повторюй репліки вголос слідом за ними.')
        : h('p', { class: 'task' }, 'На цьому телефоні немає англійської озвучки. Прочитай діалог уголос за обох.'),
      play,
      h('ol', { class: 'talk' }, rows),
      button('Далі', done));
  }

  show(h('p', { class: 'loading hint' }, 'Шукаю англійський голос…'));
  findVoice().then(voice => (voice && !draft.get().text ? withoutText() : withText(Boolean(voice)))).catch(app.fail);
  return el;
}
