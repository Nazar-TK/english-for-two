import { h } from './dom.js';
import { sendFile } from './platform.js';
import { exportResults } from './core/backup.js';
import { currentWeek } from './core/flow.js';

const copyName = app => `english-${app.state.profile}-my-copy-${app.today()}.txt`;

// Повна копія для самої людини: з помилками від Claude й текстами розповідей. Повертає те саме, що sendFile:
// в іконці на початковому екрані завантаження може не бути, а меню «Поширити» вміє зберегти файл.
export async function saveBackup(app) {
  const text = exportResults(app.state, currentWeek(app.state), { claudeErrors: true, transcripts: true });
  return sendFile(copyName(app), text);
}

// Кнопка копії, чия вона й що з нею сталося. На пошкодженому стані копія може не скластися.
function backup(app, look) {
  const status = h('p', { role: 'status', hidden: true });
  const say = text => {
    status.textContent = text;
    status.hidden = !text;
  };
  const save = async () => {
    try {
      const result = await saveBackup(app);
      say({
        shared: 'Перевір, чи файл справді збережено.',
        closed: '',
        downloaded: `Файл ${copyName(app)} завантажується.`,
      }[result]);
    } catch (err) {
      console.error(err);
      say('Копія не збереглася: дані прогресу пошкоджено. Не видаляй курс із телефона й скажи про це тому, хто його веде.');
    }
  };
  return [
    h('button', { class: `btn ${look}`, type: 'button', onclick: save }, 'Зберегти копію'),
    status,
    h('p', { class: 'hint' }, 'Цей файл лише для тебе: у ньому всі твої записи. Збережи його на телефоні й нікому не надсилай.'),
  ];
}

// Замість екрана, який не відкрився.
export const crashed = app => h('section', { class: 'screen' },
  h('h1', null, 'Екран не відкрився'),
  h('p', { class: 'lead' }, `Натисни «Перезавантажити» або закрий курс повністю й відкрий знову. Якщо не допоможе, ${
    app.state ? 'збережи копію для себе й скажи тому, хто веде курс.' : 'скажи тому, хто веде курс.'}`),
  h('button', { class: 'btn', type: 'button', onclick: () => location.reload() }, 'Перезавантажити'),
  app.state && backup(app, 'btn-quiet'));

export function storageWarning(app) {
  const title = h('strong', null, 'Прогрес не зберігається');
  const why = 'Закриєш сторінку, і нове зникне. Найчастіше причина в приватному вікні або в тому, що на телефоні немає місця.';
  if (!app.state) return h('div', { class: 'warning' }, h('p', null, title), h('p', null, why));
  return h('div', { class: 'warning' },
    h('p', null, title),
    h('p', null, why),
    backup(app, 'btn-small'));
}
