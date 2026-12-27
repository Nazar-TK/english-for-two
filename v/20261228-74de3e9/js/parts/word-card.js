// Картка слова: переклад, речення з пропуском, перевірка. Спільна для повторення й «Знаю».
import { fill, h, mixed } from '../dom.js';
import { normalize } from '../core/answers.js';
import { gapOf, readWord } from '../core/words.js';
import { sayButton } from './say.js';

const en = text => h('span', { lang: 'en' }, text);
const isOwn = word => word.kind === 'own' || !word.gap;
// Те, що людина вписує.
export const answerOf = word => (isOwn(word) ? word.en : gapOf(word.gap).answer || word.en);

// Enter, який тримають, і другий натиск одразу після першого не натискають кнопки, куди фокус щойно поставив скрипт:
// інакше відповідь промайнула б непрочитаною. moved() – фокус поставлено щойно.
const ENTER_REST = 500;
export function enterGuard() {
  let movedAt = null;
  return {
    moved: () => { movedAt = performance.now(); },
    onkeydown: event => {
      if (event.key === 'Tab') movedAt = null;
      if (event.key !== 'Enter') return;
      const early = movedAt !== null && event.timeStamp - movedAt < ENTER_REST && event.target.tagName.toUpperCase() === 'BUTTON';
      if (event.repeat || early) event.preventDefault();
    },
  };
}

// onGrade(result, text, { also }): 'clean' | 'hint' | 'miss'. Інша форма слова – 'hint', одрук – 'miss'.
// Інше слово – одразу 'miss', щоб відповідь не зникла;
// «Теж підходить» кличе onGrade удруге з also. false від onGrade, onText чи onHint – зміну не прийнято, картку вже замінено.
// card – збережене: { text, hint, result, also }. hints – чи є «Підказка».
// about(card) – рядок про те, що буде зі словом далі. next – { label, go }: кнопка після відповіді.
export function wordCard(word, {
  onGrade, card: saved = null, hints = true, player = null, onText = () => {}, onHint = () => {}, about = () => null, next = null,
} = {}) {
  let card = { text: '', hint: false, result: null, also: false, ...saved };
  const answer = answerOf(word);
  const gap = isOwn(word) ? null : gapOf(word.gap);
  const box = h('div');
  const status = h('p', { class: 'sr', role: 'status' });
  const guard = enterGuard();
  const root = h('div', { class: 'word-card', onkeydown: guard.onkeydown }, box, status);
  let target = null; // куди ставити фокус після перемальовування

  const sentence = content => h('p', { class: 'card-text', lang: 'en' }, gap ? [gap.before, content, gap.after] : content);

  function grade(result, text, also = false) {
    if (onGrade?.(result, text, { also }) === false) return;
    card = { ...card, text, result, also };
    draw();
    target?.focus();
    guard.moved();
  }

  function question() {
    const note = h('p', { class: 'note', 'aria-hidden': 'true' });
    const tell = text => {
      fill(note, text);
      status.textContent = text;
    };
    const input = h('input', {
      type: 'text', class: 'answer', lang: 'en', value: card.text, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
      'aria-label': 'Пропущене слово чи вираз',
      oninput: event => {
        card = { ...card, text: event.target.value };
        tell('');
        onText(card.text);
      },
    });
    const submit = event => {
      event.preventDefault();
      const { verdict } = readWord(word, card.text);
      if (verdict === 'empty') tell(`Впиши слово. Якщо не згадується, натисни «Не пам'ятаю»${hints && !card.hint ? ' або візьми підказку' : ''}.`);
      else if (verdict === 'layout') tell('Схоже, увімкнено українську розкладку. Перемкни на англійську й перевір ще раз. Спробу не витрачено.');
      else {
        grade(verdict === 'clean' ? (card.hint ? 'hint' : 'clean') : verdict === 'form' ? 'hint' : 'miss', card.text.trim());
        return;
      }
      input.focus();
    };
    const hint = () => {
      if (onHint() === false) return;
      card = { ...card, hint: true };
      draw();
      status.textContent = `Перша літера: ${answer[0]}`;
      target.focus();
    };
    target = input;
    return h('form', { novalidate: true, onsubmit: submit },
      sentence(input),
      card.hint && h('p', { class: 'card-hint' }, 'Перша літера: ', en(answer[0])),
      h('div', { class: 'actions card-actions' },
        h('button', { type: 'submit', class: 'btn btn-main' }, 'Перевірити'),
        hints && !card.hint && h('button', { type: 'button', class: 'btn btn-quiet', onclick: hint }, 'Підказка'),
        h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => grade('miss', '') }, 'Не пам\'ятаю')),
      note);
  }

  function verdict() {
    const right = card.result !== 'miss';
    // Рахуємо з самої відповіді, тож після перезавантаження картка каже те саме.
    const read = card.text && !card.also ? readWord(word, card.text) : null;
    const form = right && read?.verdict === 'form';
    const spelling = !right && read?.verdict === 'spelling';
    const part = right && Boolean(read?.part);
    const need = form || spelling ? read.right : answer;
    const differs = card.text && !part && normalize(card.text) !== normalize(answer);
    const title = form ? 'Інша форма' : spelling ? 'Майже. Перевір написання'
      : !right ? (card.text ? 'Інше слово' : 'Нічого, ще запам\'ятається')
        : card.also ? 'Зараховано' : card.hint ? 'Правильно, з підказкою' : 'Правильно';
    const lines = h('div', { class: `verdict ${form ? 'is-hint' : right ? 'is-right' : 'is-wrong'}`, tabindex: '-1' },
      h('p', null, h('strong', null, title)),
      part && h('p', null, 'Так. У цьому реченні – лише ', en(answer), '.'),
      differs && (right && !form
        ? h('p', null, 'Твій варіант теж підходить: ', en(card.text))
        : h('p', null, 'Твоя відповідь: ', en(card.text))),
      form && h('p', { class: 'right-answer' }, 'Тут потрібно: ', en(need), '.'),
      !right && h('p', { class: 'right-answer' }, 'Правильно: ', en(need)),
      ![answer, card.text].some(t => normalize(t) === normalize(word.en)) && h('p', null, 'Увесь вираз: ', en(word.en)),
      about(card) && h('p', null, about(card)));
    const go = next && h('button', { type: 'button', class: 'btn btn-main', onclick: () => next.go() }, next.label);
    target = go || lines;
    status.textContent = [title, form && `Тут потрібно: ${need}`, part && `У цьому реченні – лише ${answer}`, !right && `Правильно: ${need}`].filter(Boolean).join('. ');
    return [
      h('div', { class: 'card-said' },
        sentence(h('mark', null, answer)),
        gap && player && sayButton(player, word.gap, 'f')),
      lines,
      !right && card.text && !spelling && h('div', { class: 'card-also' },
        h('p', null, 'Твій варіант означає те саме й пасує сюди?'),
        h('button', { type: 'button', class: 'btn btn-quiet', onclick: () => grade(card.hint ? 'hint' : 'clean', card.text, true) }, 'Теж підходить')),
      go && h('div', { class: 'actions card-actions' }, go),
    ];
  }

  function draw() {
    fill(box,
      h('p', { class: 'card-uk' }, mixed(word.uk)),
      !isOwn(word) && word.gapUk && h('p', { class: 'card-gap-uk' }, mixed(word.gapUk)),
      card.result ? verdict() : question());
  }

  draw();
  root.focusCard = () => target?.focus();
  return root;
}
