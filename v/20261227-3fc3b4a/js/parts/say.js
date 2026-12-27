// Кнопки «Послухати». Немає файлу озвучки – немає й кнопки.
import { h } from '../dom.js';
import { voiceOf } from '../core/audio-names.js';

// Швидкість кнопки «Повільніше».
export const SLOW = 0.75;

// Кнопка, що під час звучання стає «Зупинити». start(onFail) запускає звук і повертає проміс: завершення чи переривання
// повертає назву label. onTrouble() – звук не завантажився. Після onFail поруч стоїть текст, доки наступне натискання не спрацює.
function toggle(player, start, { visible = false, label = 'Послухати', onTrouble } = {}) {
  const icon = h('span', { 'aria-hidden': 'true' }, '▶');
  const text = visible ? h('span', null, label) : null;
  const button = h('button', { type: 'button', class: 'say', 'aria-label': label, title: label }, icon, text);
  const trouble = h('span', { class: 'say-trouble', role: 'alert' }, 'Звук не завантажився. Перевір інтернет.');
  let playing = false;
  let token = 0;
  const show = on => {
    playing = on;
    const name = on ? 'Зупинити' : label;
    button.setAttribute('aria-label', name);
    button.setAttribute('title', name);
    button.classList.toggle('is-playing', on);
    icon.textContent = on ? '■' : '▶';
    text?.replaceChildren(name);
  };
  button.addEventListener('click', async () => {
    if (playing) {
      player.stop();
      return;
    }
    token += 1;
    const mine = token;
    let failed = false;
    show(true);
    try {
      await start(() => { failed = true; });
    } finally {
      if (mine === token) {
        show(false);
        if (!failed) trouble.remove();
        else if (!trouble.isConnected) button.after(trouble);
        if (failed) onTrouble?.();
      }
    }
  });
  return button;
}

export const sayButton = (player, text, voice = 'f', { rate = 1, ...look } = {}) => (
  player.has(voice, text) ? toggle(player, onFail => player.play(voice, text, { onFail, rate }), look) : null);

// lines – [{ who, en }], voices – { who: код голосу }. onLine(i) – щоб підсвітити репліку.
export function sayDialogue(player, lines, voices = {}, { onLine, rate = 1, label } = {}) {
  const items = lines.map(l => ({ voice: voiceOf(voices[l.who]), text: l.en }));
  if (!items.some(i => player.has(i.voice, i.text))) return null;
  return toggle(player, onFail => player.playAll(items, onLine, { onFail, rate }), { visible: true, label });
}
