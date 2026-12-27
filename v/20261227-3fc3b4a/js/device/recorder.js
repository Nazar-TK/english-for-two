// Запис голосу. Живе лише в пам'яті сторінки: нікуди не зберігається й не надсилається.

const FORMATS = [
  { mimeType: 'audio/webm;codecs=opus', ext: 'webm' },
  { mimeType: 'audio/webm', ext: 'webm' },
  { mimeType: 'audio/mp4', ext: 'mp4' },
];

// Чи вміє цей браузер записувати. Дозвіл питають лише в start().
export const canRecord = () => Boolean(globalThis.MediaRecorder && globalThis.navigator?.mediaDevices?.getUserMedia);

// Після запису звук на iPhone лишається в розмовному динаміку (помилка WebKit): перемикаємо назад.
function louder() {
  const session = globalThis.navigator?.audioSession;
  if (!session) return;
  try {
    session.type = 'playback';
    session.type = 'auto';
  } catch {
    // звук лишиться, як є
  }
}

export const pickMimeType = isSupported => FORMATS.find(f => isSupported(f.mimeType)) ?? null;

// start(): 'recording' або 'unavailable' (немає мікрофона, дозволу чи підтримки).
// stop(): { blob, ext }; порожній blob, якщо нічого не записалося. cancel() – вимкнути, файл не потрібен.
// onEnd – запис обірвався сам (дзвінок, забрали мікрофон); записане поверне stop().
export function createRecorder({ onEnd = () => {}, patience = 2000 } = {}) {
  const chunks = [];
  let format = null;
  let media = null;
  let stream = null;
  let wanted = true;
  let finished = Promise.resolve();

  const release = () => {
    if (!stream) return;
    stream.getTracks().forEach(t => t.stop());
    stream = null;
    louder();
  };
  const file = () => ({ blob: new Blob(chunks, { type: format?.mimeType ?? '' }), ext: format?.ext ?? '' });

  async function start() {
    const Recorder = globalThis.MediaRecorder;
    format = Recorder ? pickMimeType(t => Recorder.isTypeSupported(t)) : null;
    if (!format || !navigator.mediaDevices?.getUserMedia) return 'unavailable';
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Дозвіл міг прийти, коли людина вже пішла далі.
      if (!wanted) {
        release();
        return 'unavailable';
      }
      media = new Recorder(stream, { mimeType: format.mimeType });
      media.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
      finished = new Promise(resolve => {
        media.onstop = () => {
          release();
          resolve();
          if (wanted) onEnd();
        };
      });
      // Частинами по секунді: якщо запис обірветься, початок лишиться.
      media.start(1000);
      return 'recording';
    } catch {
      release();
      media = null;
      return 'unavailable';
    }
  }

  async function stop() {
    wanted = false;
    if (media && media.state !== 'inactive') media.stop();
    // Якщо браузер так і не повідомить про кінець, віддаємо те, що вже записалося.
    let limit;
    await Promise.race([finished, new Promise(resolve => { limit = setTimeout(resolve, patience); })]);
    clearTimeout(limit);
    release();
    return file();
  }

  function cancel() {
    stop().catch(() => {});
    release();
  }

  return { start, stop, cancel };
}
