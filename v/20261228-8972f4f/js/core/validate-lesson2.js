// Перевірка уроків 1–3 тижнів з 2-го: 30 вправ і правило об'єктом (docs/lesson-format.md). Лише для тестів і скриптів.
// r – збирач повідомлень із validate.js; tools – те, що знає validateSolo:
// { task(t, path, allow, types), timeline(tl, path), own, earlier, track, week }.
import { check, normalize } from './answers.js';
import { VOICE_CODES } from './audio-names.js';
import { heardText } from './story.js';

const isObj = v => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = v => typeof v === 'string' && v.trim() !== '';
const wordCount = s => s.trim().split(/\s+/).length;

const PRACTICE = 30;
const OWN = 15; // перша частина – лише тема уроку
const WRITTEN = ['fill', 'fix', 'build'];
const MAX_CHOOSE = 2;
// Місця аркушів у practice.
const MIXED = [20, 25];
const HEARD = [25, 30];

// Типи, дозволені на місці n.
function typesAt(n, next) {
  if (n < 5) return next ? WRITTEN : ['choose', ...WRITTEN];
  if (n < 8) return ['change'];
  if (n < 10) return ['translate'];
  if (n < 15) return ['story'];
  if (n < 17) return ['dictate'];
  if (n < 20) return ['hear'];
  if (n < 25) return next ? ['translate'] : [...WRITTEN, 'translate'];
  return ['heard'];
}

export function validateRule2(r, rule, path, tools) {
  if (!r.shape(rule, ['short', 'when', 'timeline', 'ask', 'marks', 'form', 'trap', 'questions'], path)) return;
  const str = (v, p) => { if (r.str(v, p)) r.braces(v, p); };
  const uk = (v, p) => { if (r.uk(v, p)) r.braces(v, p); };
  const en = (v, p) => { if (r.en(v, p)) r.braces(v, p); };
  const example = (x, p) => { en(x.en, `${p}.en`); uk(x.uk, `${p}.uk`); };

  uk(rule.short, `${path}.short`);
  if (r.arr(rule.when, `${path}.when`, 2, 6)) {
    rule.when.forEach((row, i) => {
      const p = `${path}.when[${i}]`;
      if (!r.shape(row, ['say', 'take', 'en', 'uk'], p)) return;
      uk(row.say, `${p}.say`); str(row.take, `${p}.take`); example(row, p);
    });
  }
  if (rule.timeline !== undefined) tools.timeline(rule.timeline, `${path}.timeline`);
  if (r.arr(rule.ask, `${path}.ask`, 2, 3)) {
    rule.ask.forEach((a, i) => {
      const p = `${path}.ask[${i}]`;
      if (!r.shape(a, ['q', 'yes', 'no'], p)) return;
      uk(a.q, `${p}.q`); uk(a.yes, `${p}.yes`);
      if (a.no !== undefined) uk(a.no, `${p}.no`);
    });
  }
  if (rule.marks !== undefined && r.shape(rule.marks, ['sure', 'tricky'], `${path}.marks`)) {
    const { sure, tricky } = rule.marks;
    if (r.arr(sure, `${path}.marks.sure`, 0, 6)) {
      sure.forEach((row, i) => {
        const p = `${path}.marks.sure[${i}]`;
        if (!r.shape(row, ['mark', 'take', 'en', 'uk'], p)) return;
        en(row.mark, `${p}.mark`); str(row.take, `${p}.take`); example(row, p);
      });
    }
    if (sure?.length === 0 && tricky?.length === 0) r.bad(`${path}.marks`, 'жодного маркера: тоді поля marks немає');
    if (r.arr(tricky, `${path}.marks.tricky`, 0, 5)) {
      tricky.forEach((row, i) => {
        const p = `${path}.marks.tricky[${i}]`;
        if (!r.shape(row, ['mark', 'rows'], p)) return;
        en(row.mark, `${p}.mark`);
        if (r.arr(row.rows, `${p}.rows`, 2)) {
          row.rows.forEach((x, k) => { if (r.arr(x, `${p}.rows[${k}]`, 2)) { en(x[0], `${p}.rows[${k}][0]`); uk(x[1], `${p}.rows[${k}][1]`); } });
        }
      });
    }
  }
  if (r.shape(rule.form, ['head', 'rows', 'note'], `${path}.form`)) {
    const { head, rows, note } = rule.form;
    // Перша клітинка голівки порожня: над назвами рядків.
    if (r.arr(head, `${path}.form.head`, 4)) head.forEach((c, i) => { if (i > 0 || c !== '') str(c, `${path}.form.head[${i}]`); });
    if (r.arr(rows, `${path}.form.rows`, 1, 6)) {
      rows.forEach((row, i) => { if (r.arr(row, `${path}.form.rows[${i}]`, 4)) row.forEach((c, k) => str(c, `${path}.form.rows[${i}][${k}]`)); });
    }
    if (note !== undefined) uk(note, `${path}.form.note`);
  }
  const { trap } = rule;
  if (r.shape(trap, ['wrong', 'right', 'why'], `${path}.trap`)) {
    en(trap.wrong, `${path}.trap.wrong`); en(trap.right, `${path}.trap.right`); uk(trap.why, `${path}.trap.why`);
    if (isStr(trap.wrong) && normalize(trap.wrong) === normalize(trap.right)) r.bad(`${path}.trap`, 'right збігається з wrong: помилка має відрізнятися від правильного');
  }
  const q = rule.questions;
  if (r.shape(q, ['when', 'marks', 'form'], `${path}.questions`)) {
    tools.task(q.when, `${path}.questions.when`, tools.own);
    tools.task(q.form, `${path}.questions.form`, tools.own);
    if (Boolean(rule.marks) !== Boolean(q.marks)) r.bad(`${path}.questions.marks`, 'питання про маркери є тоді й лише тоді, коли є marks');
    else if (q.marks) tools.task(q.marks, `${path}.questions.marks`, tools.own);
  }
}

export function validatePractice2(r, lesson, path, tools) {
  const next = tools.track === 'next';
  for (const kind of ['story', 'heard']) {
    if (/[{}]/.test(lesson[kind]?.uk)) r.bad(`${path}.${kind}.uk`, 'фігурні дужки {} тут не потрібні');
  }
  if (r.shape(lesson.story, ['title', 'uk'], `${path}.story`)) {
    r.str(lesson.story.title, `${path}.story.title`); r.uk(lesson.story.uk, `${path}.story.uk`);
  }
  if (r.shape(lesson.heard, ['title', 'voice', 'uk'], `${path}.heard`)) {
    r.str(lesson.heard.title, `${path}.heard.title`); r.uk(lesson.heard.uk, `${path}.heard.uk`);
    if (!VOICE_CODES.includes(lesson.heard.voice)) r.bad(`${path}.heard.voice`, `має бути ${VOICE_CODES.join(', ')}`);
  }
  const p = `${path}.practice`;
  const list = lesson.practice;
  if (!r.arr(list, p, PRACTICE)) return;
  const before = r.out.length;
  list.forEach((t, n) => tools.task(t, `${p}[${n}]`, n < OWN ? tools.own : tools.earlier, typesAt(n, next)));
  if (!list.every(isObj)) return;

  // Скільки чого на аркушах.
  const count = (from, to, type) => list.slice(from, to).filter(t => t.type === type).length;
  if (!next && count(0, 5, 'choose') > MAX_CHOOSE) r.bad(p, `choose: ${count(0, 5, 'choose')}, а можна до ${MAX_CHOOSE}`);
  if (!next && count(...MIXED, 'translate') < 3) r.bad(p, `вправи 21–25: translate ${count(...MIXED, 'translate')}, а має бути щонайменше 3`);
  const older = list.slice(...MIXED).filter(t => t.topic !== lesson.topic).length;
  if (lesson.topic && older < 2) r.bad(p, `вправи 21–25: завдань на давніші теми ${older}, а має бути щонайменше 2`);

  // Ланцюжок: крок починається з правильного речення попереднього, переклад є лише в першого.
  [5, 6, 7].forEach(n => {
    const t = list[n];
    if (t.type !== 'change') return;
    if (n === 5) { if (t.uk === undefined) r.bad(`${p}[5].uk`, 'у першому кроці потрібен переклад'); return; }
    if (t.uk !== undefined) r.bad(`${p}[${n}].uk`, 'переклад є лише в першого кроку');
    if (isStr(t.from) && Array.isArray(list[n - 1].answers) && check(list[n - 1], t.from).verdict !== 'right') r.bad(`${p}[${n}].from`, 'це має бути правильна відповідь попереднього кроку');
  });

  const story = list.slice(...HEARD);
  if (story.every(t => t.type === 'heard' && isStr(t.text) && isStr(t.answers?.[0]))) {
    const size = wordCount(heardText(story));
    if (size < 25 || size > 60) r.bad(`${path}.heard`, `в історії має бути від 25 до 60 слів, а є ${size}`);
  }

  // Голоси рахуємо, коли решта правильна: інакше це лише луна іншої помилки.
  if (r.out.length > before) return;
  const voices = [...list.slice(15, 20).map(t => t.voice), lesson.heard?.voice].filter(isStr);
  const women = voices.filter(v => v.startsWith('f')).length;
  if (women !== 3 || voices.length !== 6) r.bad(p, `записів жіночих ${women}, чоловічих ${voices.length - women}, а має бути по 3 (разом з історією)`);
  const different = new Set(voices).size;
  if (different < 4) r.bad(p, `різних голосів ${different}, а має бути щонайменше 4`);
}

// Скільки різних голосів звучить за тиждень: діалоги, диктанти, «Почуй і зміни», історії.
export function validateVoices2(r, week) {
  const heard = new Set();
  for (const l of week.lessons.slice(0, 3)) {
    for (const line of l?.dialogue?.lines ?? []) heard.add(week.voices?.[line?.who]);
    for (const t of l?.practice ?? []) heard.add(t?.voice);
    heard.add(l?.heard?.voice);
  }
  const known = VOICE_CODES.filter(v => heard.has(v)).length;
  if (known < 6) r.bad('voices', `різних голосів за тиждень ${known}, а має бути не менше шести`);
}
