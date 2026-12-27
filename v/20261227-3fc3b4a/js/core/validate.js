// Повна перевірка вмісту за docs/lesson-format.md. Лише для тестів і скриптів: у браузер не підключається.
// Кожна функція повертає список повідомлень українською зі шляхом до поля й ніколи не кидає.
import { NEXT_ONLY, TOPIC_IDS, TRACKS, WEEKS, TENSE_TOPICS, isRepeat, programOf } from './program.js';
import { HEARD } from './course.js';
import { check, lexiconOf, normalize } from './answers.js';
import { VOICE_CODES } from './audio-names.js';
import { validatePractice2, validateRule2, validateVoices2 } from './validate-lesson2.js';

const CYR = /\p{Script=Cyrillic}/u;
const TYPES = ['choose', 'fill', 'fix', 'build', 'translate'];
const KINDS = ['dot', 'habit', 'span', 'arrow'];
const TIMES = ['past', 'now', 'future'];
const BLANK = '___';
const LATIN = /[A-Za-z]/;
const ID_RE = /^[a-z0-9-]+$/;
const DASH = /^[-–—−]+$/;
const DASH_MSG = 'самотнє тире не годиться: нульовий артикль пиши словами, наприклад «без артикля»';
// Назва може бути англійською чи українською, але одне слово не змішує алфавіти.
const mixedWord = s => s.split(/[^\p{L}]+/u).some(w => CYR.test(w) && LATIN.test(w));
const mixed = s => CYR.test(s) && LATIN.test(s);
const sameText = (a, b) => normalize(String(a).replace(/[{}]/g, '')) === normalize(String(b).replace(/[{}]/g, ''));
const hasOwn = (o, k) => Object.hasOwn(o, k);

// Ключі, які дозволені в кожному виді об'єкта; будь-який інший – помилка.
const ALWAYS_IS = new Set(['today', 'tonight', 'tomorrow', 'everyone', 'everybody', 'everything', 'someone', 'somebody', 'something', 'nobody', 'nothing']);
const KEYS = {
  week: ['week', 'title', 'voices', 'basic', 'lessons'],
  nextWeek: ['week', 'title', 'voices', 'claude', 'lessons'],
  word: ['id', 'en', 'uk', 'gap', 'gapUk', 'accept'],
  solo: ['lesson', 'topic', 'title', 'check', 'recap', 'rule', 'practice', 'hard', 'words', 'dialogue', 'speak'],
  solo2: ['lesson', 'topic', 'title', 'check', 'recap', 'rule', 'practice', 'story', 'heard', 'hard', 'words', 'dialogue', 'speak'],
  repeat: ['lesson', 'title', 'practice', 'story', 'heard', 'dialogue', 'speak'],
  step: ['title', 'text', 'examples', 'timeline', 'question'],
  pair: ['lesson', 'title', 'warmup', 'topics', 'infogap', 'roleplay', 'retell', 'game', 'claude'],
  topic: ['id', 'title', 'uk', 'search', 'short', 'table', 'hints', 'compare', 'mistake', 'timeline', 'see'],
  task: ['id', 'type', 'topic', 'why', 'answers', 'wrong', 'ask', 'possessive'],
  byType: { choose: ['text', 'options'], fill: ['text', 'hint'], fix: ['text'], build: ['parts'], translate: ['uk'], dictate: ['say', 'voice', 'uk', 'names'],
    change: ['from', 'do', 'uk'], story: ['text', 'hint'], hear: ['say', 'voice', 'do'], heard: ['text', 'said'] },
};

const isObj = v => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = v => typeof v === 'string' && v.trim() !== '';
const blanks = s => s.split(BLANK).length - 1;

// Збирач повідомлень. Усі перевірки лише додають рядки в out.
function reporter() {
  const out = [];
  const bad = (path, msg) => out.push(`${path}: ${msg}`);
  const obj = (v, path) => {
    if (isObj(v)) return true;
    bad(path, 'потрібен об\'єкт');
    return false;
  };
  const arr = (v, path, min, max = min) => {
    if (!Array.isArray(v)) { bad(path, 'потрібен список'); return false; }
    if (v.length < min || v.length > max) {
      bad(path, min === max ? `має бути рівно ${min}, а є ${v.length}` : `має бути від ${min} до ${max}, а є ${v.length}`);
      return false;
    }
    return true;
  };
  const str = (v, path) => {
    if (isStr(v)) return true;
    bad(path, 'потрібен непорожній рядок');
    return false;
  };
  // Фігурні дужки позначають маркер: парні й без вкладення.
  const braces = (v, path) => {
    if (typeof v !== 'string') return;
    let depth = 0;
    for (const ch of v) {
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      if (depth < 0 || depth > 1) break;
    }
    if (depth !== 0) bad(path, 'фігурні дужки {…} мають бути парні й не вкладені одна в одну');
  };
  const en = (v, path) => {
    if (!str(v, path)) return false;
    if (CYR.test(v)) { bad(path, 'в англійському тексті кирилична літера'); return false; }
    return true;
  };
  const uk = (v, path) => {
    if (!str(v, path)) return false;
    if (!CYR.test(v)) { bad(path, 'тут має бути український текст (немає кириличних літер)'); return false; }
    return true;
  };
  const strList = (v, path, min = 1) => {
    if (!Array.isArray(v) || v.length < min) { bad(path, `потрібен список із ${min === 1 ? 'хоча б одного' : `щонайменше ${min}`} непорожнього рядка`); return false; }
    return v.map((s, i) => str(s, `${path}[${i}]`)).every(Boolean);
  };
  const keys = (o, allowed, path) => {
    if (!isObj(o)) return;
    for (const k of Object.keys(o)) if (!allowed.includes(k)) bad(path ? `${path}.${k}` : k, `неочікуване поле «${k}»; дозволені: ${allowed.join(', ')}`);
  };
  // Об'єкт цього виду: перевіряє ключі й повертає, чи це об'єкт.
  const shape = (o, allowed, path) => { const ok = obj(o, path); if (ok) keys(o, allowed, path); return ok; };
  return { out, bad, obj, arr, str, braces, en, uk, strList, keys, shape };
}

// Скорочення, яких не має бути у відповідях. Присвійне ’s, let's і o'clock дозволені.
const CONTRACTIONS = [
  /\b[a-z]+n't\b/i,
  /\b[a-z]+'(?:m|re|ve|ll|d)\b/i,
  /\b(?:he|she|it|that|there|here|what|who|where|how|when|why)'s\b/i,
];
// Іменник чи ім'я + 's, після якого йде дієслово чи місце: це is, а не присвійне.
// Після них 's – це is, навіть якщо слово є в possessive.
const NEXT_HARD = new Set(['a', 'an', 'the', 'at', 'in', 'on', 'from', 'not', 'here', 'there', 'my', 'your', 'his', 'her', 'our', 'their']);
// Їх знімає possessive: Kate's very old car.
const NEXT_SOFT = new Set(['going', 'very', 'so', 'too']);
// Іменники на -ing після присвійного: Anna's wedding.
const ING_NOUNS = new Set(['wedding', 'building', 'meeting', 'training', 'painting', 'evening', 'morning', 'thing', 'spring']);
// poss: форми, які автор позначив як присвійні (малі літери, апостроф ').
const contraction = (s, poss = new Set()) => {
  const t = s.replace(/[’‘ʼ`´]/g, '\'');
  for (const re of CONTRACTIONS) { const m = re.exec(t); if (m) return m[0]; }
  for (const m of t.matchAll(/\b([a-z]+)'s\b/gi)) {
    if (ALWAYS_IS.has(m[1].toLowerCase()) && !poss.has(m[0].toLowerCase())) return m[0];
  }
  // Наступне слово лише підглядаємо, щоб не з'їсти його: Tom's Anna's at home.
  for (const m of t.matchAll(/\b([a-z]+)'s(?=\s+([a-z]+))/gi)) {
    const next = m[2].toLowerCase();
    if (m[1].toLowerCase() === 'let') continue;
    if (NEXT_HARD.has(next)) return `${m[1]}'s`;
    if (poss.has(`${m[1]}'s`.toLowerCase())) continue;
    if (NEXT_SOFT.has(next) || (m[1].toLowerCase() === 'name' && /^[A-Z]/.test(m[2])) || (next.length >= 5 && next.endsWith('ing') && !ING_NOUNS.has(next))) return `${m[1]}'s`;
  }
  return null;
};

function timeline(r, tl, path, tenseOk = true, tenseName = '') {
  if (!tenseOk) r.bad(path, `лінія часу лише в темах про час (TENSE_TOPICS), а «${tenseName}» не така`);
  if (!r.shape(tl, ['events'], path)) return;
  if (!Array.isArray(tl.events) || tl.events.length === 0) { r.bad(`${path}.events`, 'потрібна хоча б одна подія'); return; }
  tl.events.forEach((ev, i) => {
    const p = `${path}.events[${i}]`;
    if (!r.shape(ev, ['kind', 'at', 'to', 'en', 'uk'], p)) return;
    if (!KINDS.includes(ev.kind)) r.bad(`${p}.kind`, `має бути ${KINDS.join(', ')}`);
    if (!TIMES.includes(ev.at)) r.bad(`${p}.at`, `має бути ${TIMES.join(', ')}`);
    if (ev.to !== undefined && !TIMES.includes(ev.to)) r.bad(`${p}.to`, `якщо є, має бути ${TIMES.join(', ')}`);
    if ((ev.kind === 'span' || ev.kind === 'arrow') && ev.to === undefined) r.bad(`${p}.to`, `для ${ev.kind} потрібне to`);
    else if (TIMES.includes(ev.at) && TIMES.includes(ev.to) && TIMES.indexOf(ev.to) < TIMES.indexOf(ev.at)) r.bad(`${p}.to`, 'to не може бути раніше за at');
    r.en(ev.en, `${p}.en`);
    r.uk(ev.uk, `${p}.uk`);
  });
}

// ctx: { ids, prefix, lexicon, types, program, week, talk }. Пише в r, повертає нічого. talk – запитання до діалогу: choose без text.
// allow: Set дозволених тем або null (будь-яка тема програми).
function validateTask(r, t, path, ctx, allow = null) {
  if (!r.obj(t, path)) return;
  const before = r.out.length;
  r.keys(t, [...KEYS.task, ...(KEYS.byType[t.type] ?? Object.values(KEYS.byType).flat())], path);
  if (r.str(t.id, `${path}.id`)) {
    if (!t.id.startsWith(ctx.prefix)) r.bad(`${path}.id`, `id має починатися з «${ctx.prefix}»`);
    else if (!ID_RE.test(t.id)) r.bad(`${path}.id`, 'id може містити лише a-z, 0-9 і дефіс');
    else if (ctx.ids.has(t.id)) r.bad(`${path}.id`, `id «${t.id}» уже є в ${ctx.ids.get(t.id)}`);
    else ctx.ids.set(t.id, path);
  }
  if (!ctx.types.includes(t.type)) r.bad(`${path}.type`, `має бути ${ctx.types.join(' або ')}, а є ${t.type}`);
  if (!(ctx.program.topicIds.includes(t.topic) || TOPIC_IDS.includes(t.topic))) r.bad(`${path}.topic`, `тема «${t.topic}» немає серед тем програми`);
  else if (allow && !allow.has(t.topic)) r.bad(`${path}.topic`, `тут має бути ${[...allow].length === 1 ? `«${[...allow][0]}»` : `тема заняття або раніша за неї`}, а є «${t.topic}»`);
  if (!isStr(t.why)) r.bad(`${path}.why`, 'потрібне непорожнє пояснення');
  else r.uk(t.why, `${path}.why`);
  // Запитання до діалогу в next – англійською, решта ask українською.
  if (t.ask !== undefined || ctx.talk) (ctx.talk && ctx.program.track === 'next' ? r.en : r.uk)(t.ask, `${path}.ask`);
  const choose = t.type === 'choose';

  const apos = x => x.replace(/[’‘ʼ`´]/g, '\'').toLowerCase();
  const poss = new Set();
  if (t.possessive !== undefined) {
    const pp = `${path}.possessive`;
    if (!Array.isArray(t.possessive) || t.possessive.length === 0) r.bad(pp, 'потрібен непорожній список форм, наприклад ["Kate\'s"]');
    else {
      const inAnswers = Array.isArray(t.answers) ? t.answers.filter(a => typeof a === 'string').map(apos).join(' ') : '';
      t.possessive.forEach(f => {
        if (!isStr(f) || !/['’ʼ‘`´]s$/i.test(f.trim())) r.bad(pp, `«${f}» має закінчуватися на 's`);
        else if (!new RegExp(`(^|[^a-z])${apos(f.trim()).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`).test(inAnswers)) r.bad(pp, `«${f}» немає в жодній з answers`);
        else poss.add(apos(f.trim()));
      });
    }
  }
  const curly = (v, p) => { if (typeof v === 'string' && /[{}]/.test(v)) r.bad(p, 'фігурні дужки {} у вправі не потрібні'); };
  for (const k of ['text', 'why', 'uk', 'hint', 'say', 'said', 'from', 'do']) curly(t[k], `${path}.${k}`);
  if (Array.isArray(t.answers)) t.answers.forEach((a, i) => curly(a, `${path}.answers[${i}]`));

  // answers
  const answersOk = Array.isArray(t.answers) && t.answers.length > 0;
  if (!answersOk) r.bad(`${path}.answers`, 'потрібна хоча б одна відповідь');
  else {
    t.answers.forEach((a, i) => {
      const p = `${path}.answers[${i}]`;
      if (!r.str(a, p)) return;
      if (DASH.test(a.trim())) { r.bad(p, DASH_MSG); return; }
      if (t.answers.findIndex(b => typeof b === 'string' && normalize(b) === normalize(a)) < i) r.bad(p, 'відповідь повторюється');
      if (choose) { if (mixed(a)) r.bad(p, 'літери змішані: латиниця й кирилиця в одному слові'); return; }
      if (CYR.test(a)) { r.bad(p, 'у відповіді кирилиця: відповіді англійською'); return; }
      const c = contraction(a, poss);
      if (c) r.bad(p, `скорочення «${c}»: у відповідях пиши повні форми (is not, I am; check сам приймає скорочення); якщо це належність (Kate's cooking), додай слово в possessive`);
    });
  }
  // wrong
  const wrongOk = isObj(t.wrong);
  if (!wrongOk) r.bad(`${path}.wrong`, 'потрібен об\'єкт (може бути порожнім)');
  else {
    for (const [key, why] of Object.entries(t.wrong)) {
      if (!isStr(why)) r.bad(`${path}.wrong`, `пояснення до «${key}» порожнє`);
      else if (!CYR.test(why)) r.bad(`${path}.wrong`, `пояснення до «${key}» має бути українською`);
      if (!isStr(key)) r.bad(`${path}.wrong`, 'ключ не може бути порожнім');
    }
  }

  // за типом
  if (choose) {
    const opts = t.options;
    let optsOk = Array.isArray(opts) && opts.length >= 2 && opts.length <= 4 && opts.every(isStr);
    if (!optsOk) r.bad(`${path}.options`, 'має бути від 2 до 4 непорожніх варіантів');
    else {
      opts.forEach((o, i) => {
        if (DASH.test(o.trim())) r.bad(`${path}.options[${i}]`, DASH_MSG);
        else if (mixed(o)) r.bad(`${path}.options[${i}]`, 'літери змішані: латиниця й кирилиця в одному варіанті');
      });
    }
    if (optsOk && new Set(opts.map(normalize)).size !== opts.length) { r.bad(`${path}.options`, 'варіанти повторюються'); optsOk = false; }
    if (ctx.talk) { if (t.text !== undefined) r.bad(`${path}.text`, 'у запитанні до діалогу text немає: саме запитання в ask'); }
    else if (!isStr(t.text)) r.bad(`${path}.text`, 'потрібен непорожній рядок');
    else {
      if (blanks(t.text) > 1) r.bad(`${path}.text`, `має бути один ${BLANK} або жодного (запитання на розуміння)`);
      if (CYR.test(t.text)) r.bad(`${path}.text`, 'у тексті вправи кирилиця');
      if (blanks(t.text) === 0 && t.ask === undefined) r.bad(`${path}.ask`, 'для запитання без ___ потрібне ask');
    }
    if (answersOk && t.answers.length !== 1) r.bad(`${path}.answers`, 'має бути одна правильна відповідь');
    if (optsOk) {
      const set = new Set(opts.map(normalize));
      if (answersOk && isStr(t.answers[0]) && !set.has(normalize(t.answers[0]))) r.bad(`${path}.answers`, `«${t.answers[0]}» немає серед options`);
      if (wrongOk) {
        for (const key of Object.keys(t.wrong)) {
          if (!set.has(normalize(key))) r.bad(`${path}.wrong`, `ключ «${key}» немає серед options`);
          else if (answersOk && normalize(key) === normalize(t.answers[0])) r.bad(`${path}.wrong`, `ключ «${key}» збігається з правильною відповіддю`);
        }
      }
    }
  } else if (t.type === 'fill' || t.type === 'story' || t.type === 'heard') {
    if (!isStr(t.text)) r.bad(`${path}.text`, 'потрібен непорожній рядок');
    else if (blanks(t.text) !== 1) r.bad(`${path}.text`, `має бути рівно один ${BLANK}`);
    else {
      if (CYR.test(t.text)) r.bad(`${path}.text`, 'у тексті вправи кирилиця');
      // Вписується лише пропуск: якщо відповідь переказує решту речення, це не fill.
      const rest = normalize(t.text.replace(BLANK, ' ')).split(' ').filter(Boolean);
      if (rest.length >= 2 && answersOk) {
        t.answers.forEach((a, i) => {
          if (typeof a !== 'string') return;
          let k = 0;
          for (const w of normalize(a).split(' ')) if (w === rest[k]) k++;
          if (k === rest.length) r.bad(`${path}.answers[${i}]`, 'відповідь повторює решту речення: вписується лише те, що на місці ___');
        });
      }
    }
    if (t.hint !== undefined) {
      if (!isStr(t.hint)) r.bad(`${path}.hint`, 'підказка, якщо є, не може бути порожньою');
      else if (CYR.test(t.hint)) r.bad(`${path}.hint`, 'у підказці кирилиця: підказка англійською');
    }
    if (t.type === 'heard') {
      if (t.said !== undefined) r.en(t.said, `${path}.said`);
      const spoken = t.said ?? t.answers?.[0]; // саме це звучить у записі
      if (/\d/.test(`${t.text} ${spoken}`)) r.bad(`${path}.text`, 'цифр в історії на слух немає: числа словами');
      const max = ctx.program.track === 'base' && ctx.week < 5 ? 3 : 4;
      const size = isStr(spoken) ? spoken.trim().split(/\s+/).length : 0;
      if (size < 2 || size > max) r.bad(`${path}.${t.said === undefined ? 'answers[0]' : 'said'}`, `у пропуску має звучати від 2 до ${max} слів, а є ${size}`);
    }
  } else if (t.type === 'fix') {
    if (r.en(t.text, `${path}.text`) && blanks(t.text) > 0) r.bad(`${path}.text`, `у fix немає ${BLANK}: це речення з помилкою`);
  } else if (t.type === 'build') {
    if (!Array.isArray(t.parts) || t.parts.length < 3 || !t.parts.every(isStr)) r.bad(`${path}.parts`, 'потрібен список щонайменше з 3 непорожніх шматків');
    else if (t.parts.some(p => CYR.test(p))) r.bad(`${path}.parts`, 'у шматках кирилиця');
  } else if (t.type === 'translate') {
    r.uk(t.uk, `${path}.uk`);
  } else if (t.type === 'dictate') {
    const [min, max] = DICTATE_WORDS[ctx.program.track];
    r.uk(t.uk, `${path}.uk`);
    const voices = ctx.week === 1 ? ['f', 'm'] : AMERICAN;
    if (!voices.includes(t.voice)) r.bad(`${path}.voice`, `має бути ${voices.join(' або ')}: у диктанті голос американський`);
    if (wrongOk && !Object.keys(t.wrong).length) r.bad(`${path}.wrong`, 'диктант ловить щонайменше одну помилку слуху: впиши її сюди');
    if (r.en(t.say, `${path}.say`)) {
      const size = t.say.trim().split(/\s+/).length;
      if (/\d/.test(t.say)) r.bad(`${path}.say`, 'цифр у диктанті немає: числа словами');
      if (size < min || size > max) r.bad(`${path}.say`, `має бути від ${min} до ${max} слів, а є ${size}`);
      if (t.names !== undefined && r.strList(t.names, `${path}.names`)) {
        const heard = ` ${normalize(t.say).replace(/'s\b/g, '')} `;
        t.names.forEach(name => { if (!heard.includes(` ${normalize(name)} `)) r.bad(`${path}.names`, `«${name}» немає в say`); });
      }
    }
  } else if (t.type === 'change' || t.type === 'hear') {
    const given = t.type === 'hear' ? 'say' : 'from';
    r.uk(t.do, `${path}.do`);
    if (t.type === 'change' && t.uk !== undefined) r.uk(t.uk, `${path}.uk`);
    if (r.en(t[given], `${path}.${given}`) && t.type === 'hear') {
      const [min, max] = HEAR_WORDS[ctx.program.track];
      const size = t.say.trim().split(/\s+/).length;
      if (/\d/.test(t.say)) r.bad(`${path}.say`, 'цифр у записі немає: числа словами');
      if (size < min || size > max) r.bad(`${path}.say`, `має бути від ${min} до ${max} слів, а є ${size}`);
    }
    if (t.type === 'hear') {
      if (!VOICE_CODES.includes(t.voice)) r.bad(`${path}.voice`, `має бути ${VOICE_CODES.join(', ')}`);
      if (wrongOk && !Object.keys(t.wrong).length) r.bad(`${path}.wrong`, 'впиши щонайменше одну передбачену помилку з поясненням');
    }
  }

  // Далі дивимось на поведінку check лише коли форма завдання вже правильна.
  if (r.out.length > before || !answersOk) return;
  const lex = ctx.lexicon;
  const verdictOf = text => { try { return check(t, text, lex).verdict; } catch { return 'error'; } };
  t.answers.forEach((a, i) => {
    const v = verdictOf(a);
    if (v !== 'right') r.bad(`${path}.answers[${i}]`, `check дає «${v}», а має бути right`);
  });
  if (t.type === 'dictate' && verdictOf(t.say) !== 'right') r.bad(`${path}.say`, `check дає «${verdictOf(t.say)}», а має бути right: say і answers – те саме речення`);
  if (t.said !== undefined && verdictOf(t.said) !== 'right') r.bad(`${path}.said`, `check дає «${verdictOf(t.said)}», а має бути right: said – та сама відповідь, лише так, як вона звучить`);
  for (const given of ['say', 'from']) {
    if ((t.type === 'hear' || t.type === 'change') && t[given] !== undefined && verdictOf(t[given]) === 'right') r.bad(`${path}.${given}`, 'завдання нічого не змінює: це речення вже є правильною відповіддю');
  }
  if (wrongOk) {
    for (const key of Object.keys(t.wrong)) {
      const v = verdictOf(key);
      if (v !== 'wrong') r.bad(`${path}.wrong`, `ключ «${key}» дає «${v}», а має бути wrong`);
    }
  }
  if (t.type === 'fix' && verdictOf(t.text) === 'right') r.bad(`${path}.text`, 'у fix текст має містити помилку, а він уже правильний');
  if (t.type === 'build') {
    const words = s => normalize(s).split(' ').filter(Boolean).sort().join(' ');
    const mine = words(t.parts.join(' '));
    if (!t.answers.some(a => words(a) === mine)) r.bad(`${path}.parts`, 'зі шматків не складається жодна з відповідей (слова мають збігатися)');
    else if (verdictOf(t.parts.join(' ')) === 'right') r.bad(`${path}.parts`, 'шматки вже стоять у правильному порядку: перемішай їх');
  }
}

function validateWord(r, w, path, ctx) {
  if (!r.shape(w, KEYS.word, path)) return;
  if (r.str(w.id, `${path}.id`)) {
    if (!w.id.startsWith(ctx.prefix)) r.bad(`${path}.id`, `id має починатися з «${ctx.prefix}»`);
    else if (!ID_RE.test(w.id)) r.bad(`${path}.id`, 'id може містити лише a-z, 0-9 і дефіс');
    else if (ctx.ids.has(w.id)) r.bad(`${path}.id`, `id «${w.id}» уже є в ${ctx.ids.get(w.id)}`);
    else ctx.ids.set(w.id, path);
  }
  if (r.en(w.en, `${path}.en`)) {
    const key = w.en.trim().toLowerCase().replace(/\s+/g, ' ');
    if (ctx.enSeen.has(key)) r.bad(`${path}.en`, `«${w.en}» уже є в ${ctx.enSeen.get(key)}`);
    else ctx.enSeen.set(key, `${path}.en`);
  }
  r.uk(w.uk, `${path}.uk`);
  if (r.en(w.gap, `${path}.gap`)) {
    if (!/^[^[\]]*\[[^[\]]+\][^[\]]*$/.test(w.gap)) r.bad(`${path}.gap`, 'у gap мають бути рівно одні квадратні дужки з текстом: I [am] here');
  }
  r.uk(w.gapUk, `${path}.gapUk`);
  if (w.accept !== undefined) r.strList(w.accept, `${path}.accept`);
}

// Скільки слів у диктанті.
const DICTATE_WORDS = { base: [4, 8], next: [6, 12] };
// Скільки слів у реченні «Почуй і зміни».
const HEAR_WORDS = { base: [3, 9], next: [5, 12] };
// Британські голоси диктантів не читають: вимова там не має збивати.
const AMERICAN = VOICE_CODES.filter(v => !v.endsWith('4'));
// Скільки вправ якого типу в уроці доріжки next.
const NEXT_PRACTICE = [['choose', 4], ['fill|fix|build', 6], ['translate', 8]];
// Вправи: перші OWN_PRACTICE на тему заняття, решта – вона ж або раніші (змішування з пройденим).
const PRACTICE = 24;
const OWN_PRACTICE = 12;
// Друга половина: аркуші по PAGE вправ, на кожному два диктанти.
const PAGE = 4;

// Правило й вправи тижня 1.
function validateFirst(r, l, path, ctx, { own, earlier, planned }) {
  const next = ctx.program.track === 'next';
  if (r.arr(l.rule, `${path}.rule`, 3, next ? 3 : 5)) {
    l.rule.forEach((step, n) => {
      const p = `${path}.rule[${n}]`;
      if (!r.shape(step, KEYS.step, p)) return;
      if (r.str(step.title, `${p}.title`)) {
        r.braces(step.title, `${p}.title`);
        if (mixedWord(step.title)) r.bad(`${p}.title`, 'у слові змішані латиниця й кирилиця (схожі літери)');
      }
      if (r.strList(step.text, `${p}.text`)) step.text.forEach((s, k) => { if (r.uk(s, `${p}.text[${k}]`)) r.braces(s, `${p}.text[${k}]`); });
      if (!Array.isArray(step.examples) || step.examples.length === 0) r.bad(`${p}.examples`, 'потрібен хоча б один приклад');
      else {
        step.examples.forEach((ex, k) => {
          const q = `${p}.examples[${k}]`;
          if (!r.shape(ex, ['en', 'uk'], q)) return;
          r.en(ex.en, `${q}.en`); r.uk(ex.uk, `${q}.uk`);
          r.braces(ex.en, `${q}.en`); r.braces(ex.uk, `${q}.uk`);
        });
      }
      if (step.timeline !== undefined) timeline(r, step.timeline, `${p}.timeline`, !planned || TENSE_TOPICS.has(planned), planned);
      validateTask(r, step.question, `${p}.question`, ctx, own);
    });
  }
  if (r.arr(l.practice, `${path}.practice`, PRACTICE)) l.practice.forEach((t, n) => validateTask(r, t, `${path}.practice[${n}]`, { ...ctx, types: [...ctx.types, 'dictate'] }, n < OWN_PRACTICE ? own : earlier));
  if (Array.isArray(l.practice) && l.practice.length === PRACTICE) {
    const dictated = list => list.filter(t => isObj(t) && t.type === 'dictate');
    l.practice.slice(0, OWN_PRACTICE).forEach((t, n) => { if (isObj(t) && t.type === 'dictate') r.bad(`${path}.practice[${n}].type`, `серед перших ${OWN_PRACTICE} вправ диктантів немає`); });
    for (let at = OWN_PRACTICE; at < PRACTICE; at += PAGE) {
      const have = dictated(l.practice.slice(at, at + PAGE)).length;
      if (have !== 2) r.bad(`${path}.practice`, `вправи ${at + 1}–${at + PAGE}: диктантів ${have}, а має бути 2`);
    }
    for (const voice of ['f', 'm']) {
      const have = dictated(l.practice).filter(t => t.voice === voice).length;
      if (have !== 3) r.bad(`${path}.practice`, `диктантів, де голос ${voice}: ${have}, а має бути 3`);
    }
  }
  if (next && Array.isArray(l.practice) && l.practice.length === PRACTICE) {
    for (const [types, want] of NEXT_PRACTICE) {
      const have = l.practice.filter(t => isObj(t) && types.split('|').includes(t.type)).length;
      if (have !== want) r.bad(`${path}.practice`, `${types}: ${have}, а має бути ${want}`);
    }
  }
}

function validateSolo(r, l, i, ctx, week) {
  const next = ctx.program.track === 'next';
  const path = `lessons[${i}]`;
  const second = week >= 2; // тижні з 2-го мають свій формат вправ і правила
  const repeat = isRepeat(week);
  if (!r.shape(l, repeat ? KEYS.repeat : second ? KEYS.solo2 : KEYS.solo, path)) return;
  if (l.lesson !== i + 1) r.bad(`${path}.lesson`, `номер має бути ${i + 1}`);
  if (r.str(l.title, `${path}.title`) && mixedWord(l.title)) r.bad(`${path}.title`, 'у слові змішані латиниця й кирилиця (схожі літери)');
  const planned = ctx.program.weeks[week - 1]?.lessons[i]?.topic ?? null;
  if (planned) { if (l.topic !== planned) r.bad(`${path}.topic`, `за програмою тут «${planned}», а є ${JSON.stringify(l.topic)}`); }
  const { topicIds, topicWeek } = ctx.program;
  // Тема заняття; у тижнях закріплення – будь-яка вже вивчена. У next основи відомі, крім тем, які там ще попереду.
  const learned = new Set([...topicIds, ...(next ? TOPIC_IDS : [])].filter(id => !(topicWeek(id) >= week)));
  const own = planned ? new Set([planned]) : learned;
  const earlier = planned ? new Set([...topicIds.slice(0, topicIds.indexOf(planned) + 1), ...(next ? TOPIC_IDS : [])]) : learned;

  if (!repeat && r.arr(l.check, `${path}.check`, 3)) l.check.forEach((t, n) => validateTask(r, t, `${path}.check[${n}]`, ctx, own));
  // Повторення правила попереднього заняття: урок 1 – за уроком 3 минулого тижня. Немає теми там – будь-яка раніша.
  if (l.recap !== undefined) {
    const before = i > 0 ? ctx.program.weeks[week - 1]?.lessons[i - 1] : ctx.program.weeks[week - 2]?.lessons[2];
    if (!before) r.bad(`${path}.recap`, 'попереднього заняття немає, тож і повторювати нічого');
    else if (r.arr(l.recap, `${path}.recap`, 6)) {
      const prev = before.topic ? new Set([before.topic]) : earlier;
      l.recap.forEach((t, n) => {
        validateTask(r, t, `${path}.recap[${n}]`, ctx, prev);
        if (isObj(t) && t.type === 'choose') r.bad(`${path}.recap[${n}].type`, 'у повторенні правила немає choose: форму згадують самі');
      });
    }
  }
  if (next && Array.isArray(l.check)) {
    l.check.forEach((t, n) => { if (isObj(t) && t.type !== 'translate') r.bad(`${path}.check[${n}].type`, 'у доріжці next перевірка – лише translate'); });
  }
  if (second) {
    const tools = {
      task: (t, p, allow, types = ctx.types) => validateTask(r, t, p, { ...ctx, types }, allow),
      timeline: (tl, p) => timeline(r, tl, p, !planned || TENSE_TOPICS.has(planned), planned),
      own, earlier, track: ctx.program.track, week,
    };
    if (!repeat) validateRule2(r, l.rule, `${path}.rule`, tools);
    validatePractice2(r, l, path, tools);
  } else validateFirst(r, l, path, ctx, { own, earlier, planned });
  if (!repeat && r.arr(l.hard, `${path}.hard`, 10)) l.hard.forEach((t, n) => validateTask(r, t, `${path}.hard[${n}]`, ctx, own));
  if (!repeat && r.arr(l.words, `${path}.words`, 10)) {
    l.words.forEach((w, n) => validateWord(r, w, `${path}.words[${n}]`, ctx));
  }
  const d = l.dialogue;
  if (r.shape(d, ['title', 'lines', 'questions'], `${path}.dialogue`)) {
    if (r.arr(d.questions, `${path}.dialogue.questions`, 3)) {
      d.questions.forEach((t, n) => validateTask(r, t, `${path}.dialogue.questions[${n}]`, { ...ctx, types: ['choose'], talk: true }, own));
    }
    r.str(d.title, `${path}.dialogue.title`);
    if (r.arr(d.lines, `${path}.dialogue.lines`, 6, 10)) {
      const who = new Set();
      d.lines.forEach((line, n) => {
        const p = `${path}.dialogue.lines[${n}]`;
        if (!r.shape(line, ['who', 'en', 'uk'], p)) return;
        if (r.str(line.who, `${p}.who`)) {
          who.add(line.who);
          if (ctx.voices && !hasOwn(ctx.voices, line.who)) r.bad(`${p}.who`, `«${line.who}» немає серед voices`);
        }
        r.en(line.en, `${p}.en`); r.uk(line.uk, `${p}.uk`);
      });
      if (who.size < 2) r.bad(`${path}.dialogue.lines`, 'у діалозі мають говорити щонайменше двоє');
    }
  }
  if (r.arr(l.speak, `${path}.speak`, 2)) {
    l.speak.forEach((s, n) => {
      const p = `${path}.speak[${n}]`;
      const story = next && n === 1; // розповідь за планом
      if (!r.shape(s, ['q', 'sample', 'self', ...(story ? ['points'] : [])], p)) return;
      if (story && r.arr(s.points, `${p}.points`, 3, 5)) s.points.forEach((x, k) => r.uk(x, `${p}.points[${k}]`));
      r.en(s.q, `${p}.q`); r.en(s.sample, `${p}.sample`);
      if (r.arr(s.self, `${p}.self`, 2)) s.self.forEach((x, k) => r.uk(x, `${p}.self[${k}]`));
    });
  }
}

// Закріплення: кожна тема своєї частини має письмову вправу хоча б в одному з трьох уроків.
function validatePart(r, week, n, { topicIds, topicWeek }) {
  const used = new Set(week.lessons.slice(0, 3).flatMap(l => (Array.isArray(l?.practice) ? l.practice : [])).filter(t => isObj(t) && !HEARD.has(t.type)).map(t => t.topic));
  const forgotten = topicIds.filter(id => topicWeek(id) < n && topicWeek(id) > n - 5 && !used.has(id));
  if (forgotten.length) r.bad('lessons', `немає письмових вправ на теми частини: ${forgotten.join(', ')}`);
}

function validatePair(r, l, i, ctx, week) {
  const path = `lessons[${i}]`;
  if (!r.shape(l, KEYS.pair, path)) return;
  if (l.lesson !== 4) r.bad(`${path}.lesson`, 'номер має бути 4');
  r.uk(l.title, `${path}.title`);
  if (r.shape(l.warmup, TRACKS, `${path}.warmup`)) {
    for (const track of TRACKS) {
      const p = `${path}.warmup.${track}`;
      if (!r.arr(l.warmup[track], p, 5)) continue;
      l.warmup[track].forEach((s, n) => {
        if (!r.shape(s, ['uk', 'en'], `${p}[${n}]`)) return;
        r.uk(s.uk, `${p}[${n}].uk`); r.en(s.en, `${p}[${n}].en`);
      });
    }
  }
  if (r.shape(l.topics, TRACKS, `${path}.topics`)) {
    for (const track of TRACKS) {
      const p = `${path}.topics.${track}`;
      const ids = l.topics[track];
      const { weeks, topicIds } = programOf({ track });
      if (!r.arr(ids, p, 3)) continue;
      ids.forEach((id, n) => { if (!topicIds.includes(id)) r.bad(`${p}[${n}]`, `тема «${id}» немає серед тем програми`); });
      // Розмова повторює рівно три теми тижня цієї доріжки, у будь-якому порядку.
      const own = (weeks[week - 1]?.lessons ?? []).map(x => x.topic).filter(Boolean);
      if (own.length === 3 && (new Set(ids).size !== 3 || !ids.every(id => own.includes(id)))) {
        r.bad(p, `мають бути рівно три теми тижня: ${own.join(', ')} (у будь-якому порядку, без повторів)`);
      }
    }
  }
  // Опори має лише сторона 0 (основи), у сторони 1 список порожній.
  const support = (list, p, n) => {
    if (n === 0) r.strList(list, p);
    else if (!Array.isArray(list) || list.length) r.bad(p, 'має бути порожній список: сторона 1 говорить без опор');
  };
  const g = l.infogap;
  if (r.shape(g, ['goal', 'sides', 'answer'], `${path}.infogap`)) {
    r.uk(g.goal, `${path}.infogap.goal`);
    if (r.arr(g.sides, `${path}.infogap.sides`, 2)) {
      g.sides.forEach((s, n) => {
        const p = `${path}.infogap.sides[${n}]`;
        if (!r.shape(s, ['name', 'facts', 'ask'], p)) return;
        if (r.str(s.name, `${p}.name`) && g.sides.findIndex(o => isObj(o) && o.name === s.name) < n) r.bad(`${p}.name`, 'назва повторюється: боки мають різні назви');
        r.strList(s.facts, `${p}.facts`); support(s.ask, `${p}.ask`, n);
      });
    }
    r.strList(g.answer, `${path}.infogap.answer`);
  }
  const rp = l.roleplay;
  if (r.shape(rp, ['scene', 'roles'], `${path}.roleplay`)) {
    r.uk(rp.scene, `${path}.roleplay.scene`);
    if (r.arr(rp.roles, `${path}.roleplay.roles`, 2)) {
      rp.roles.forEach((s, n) => {
        const p = `${path}.roleplay.roles[${n}]`;
        if (!r.shape(s, ['name', 'goals', 'phrases'], p)) return;
        r.str(s.name, `${p}.name`); r.strList(s.goals, `${p}.goals`); support(s.phrases, `${p}.phrases`, n);
      });
    }
  }
  const rt = l.retell;
  if (r.shape(rt, ['task', 'points'], `${path}.retell`)) {
    r.uk(rt.task, `${path}.retell.task`);
    if (r.arr(rt.points, `${path}.retell.points`, 3, 5)) rt.points.forEach((x, n) => r.uk(x, `${path}.retell.points[${n}]`));
  }
  const game = l.game;
  if (r.shape(game, ['title', 'minutes', 'text'], `${path}.game`)) {
    r.str(game.title, `${path}.game.title`);
    if (!Number.isInteger(game.minutes) || game.minutes < 10 || game.minutes > 15) r.bad(`${path}.game.minutes`, 'має бути ціле число хвилин від 10 до 15');
    r.strList(game.text, `${path}.game.text`);
  }
  r.str(l.claude, `${path}.claude`);
}

// track – доріжка файлу: content/week-NN.json – base, content/next/week-NN.json – next (лише уроки 1–3, без базових слів).
export function validateWeek(week, track = 'base') {
  const r = reporter();
  const next = track === 'next';
  try {
    if (!isObj(week)) return ['(корінь): тиждень має бути об\'єктом'];
    const n = week.week;
    if (!Number.isInteger(n) || n < 1 || n > WEEKS.length) r.bad('week', `потрібне ціле число від 1 до ${WEEKS.length}`);
    r.keys(week, next ? KEYS.nextWeek : KEYS.week, '');
    r.uk(week.title, 'title');
    let voices = null;
    if (r.obj(week.voices, 'voices')) {
      voices = week.voices;
      const codes = n >= 2 ? VOICE_CODES : ['f', 'm'];
      for (const [name, v] of Object.entries(voices)) if (!codes.includes(v)) r.bad(`voices.${name}`, `має бути ${codes.join(' або ')}`);
    }
    const prefix = `${next ? 'n' : 'w'}${n}-`;
    const ids = new Map();
    const lexicon = lexiconOf(week);
    const ctx = { ids, prefix, lexicon, types: TYPES, voices, enSeen: new Map(), program: programOf({ track }), week: n };
    if (next) r.uk(week.claude, 'claude');
    else if (r.arr(week.basic, 'basic', ...(isRepeat(n) ? [0] : [20, 30]))) {
      week.basic.forEach((w, i) => validateWord(r, w, `basic[${i}]`, ctx));
    }
    if (r.arr(week.lessons, 'lessons', next ? 3 : 4)) {
      week.lessons.forEach((l, i) => (i < 3 ? validateSolo(r, l, i, ctx, n) : validatePair(r, l, i, ctx, n)));
      if (n >= 2) validateVoices2(r, week);
      if (isRepeat(n)) validatePart(r, week, n, ctx.program);
    }
  } catch (err) {
    r.bad('(перевірка)', `неочікувана помилка: ${err.message}`);
  }
  return r.out;
}

const checkTopic = (r, t, path) => {
  if (!r.shape(t, KEYS.topic, path)) return;
  r.str(t.title, `${path}.title`);
  r.uk(t.uk, `${path}.uk`);
  r.strList(t.search, `${path}.search`);
  if (r.str(t.short, `${path}.short`)) r.braces(t.short, `${path}.short`);
  if (r.shape(t.table, ['head', 'rows'], `${path}.table`)) {
    const head = t.table.head;
    const headOk = r.strList(head, `${path}.table.head`);
    if (Array.isArray(head)) head.forEach((c, i) => r.braces(c, `${path}.table.head[${i}]`));
    if (!Array.isArray(t.table.rows) || t.table.rows.length === 0) r.bad(`${path}.table.rows`, 'потрібен хоча б один рядок');
    else {
      t.table.rows.forEach((row, i) => {
        const p = `${path}.table.rows[${i}]`;
        if (!Array.isArray(row)) { r.bad(p, 'рядок має бути списком комірок'); return; }
        if (headOk && row.length !== head.length) r.bad(p, `комірок ${row.length}, а в head ${head.length}`);
        row.forEach((c, k) => { if (r.str(c, `${p}[${k}]`)) r.braces(c, `${p}[${k}]`); });
      });
    }
  }
  if (r.strList(t.hints, `${path}.hints`)) t.hints.forEach((h, i) => r.braces(h, `${path}.hints[${i}]`));
  if (r.arr(t.compare, `${path}.compare`, 2)) {
    t.compare.forEach((c, i) => {
      const p = `${path}.compare[${i}]`;
      if (!r.shape(c, ['en', 'uk'], p)) return;
      r.en(c.en, `${p}.en`); r.uk(c.uk, `${p}.uk`); r.braces(c.en, `${p}.en`); r.braces(c.uk, `${p}.uk`);
      if (isStr(c.en) && t.compare.findIndex(o => isObj(o) && sameText(o.en, c.en)) < i) r.bad(p, 'en повторюється в compare: речення мають відрізнятися');
    });
  }
  const m = t.mistake;
  if (r.shape(m, ['wrong', 'right', 'why'], `${path}.mistake`)) {
    r.en(m.wrong, `${path}.mistake.wrong`); r.en(m.right, `${path}.mistake.right`); r.uk(m.why, `${path}.mistake.why`);
    for (const k of ['wrong', 'right', 'why']) r.braces(m[k], `${path}.mistake.${k}`);
    if (isStr(m.wrong) && isStr(m.right) && sameText(m.wrong, m.right)) r.bad(`${path}.mistake.right`, 'right збігається з wrong: помилка має відрізнятися від правильного');
  }
  if (t.timeline !== undefined) timeline(r, t.timeline, `${path}.timeline`, TENSE_TOPICS.has(t.id), t.id);
  if (r.arr(t.see, `${path}.see`, 1, 3)) {
    t.see.forEach((id, i) => {
      const p = `${path}.see[${i}]`;
      if (!TOPIC_IDS.includes(id)) r.bad(p, `тема «${id}» немає серед тем програми`);
      else if (id === t.id) r.bad(p, 'тема не може посилатися сама на себе');
      else if (t.see.indexOf(id) !== i) r.bad(p, `«${id}» повторюється`);
    });
  }
};

export function validateGrammar(g) {
  const r = reporter();
  try {
    if (!isObj(g)) return ['(корінь): граматика має бути об\'єктом'];
    r.keys(g, ['topics', 'more', 'irregular', 'prepositions', 'marks'], '');
    if (r.arr(g.topics, 'topics', TOPIC_IDS.length)) {
      g.topics.forEach((t, i) => {
        const p = `topics[${i}]`;
        if (isObj(t) && t.id !== TOPIC_IDS[i]) r.bad(`${p}.id`, `тут має бути «${TOPIC_IDS[i]}» (порядок програми), а є ${JSON.stringify(t.id)}`);
        checkTopic(r, t, p);
      });
    }
    // Сторінки тем, які є лише в next: додаються разом зі своїми тижнями, у порядку програми.
    if (g.more !== undefined && r.arr(g.more, 'more', 1, NEXT_ONLY.length)) {
      let last = -1;
      g.more.forEach((t, i) => {
        const at = NEXT_ONLY.indexOf(t?.id);
        if (at < 0) r.bad(`more[${i}].id`, `«${t?.id}» не є темою лише доріжки next`);
        else if (at <= last) r.bad(`more[${i}].id`, `«${t.id}» не на місці: порядок як у програмі next, без повторів`);
        last = Math.max(last, at);
        checkTopic(r, t, `more[${i}]`);
      });
    }
    // Слова-маркери для карти часів: лише теми про час.
    if (g.marks !== undefined && r.arr(g.marks, 'marks', 1, 200)) {
      g.marks.forEach((m, i) => {
        const p = `marks[${i}]`;
        if (!r.shape(m, ['topic', 'mark', 'take', 'en', 'uk', 'sure'], p)) return;
        if (!TENSE_TOPICS.has(m.topic)) r.bad(`${p}.topic`, `«${m.topic}» не є темою про час (TENSE_TOPICS)`);
        if (typeof m.sure !== 'boolean') r.bad(`${p}.sure`, 'має бути true або false');
        r.str(m.mark, `${p}.mark`); r.str(m.take, `${p}.take`); r.en(m.en, `${p}.en`); r.uk(m.uk, `${p}.uk`);
        for (const k of ['en', 'uk']) r.braces(m[k], `${p}.${k}`);
      });
    }
    if (r.arr(g.irregular, 'irregular', 1, 500)) {
      g.irregular.forEach((v, i) => {
        const p = `irregular[${i}]`;
        if (!r.shape(v, ['base', 'past', 'third', 'uk'], p)) return;
        for (const k of ['base', 'past', 'third']) r.en(v[k], `${p}.${k}`);
        r.uk(v.uk, `${p}.uk`);
        const key = o => JSON.stringify([o?.base, o?.past, o?.third, o?.uk]);
        if (g.irregular.findIndex(o => key(o) === key(v)) < i) r.bad(p, 'рядок повторюється');
      });
    }
    if (r.arr(g.prepositions, 'prepositions', 1, 100)) {
      g.prepositions.forEach((grp, i) => {
        const p = `prepositions[${i}]`;
        if (!r.shape(grp, ['group', 'rows'], p)) return;
        r.str(grp.group, `${p}.group`);
        if (r.arr(grp.rows, `${p}.rows`, 1, 200)) {
          grp.rows.forEach((row, k) => {
            if (!r.shape(row, ['use', 'en', 'uk'], `${p}.rows[${k}]`)) return;
            r.str(row.use, `${p}.rows[${k}].use`); r.en(row.en, `${p}.rows[${k}].en`); r.uk(row.uk, `${p}.rows[${k}].uk`);
          });
        }
      });
    }
  } catch (err) {
    r.bad('(перевірка)', `неочікувана помилка: ${err.message}`);
  }
  return r.out;
}

export function validateTest(test) {
  const r = reporter();
  try {
    if (!isObj(test)) return ['(корінь): тест має бути об\'єктом'];
    r.keys(test, ['tasks'], '');
    const ctx = { ids: new Map(), prefix: 't-', lexicon: lexiconOf(test), types: ['choose', 'fill'], program: programOf({}) };
    if (r.arr(test.tasks, 'tasks', TOPIC_IDS.length)) {
      test.tasks.forEach((t, i) => {
        validateTask(r, t, `tasks[${i}]`, ctx);
        if (isObj(t) && TOPIC_IDS.includes(t.topic) && t.topic !== TOPIC_IDS[i]) {
          r.bad(`tasks[${i}].topic`, `тут має бути «${TOPIC_IDS[i]}» (порядок програми)`);
        }
      });
    }
  } catch (err) {
    r.bad('(перевірка)', `неочікувана помилка: ${err.message}`);
  }
  return r.out;
}
