// Програвач готових голосів. Нічого не вантажить наперед, крім index.json тижня.
// Збій відтворення ніколи не кидає виняток: play() тоді дає false.
// Екран, що показує кнопки, має викликати stop(), коли його закривають: інакше звук доограє на іншій сторінці.
import { AUDIO_NAME, audioName } from '../core/audio-names.js';

const weekDir = (n, track) => `${track === 'next' ? 'next/' : ''}week-${String(n).padStart(2, '0')}`;

export function createPlayer({ fetchFn = (...args) => fetch(...args), Audio = globalThis.Audio, base = 'audio/', pause = 250 } = {}) {
  const sources = new Map(); // ім'я файлу -> адреса
  const loaded = new Map(); // тека тижня -> проміс завантаження index.json (збої не запам'ятовуються)
  let current = null; // { audio, finish }
  let run = 0; // зростає, коли хтось перебиває: діалог бачить це й зупиняється

  // { ok, keep }: keep – чи запам'ятати відповідь. 404 і успіх запам'ятовуються, мережа, 5xx і зіпсований JSON ні.
  function loadIndex(dir) {
    return (async () => {
      try {
        const response = await fetchFn(`${base}${dir}/index.json`);
        if (!response.ok) return { ok: false, keep: response.status === 404 };
        const list = await response.json();
        if (!Array.isArray(list)) return { ok: false, keep: false };
        const names = list.filter(name => typeof name === 'string' && AUDIO_NAME.test(name));
        for (const name of names) sources.set(name, `${base}${dir}/${name}`);
        return { ok: names.length > 0, keep: true };
      } catch {
        return { ok: false, keep: false };
      }
    })();
  }

  function stopCurrent() {
    const now = current;
    current = null;
    if (!now) return;
    try { now.audio.pause(); } catch { /* уже зупинено */ }
    now.finish('stopped');
  }

  // Дає 'ended', 'error', 'blocked' (браузер не дозволив грати) або 'stopped'.
  function start(url, rate = 1) {
    stopCurrent();
    return new Promise(resolve => {
      let done = false;
      let me = null;
      const finish = result => {
        if (done) return;
        done = true;
        if (current === me) current = null;
        resolve(result);
      };
      try {
        const audio = new Audio(url);
        audio.playbackRate = rate;
        me = { audio, finish };
        current = me;
        audio.addEventListener('ended', () => finish('ended'));
        audio.addEventListener('error', () => finish('error'));
        Promise.resolve(audio.play()).catch(err => finish(err?.name === 'NotAllowedError' ? 'blocked' : 'error'));
      } catch {
        finish('error');
      }
    });
  }

  const urlOf = (voice, text) => sources.get(audioName(voice, text));
  const sleep = ms => new Promise(resolve => { setTimeout(resolve, ms); });

  return {
    // Номер тижня й доріжка. 404 чи збій мережі означають «озвучки немає».
    load(n, track = 'base') {
      const dir = weekDir(n, track);
      if (!loaded.has(dir)) {
        loaded.set(dir, loadIndex(dir).then(result => {
          if (!result.keep) loaded.delete(dir);
          return result.ok;
        }));
      }
      return loaded.get(dir);
    },
    has: (voice, text) => sources.has(audioName(voice, text)),
    // rate – швидкість: 1 звичайна. onFail() – файл не завантажився чи не відтворився (не зупинка й не заборона браузера).
    async play(voice, text, { onFail, rate } = {}) {
      const url = urlOf(voice, text);
      if (!url) return false;
      run += 1;
      const result = await start(url, rate);
      if (result === 'error') onFail?.();
      return result === 'ended';
    },
    // lines: [{ voice, text }]. onLine(i) перед кожною озвученою реплікою і onLine(null) наприкінці, як би діалог не скінчився.
    // Репліка зі збоєм пропускається; onFail() – коли через збої не прозвучала жодна. true, якщо хоч одну дослухано до кінця; зупинка чи інший звук дають false.
    async playAll(lines, onLine, { onFail, rate } = {}) {
      if (!lines.some(l => urlOf(l.voice, l.text))) return false;
      run += 1;
      const mine = run;
      let heard = false;
      let failed = false;
      let first = true;
      try {
        for (const [i, line] of lines.entries()) {
          const url = urlOf(line.voice, line.text);
          if (!url) continue;
          if (!first && pause > 0) await sleep(pause);
          if (mine !== run) return false;
          first = false;
          onLine?.(i);
          const result = await start(url, rate);
          if (mine !== run) return false;
          if (result === 'blocked') return heard;
          if (result === 'ended') heard = true;
          if (result === 'error') failed = true;
        }
        if (failed && !heard) onFail?.();
        return heard;
      } finally {
        onLine?.(null);
      }
    },
    stop() {
      run += 1;
      stopCurrent();
    },
  };
}
