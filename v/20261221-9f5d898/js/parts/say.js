// Кнопки «Послухати». Немає файлу озвучки – немає й кнопки.
import { h } from '../dom.js';

// Кнопка, що під час звучання стає «Зупинити». start(onFail) запускає звук і повертає проміс: завершення чи переривання
// повертає «Послухати». Після onFail поруч стоїть текст, доки наступне натискання не спрацює.
function toggle(player, start, { visible = false } = {}) {
  const icon = h('span', { 'aria-hidden': 'true' }, '▶');
  const text = visible ? h('span', null, 'Послухати') : null;
  const button = h('button', { type: 'button', class: 'say', 'aria-label': 'Послухати', title: 'Послухати' }, icon, text);
  const trouble = h('span', { class: 'say-trouble', role: 'alert' }, 'Звук не завантажився. Перевір інтернет.');
  let playing = false;
  let token = 0;
  const show = on => {
    playing = on;
    const name = on ? 'Зупинити' : 'Послухати';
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
      }
    }
  });
  return button;
}

export const sayButton = (player, text, voice = 'f') => (
  player.has(voice, text) ? toggle(player, onFail => player.play(voice, text, { onFail })) : null);

// lines – [{ who, en }], voices – { who: 'f' | 'm' }. onLine(i) – щоб підсвітити репліку.
export function sayDialogue(player, lines, voices = {}, { onLine } = {}) {
  const items = lines.map(l => ({ voice: voices[l.who] === 'm' ? 'm' : 'f', text: l.en }));
  if (!items.some(i => player.has(i.voice, i.text))) return null;
  return toggle(player, onFail => player.playAll(items, onLine, { onFail }), { visible: true });
}
