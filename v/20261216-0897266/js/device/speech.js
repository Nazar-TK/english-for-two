// Озвучка голосом, який уже є в телефоні.

const synth = () => globalThis.speechSynthesis;

// Жартівливі й роботизовані голоси Apple теж записані як en-US і стоять у списку першими.
// Назви Apple перекладає мовою телефона, тому дивимось і на voiceURI, а Саманту знаємо в обох мовах.
const ODD = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/;
const ODD_URI = /eloquence|speech\.synthesis\.voice\./;
const CLEAR = /natural|premium|enhanced|^samantha|^саманта|^google us/i;

// Найкращий англійський голос: американський, тоді британський, тоді будь-який. Android пише en_US.
export function pickVoice(voices) {
  const lang = v => String(v.lang).replace('_', '-').toLowerCase();
  const english = voices.filter(v => /^en(-|$)/.test(lang(v)));
  const region = { 'en-us': 0, 'en-gb': 1 };
  const score = v => (ODD.test(v.name) || ODD_URI.test(v.voiceURI) ? 10 : 0) + (region[lang(v)] ?? 2) * 2 + (CLEAR.test(v.name) ? 0 : 1);
  return english.reduce((best, v) => (best && score(best) <= score(v) ? best : v), null);
}

const VOICES_WAIT = 1500;

// Голос або null. Частина браузерів віддає список не одразу, тому трохи чекаємо.
export function findVoice() {
  const s = synth();
  if (!s || !globalThis.SpeechSynthesisUtterance) return Promise.resolve(null);
  const now = pickVoice(s.getVoices());
  if (now) return Promise.resolve(now);
  return new Promise(resolve => {
    const finish = () => {
      clearTimeout(timer);
      s.removeEventListener?.('voiceschanged', check);
      resolve(pickVoice(s.getVoices()));
    };
    const check = () => { if (pickVoice(s.getVoices())) finish(); };
    const timer = setTimeout(finish, s.getVoices().length > 0 ? 0 : VOICES_WAIT);
    s.addEventListener?.('voiceschanged', check);
  });
}

let current = null;

export function stopSpeaking() {
  const was = current;
  current = null;
  if (was) {
    synth()?.cancel();
    was.finish('spoken');
  }
}

// Вимовляє рядок. 'spoken' – прозвучав або його перервали; 'unavailable' – озвучки немає.
// pitch трохи міняє голос, щоб у діалозі чути двох людей.
export async function speakLine(text, { pitch = 1 } = {}) {
  stopSpeaking();
  const s = synth();
  // iPhone дозволяє озвучку лише одразу після дотику, тому готовий голос беремо без очікування.
  const voice = (s && globalThis.SpeechSynthesisUtterance && pickVoice(s.getVoices())) || await findVoice();
  if (!voice) return 'unavailable';
  return new Promise(resolve => {
    const line = new SpeechSynthesisUtterance(text);
    // Буває, що браузер не повідомляє ні про кінець, ні про помилку.
    let started = false;
    const limit = setTimeout(() => finish(started ? 'spoken' : 'unavailable'), 5000 + text.length * 150);
    function finish(result) {
      clearTimeout(limit);
      if (current?.line === line) current = null;
      resolve(result);
    }
    line.voice = voice;
    line.lang = voice.lang.replace('_', '-');
    line.rate = 0.95;
    line.pitch = pitch;
    line.onstart = () => { started = true; };
    line.onend = () => finish('spoken');
    line.onerror = e => finish(e.error === 'interrupted' || e.error === 'canceled' ? 'spoken' : 'unavailable');
    current = { line, finish };
    s.speak(line);
  });
}
