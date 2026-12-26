// Чим відповідь відрізняється від зразка, слово за словом: чиста логіка, без DOM.
import { inputForms, normalize } from './answers.js';

const MAX_READINGS = 16;
const EDGES = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

// Речення як є, поділене пробілами, і його прочитання: списки { word, at }, де at – номер шматка в parts.
// I'm → I am; 's і 'd мають по кілька прочитань.
function read(text) {
  const parts = String(text ?? '').split(/\s+/).filter(Boolean);
  const words = parts.flatMap((part, at) => normalize(part).split(' ').filter(Boolean).map(word => ({ word, at })));
  let readings = [[]];
  words.forEach(({ word, at }, i) => {
    const forms = word === "let's" ? ['let us'] : inputForms(word, words[i + 1]?.word);
    readings = readings.flatMap(r => forms.map(form => [...r, ...form.split(' ').map(w => ({ word: w, at }))])).slice(0, MAX_READINGS);
  });
  return { parts, readings };
}

// Слова поза найдовшою спільною послідовністю: [зайві в a, пропущені з b].
function outside(a, b) {
  const len = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      len[i][j] = a[i].word === b[j].word ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
    }
  }
  const extra = [];
  const missing = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i].word === b[j].word) { i++; j++; }
    else if (j === b.length || (i < a.length && len[i + 1][j] >= len[i][j + 1])) extra.push(a[i++]);
    else missing.push(b[j++]);
  }
  return [extra, missing];
}

// Слова для переліку: шматок, що відрізняється весь, – як написано, без розділових знаків; інакше лише його частина.
function named(list, reading, parts) {
  const size = at => reading.filter(w => w.at === at).length;
  return [...new Set(list.map(w => w.at))].flatMap(at => {
    const own = list.filter(w => w.at === at);
    return own.length === size(at) ? [parts[at].replace(EDGES, '')] : own.map(w => w.word);
  });
}

const marked = (parts, list) => parts.map((text, at) => ({ text, on: list.some(w => w.at === at) }));

// Зразок, де на місці кожної низки слів, яких немає в text, стоїть ___. gapped: null – нічого не бракує; extra – зайві слова.
export function gapSentence(text, sample) {
  const { right, missing, extra } = compareWith(text, [sample]);
  const shown = right.map((p, i) => (!p.on ? p.text : right[i - 1]?.on ? null : '___')).filter(x => x !== null);
  return { gapped: missing.length ? shown.join(' ') : null, extra };
}

// → { sample, mine, right, missing, extra }: sample – найближчий з answers (за рівності перший),
// mine і right – шматки речень { text, on }, де on – відрізняється; missing і extra – самі слова.
export function compareWith(text, answers) {
  const mine = read(text);
  let best = null;
  for (const sample of answers) {
    const right = read(sample);
    for (const a of mine.readings) {
      for (const b of right.readings) {
        const [extra, missing] = outside(a, b);
        if (!best || extra.length + missing.length < best.size) best = { size: extra.length + missing.length, sample, right, a, b, extra, missing };
      }
    }
  }
  return {
    sample: best.sample,
    mine: marked(mine.parts, best.extra),
    right: marked(best.right.parts, best.missing),
    missing: named(best.missing, best.b, best.right.parts),
    extra: named(best.extra, best.a, mine.parts),
  };
}
