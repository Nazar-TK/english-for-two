// Згорнуте завдання для Claude з кнопкою «Скопіювати»: голосова розмова уроку 4 і щотижнева розповідь.
import { fill, h } from '../dom.js';
import { copyText } from '../platform.js';

export function claudeTask(text, title, ...notes) {
  const status = h('p', { class: 'note', role: 'status' });
  const body = h('div', { class: 'claude-text' }, text);
  const copy = async () => {
    if (await copyText(text)) {
      fill(status, 'Скопійовано. Встав у Claude й увімкни голосову розмову.');
      return;
    }
    window.getSelection?.()?.selectAllChildren(body);
    fill(status, 'Браузер не дав скопіювати. Текст виділено: натисни Cmd+C або Ctrl+C.');
  };
  return h('details', { class: 'extra' },
    h('summary', null, title),
    h('p', null, notes),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn btn-quiet', onclick: copy }, 'Скопіювати завдання'), status),
    body);
}
