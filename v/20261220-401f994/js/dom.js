import { splitLang } from './text.js';

// Елемент DOM. Текст потрапляє на сторінку лише текстовими вузлами, тож розмітка з даних не спрацює.
// h('button', { class: 'btn', onclick: save }, 'Зберегти'). null, undefined і false серед дітей пропускаються.
const AS_PROPERTY = ['value', 'checked', 'disabled', 'hidden'];

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (AS_PROPERTY.includes(key)) el[key] = value;
    else if (value === true) el.setAttribute(key, '');
    else if (value !== false) el.setAttribute(key, value);
  }
  el.append(...clean(children));
  return el;
}

const clean = children => children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false);

// Замінює вміст елемента. Діти – як у h(): рядки, елементи, вкладені списки, порожнє пропускається.
export const fill = (el, ...children) => el.replaceChildren(...clean(children));

// Рядок, де українська впереміш з англійською: англійські шматки отримують lang="en".
export const mixed = text => splitLang(text).map(part => (part.en ? h('span', { lang: 'en' }, part.text) : part.text));

// Зберігає файл. content – рядок або Blob.
export function downloadFile(name, content) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type: 'text/plain' }));
  const link = h('a', { href: url, download: name, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Викликає stop(), щойно елемент зникне зі сторінки: окремої події «екран закрито» немає.
// Елемент, який ще не на сторінці, чекає на свою появу.
const watched = new Set();
let observer = null;
export function onLeave(el, stop) {
  const entry = { el, stop, shown: el.isConnected };
  watched.add(entry);
  if (observer) return;
  observer = new MutationObserver(() => {
    for (const w of watched) {
      if (w.el.isConnected) w.shown = true;
      else if (w.shown) {
        watched.delete(w);
        w.stop();
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
