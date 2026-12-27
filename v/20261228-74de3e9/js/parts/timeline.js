// Лінія часу: «було», «зараз», «буде». Ширина гнучка: місця на лінії у відсотках, текст завжди одного розміру.
// Кожна подія має власну доріжку, тож підписи не накладаються за жодної ширини.

const NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) if (value !== null && value !== undefined) el.setAttribute(key, value);
  el.append(...children.flat(Infinity));
  return el;
}

// Частини лінії, у відсотках ширини. point – одна точка; from і to – краї тривалого в межах частини.
const ZONES = {
  past: { name: 'було', left: 0, right: 40, point: 20, from: 6, to: 34 },
  now: { name: 'зараз', left: 40, right: 60, point: 50, from: 44, to: 56 },
  future: { name: 'буде', left: 60, right: 100, point: 80, from: 66, to: 94 },
};
const ORDER = Object.keys(ZONES);
export const TIMES = Object.entries(ZONES).map(([id, { name }]) => ({ id, name }));
const zoneAt = x => Object.keys(ZONES).find(id => x < ZONES[id].right) ?? 'future';

/* Знаки. Колір – за частиною лінії, де лежить знак. Чого ще не було, те порожнє всередині: видно й без кольору. */

const look = zone => `tl-${zone} ${zone === 'future' ? 'tl-open' : 'tl-full'}`;
const dot = (x, r) => svg('circle', { class: look(zoneAt(x)), cx: `${x}%`, cy: 0, r });

// Проміжок від a до b, порізаний межами частин: [{ zone, x, width }].
const pieces = (a, b) => Object.entries(ZONES)
  .map(([zone, z]) => ({ zone, x: Math.max(a, z.left), end: Math.min(b, z.right) }))
  .filter(p => p.end > p.x)
  .map(({ zone, x, end }) => ({ zone, x: `${x}%`, width: `${end - x}%`, end: `${end}%` }));

const span = (a, b, r) => [
  dot(a, r), dot(b, r),
  pieces(a, b).map(p => [
    svg('rect', { class: p.zone === 'future' ? 'tl-hollow' : look(p.zone), x: p.x, width: p.width, y: -r, height: 2 * r }),
    p.zone === 'future' && [-r, r].map(y => svg('line', { class: 'tl-future tl-edge', x1: p.x, x2: p.end, y1: y, y2: y })),
  ].filter(Boolean)),
];

const arrow = (a, b, r) => [
  pieces(a, b).map(p => svg('line', { class: `tl-${p.zone} tl-shaft`, x1: p.x, x2: p.end, y1: 0, y2: 0 })),
  dot(a, r),
  svg('svg', { x: `${b}%`, overflow: 'visible' }, svg('path', { class: `tl-${zoneAt(b)} tl-head`, d: `M${-r - 3} ${-r - 1}L1 0L${-r - 3} ${r + 1}` })),
];

function habit(a, b, r) {
  const steps = Math.max(2, Math.round((b - a) / 5.5));
  return Array.from({ length: steps + 1 }, (_, i) => dot(a + (b - a) * (i / steps), r - 1.5));
}

const DRAW = { span, arrow, habit };

// Від минулого «до зараз» знак доходить до самої середини, а не заповнює все «зараз».
function range({ at, to = at }) {
  const a = to === at || at !== 'now' ? ZONES[at].from : ZONES.now.point;
  return [a, to === at || to !== 'now' ? ZONES[to].to : ZONES.now.point];
}

// Кілька точок в одній частині стоять зліва направо в порядку списку: що раніше, те лівіше.
function pointOf(event, events) {
  const same = events.filter(e => e.kind === 'dot' && e.at === event.at);
  const { point, from, to } = ZONES[event.at];
  return same.length < 2 ? point : from + (to - from) * ((same.indexOf(event) + .5) / same.length);
}

// Доріжка однієї події: y – число або відсоток.
const lane = (event, events, y, r) => svg('svg', { y, overflow: 'visible' },
  event.kind === 'dot' ? dot(pointOf(event, events), r) : DRAW[event.kind](...range(event), r));

/* Підписи */

const WRAP = 276; // за оцінкою widthOf; справжні рядки до 268 px, тож уміщаються й на телефоні 320 px завширшки
const EN = { size: 16, line: 20 };
const UK = { size: 14, line: 18 };

// Приблизна ширина, з запасом: SVG сам рядків не переносить, а до появи на сторінці міряти нічим.
const widthOf = (text, size) => size * [...text].reduce((sum, c) => sum + (
  /[mwшщюжфмїMWШЩЮЖФМ@—]/.test(c) ? .88 : /[ilj.,:;'’!|()іІ ]/.test(c) ? .34 : /[A-ZА-ЯЄҐ]/.test(c) ? .74 : .6), 0);

function wrap(text, size) {
  const lines = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && widthOf(longer, size) <= WRAP) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

// Підпис стоїть біля свого знака: починається в минулому – ліворуч, у майбутньому – праворуч.
const PLACE = { past: ['4%', 'start'], now: ['50%', 'middle'], future: ['96%', 'end'] };

function label(text, { size, line }, at, top, attrs) {
  const [x, anchor] = PLACE[at];
  const lines = wrap(text, size);
  return {
    el: svg('text', { ...attrs, 'text-anchor': anchor }, lines.map((l, i) => svg('tspan', { x, y: top + (i + .78) * line }, l))),
    bottom: top + lines.length * line,
  };
}

/* Опис для читача екрана */

const quoted = id => `«${ZONES[id].name}»`;
const KIND = { dot: 'один раз', habit: 'повторюється', span: 'триває', arrow: 'тягнеться' };
function when({ kind, at, to }) {
  const where = kind === 'dot' || !to || to === at ? quoted(at) : `від ${quoted(at)} до ${quoted(to)}`;
  return `${where}, ${KIND[kind]}`;
}

const bands = () => Object.entries(ZONES).map(([id, z]) =>
  svg('rect', { class: `tl-band-${id}`, x: `${z.left}%`, width: `${z.right - z.left}%`, y: 0, height: '100%' }));

const root = (height, description, ...children) => svg('svg', {
  class: 'tl', width: '100%', height, role: 'img', 'aria-label': `Лінія часу: ${description}.`,
}, children);

// Події, які вміємо намалювати.
const eventsOf = spec => (spec?.events ?? []).filter(e => (
  (e?.kind === 'dot' || e?.kind in DRAW) && e.at in ZONES && (e.to ?? e.at) in ZONES && e.en && e.uk));

// Точка посеред проміжку, намальованого рядком вище: «ми саме їли», і тут «згасло світло».
const isInside = (event, before) => event.kind === 'dot' && before?.kind === 'span'
  && ORDER.indexOf(before.at) <= ORDER.indexOf(event.at) && ORDER.indexOf(event.at) <= ORDER.indexOf(before.to ?? before.at);

// null, якщо подій немає. spec: { events } з файлу. { labels: false } – лише знаки для рядка карти часів: висоту задає рядок, речення стоїть поруч.
export function timeline(spec, { labels = true } = {}) {
  const events = eventsOf(spec);
  if (events.length === 0) return null;
  if (!labels) {
    return root('100%', events.map(when).join('; '), bands(), events.map((e, i) => {
      const y = `${(100 * (i + .5)) / events.length}%`;
      return [svg('line', { class: 'tl-hair', x1: 0, x2: '100%', y1: y, y2: y }), lane(e, events, y, 5.5)];
    }));
  }

  let y = 14;
  const lanes = events.map((e, i) => {
    // Точка йде просто під проміжком, а її речення – під нею.
    const inside = isInside(e, events[i - 1]);
    const mark = y - 4;
    if (inside) y += 8;
    const en = label(e.en, EN, e.at, y, { class: 'tl-en', lang: 'en' });
    const uk = label(e.uk, UK, e.at, en.bottom, { class: 'tl-uk' });
    const center = inside ? mark : uk.bottom + 15;
    y = inside ? uk.bottom + 14 : center + 24;
    return [en.el, uk.el, lane(e, events, center, 7)];
  });
  const line = y + 2;
  return root(line + 36, events.map(e => `${when(e)} – ${e.en} ${e.uk}`).join(' ').replace(/\.$/, ''), bands(), lanes,
    svg('line', { class: 'tl-axis', x1: 0, x2: '100%', y1: line, y2: line }),
    TIMES.map(({ id, name }) => {
      const [x, anchor] = PLACE[id];
      return svg('text', { class: `tl-name tl-${id}`, x, y: line + 23, 'text-anchor': anchor }, name);
    }));
}

// Пояснення знаків: маленький малюнок і слово.
const ring = x => svg('circle', { class: 'tl-ink', cx: x, cy: 8, r: 4 });
const SAMPLES = {
  dot: () => svg('circle', { class: 'tl-ink', cx: 7, cy: 8, r: 5.5 }),
  habit: () => [5, 16, 27, 38].map(ring),
  span: () => svg('rect', { class: 'tl-ink', x: 2, y: 2.5, width: 40, height: 11, rx: 5.5 }),
  arrow: () => [ring(5), svg('path', { class: 'tl-ink-line', d: 'M5 8H41M34 2L41 8L34 14' })],
  open: () => svg('circle', { class: 'tl-future tl-open', cx: 7, cy: 8, r: 5.5 }),
};
export const KEYS = [['dot', 'один раз'], ['habit', 'повторюється'], ['span', 'триває'], ['arrow', 'з\'єднує два моменти'], ['open', 'ще не сталося']];
export const sample = kind => svg('svg', { class: 'tl-sample', width: kind === 'dot' || kind === 'open' ? 14 : 44, height: 16, 'aria-hidden': 'true' }, SAMPLES[kind]());
