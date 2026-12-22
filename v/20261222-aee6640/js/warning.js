import { h } from './dom.js';
import { sendFile } from './platform.js';
import { backupFileName, exportBackup } from './core/backup.js';

// Кнопка копії й що з нею сталося. На пошкодженому стані копія може не скластися.
export function backupButton(app, look) {
  const status = h('p', { class: 'note', role: 'status' });
  const save = async () => {
    const name = backupFileName(app.today());
    try {
      const result = await sendFile(name, exportBackup(app.state));
      status.textContent = {
        shared: 'Перевір, чи файл справді збережено.',
        closed: '',
        downloaded: `Файл ${name} завантажується. Шукай його в теці «Завантаження».`,
      }[result];
    } catch (err) {
      console.error(err);
      status.textContent = 'Копія не збереглася: дані прогресу пошкоджено. Не очищай дані браузера й скажи про це тому, хто веде курс.';
    }
  };
  return [h('button', { class: `btn ${look}`, type: 'button', onclick: save }, 'Зберегти копію'), status];
}

// Замість екрана, який не відкрився.
export const crashed = app => h('main', { class: 'sheet alone' },
  h('h1', null, 'Екран не відкрився'),
  h('p', { class: 'lead' }, `Перезавантаж сторінку. Якщо не допоможе, ${
    app.state ? 'збережи копію прогресу й скажи тому, хто веде курс.' : 'скажи тому, хто веде курс.'}`),
  h('div', { class: 'actions' },
    h('button', { class: 'btn btn-main', type: 'button', onclick: () => location.reload() }, 'Перезавантажити'),
    app.state && backupButton(app, 'btn-quiet')));

export const storageWarning = app => h('div', { class: 'strip' },
  h('div', null,
    h('p', null, h('strong', null, 'Прогрес не зберігається')),
    h('p', null, 'Закриєш сторінку, і нове зникне. Найчастіше причина в приватному вікні, у забороні зберігати дані сайту або в тому, що на диску немає місця.')),
  app.state && h('div', { class: 'actions' }, backupButton(app, 'btn-quiet')));

// lost – дія в цій вкладці не записалася, бо інша вкладка встигла раніше.
// waiting – людина саме пише, тож екран ще старий. unreadable – чужий запис не читається, поверх нього не пишемо.
export function otherTab(app, { lost, waiting, unreadable, onClose }) {
  const strip = (title, texts, ...buttons) => h('div', { class: 'strip' },
    h('div', null, h('p', null, h('strong', null, title)), h('p', null, texts.filter(Boolean).join(' '))),
    h('div', { class: 'actions' }, buttons));
  const missed = lost && 'Останню дію в цій вкладці не збережено.';

  if (unreadable) {
    return strip('Курс в іншій вкладці новіший',
      [missed, 'Перезавантаж сторінку: доти ця вкладка нічого не зберігає, щоб не зіпсувати новіший прогрес.'],
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => location.reload() }, 'Перезавантажити'),
      app.state && backupButton(app, 'btn-quiet'));
  }
  return strip('Курс відкрито в іншій вкладці', waiting
    ? [missed, 'Там новіший прогрес. Закінчи тут і натисни «Зрозуміло»: екран оновиться.']
    : lost
      ? [missed, 'Тут показано новіший прогрес, тож повтори її. Краще лиши одну вкладку.']
      : ['Тут показано найновіший прогрес. Щоб нічого не загубити, займайся лише в одній вкладці.'],
  h('button', { class: 'btn btn-quiet', type: 'button', onclick: onClose }, 'Зрозуміло'));
}
