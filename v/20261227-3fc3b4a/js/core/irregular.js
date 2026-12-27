// Справжні форми англійських слів. Слово зі GUARD ніколи не вважається одруком:
// write замість wrote – це інший час, а не описка.

// [основна, минула, третя форма]; друга допустима форма – окремий рядок.
export const IRREGULAR = [
  ['be', 'was', 'been'], ['be', 'were', 'been'], ['arise', 'arose', 'arisen'], ['awake', 'awoke', 'awoken'],
  ['bear', 'bore', 'borne'], ['beat', 'beat', 'beaten'], ['become', 'became', 'become'], ['begin', 'began', 'begun'],
  ['bend', 'bent', 'bent'], ['bet', 'bet', 'bet'], ['bind', 'bound', 'bound'], ['bite', 'bit', 'bitten'],
  ['bleed', 'bled', 'bled'], ['blow', 'blew', 'blown'], ['break', 'broke', 'broken'], ['bring', 'brought', 'brought'],
  ['build', 'built', 'built'], ['burn', 'burnt', 'burnt'], ['buy', 'bought', 'bought'], ['catch', 'caught', 'caught'],
  ['choose', 'chose', 'chosen'], ['cling', 'clung', 'clung'], ['come', 'came', 'come'], ['cost', 'cost', 'cost'],
  ['creep', 'crept', 'crept'], ['cut', 'cut', 'cut'], ['deal', 'dealt', 'dealt'], ['dig', 'dug', 'dug'],
  ['do', 'did', 'done'], ['draw', 'drew', 'drawn'], ['dream', 'dreamt', 'dreamt'], ['drink', 'drank', 'drunk'],
  ['drive', 'drove', 'driven'], ['eat', 'ate', 'eaten'], ['fall', 'fell', 'fallen'], ['feed', 'fed', 'fed'],
  ['feel', 'felt', 'felt'], ['fight', 'fought', 'fought'], ['find', 'found', 'found'], ['flee', 'fled', 'fled'],
  ['fling', 'flung', 'flung'], ['fly', 'flew', 'flown'], ['forbid', 'forbade', 'forbidden'],
  ['forget', 'forgot', 'forgotten'], ['forgive', 'forgave', 'forgiven'], ['freeze', 'froze', 'frozen'],
  ['get', 'got', 'got'], ['get', 'got', 'gotten'], ['give', 'gave', 'given'], ['go', 'went', 'gone'],
  ['grind', 'ground', 'ground'], ['grow', 'grew', 'grown'], ['hang', 'hung', 'hung'], ['have', 'had', 'had'],
  ['hear', 'heard', 'heard'], ['hide', 'hid', 'hidden'], ['hit', 'hit', 'hit'], ['hold', 'held', 'held'],
  ['hurt', 'hurt', 'hurt'], ['keep', 'kept', 'kept'], ['kneel', 'knelt', 'knelt'], ['know', 'knew', 'known'],
  ['lay', 'laid', 'laid'], ['lead', 'led', 'led'], ['lean', 'leant', 'leant'], ['leap', 'leapt', 'leapt'],
  ['learn', 'learnt', 'learnt'], ['leave', 'left', 'left'], ['lend', 'lent', 'lent'], ['let', 'let', 'let'],
  ['lie', 'lay', 'lain'], ['light', 'lit', 'lit'], ['lose', 'lost', 'lost'], ['make', 'made', 'made'],
  ['mean', 'meant', 'meant'], ['meet', 'met', 'met'], ['overcome', 'overcame', 'overcome'], ['pay', 'paid', 'paid'],
  ['prove', 'proved', 'proven'], ['put', 'put', 'put'], ['quit', 'quit', 'quit'], ['read', 'read', 'read'],
  ['ride', 'rode', 'ridden'], ['ring', 'rang', 'rung'], ['rise', 'rose', 'risen'], ['run', 'ran', 'run'],
  ['saw', 'sawed', 'sawn'], ['say', 'said', 'said'], ['see', 'saw', 'seen'], ['seek', 'sought', 'sought'],
  ['sell', 'sold', 'sold'], ['send', 'sent', 'sent'], ['set', 'set', 'set'], ['sew', 'sewed', 'sewn'],
  ['shake', 'shook', 'shaken'], ['shed', 'shed', 'shed'], ['shine', 'shone', 'shone'], ['shoot', 'shot', 'shot'],
  ['show', 'showed', 'shown'], ['shrink', 'shrank', 'shrunk'], ['shut', 'shut', 'shut'], ['sing', 'sang', 'sung'],
  ['sink', 'sank', 'sunk'], ['sit', 'sat', 'sat'], ['sleep', 'slept', 'slept'], ['slide', 'slid', 'slid'],
  ['smell', 'smelt', 'smelt'], ['speak', 'spoke', 'spoken'], ['spell', 'spelt', 'spelt'], ['spend', 'spent', 'spent'],
  ['spill', 'spilt', 'spilt'], ['spin', 'spun', 'spun'], ['split', 'split', 'split'], ['spoil', 'spoilt', 'spoilt'],
  ['spread', 'spread', 'spread'], ['spring', 'sprang', 'sprung'], ['stand', 'stood', 'stood'],
  ['steal', 'stole', 'stolen'], ['stick', 'stuck', 'stuck'], ['sting', 'stung', 'stung'], ['strike', 'struck', 'struck'],
  ['swear', 'swore', 'sworn'], ['sweep', 'swept', 'swept'], ['swim', 'swam', 'swum'], ['swing', 'swung', 'swung'],
  ['take', 'took', 'taken'], ['teach', 'taught', 'taught'], ['tear', 'tore', 'torn'], ['tell', 'told', 'told'],
  ['think', 'thought', 'thought'], ['tread', 'trod', 'trodden'], ['throw', 'threw', 'thrown'],
  ['understand', 'understood', 'understood'], ['undo', 'undid', 'undone'], ['upset', 'upset', 'upset'],
  ['wake', 'woke', 'woken'], ['wear', 'wore', 'worn'], ['weave', 'wove', 'woven'], ['win', 'won', 'won'],
  ['wind', 'wound', 'wound'], ['withdraw', 'withdrew', 'withdrawn'], ['wring', 'wrung', 'wrung'],
  ['write', 'wrote', 'written'], ['weep', 'wept', 'wept'], ['spit', 'spat', 'spat'], ['dive', 'dove', 'dived'],
  ['dive', 'dived', 'dived'], ['fit', 'fit', 'fit'], ['forecast', 'forecast', 'forecast'],
  ['broadcast', 'broadcast', 'broadcast'], ['bid', 'bid', 'bid'], ['mistake', 'mistook', 'mistaken'],
  ['overtake', 'overtook', 'overtaken'], ['undertake', 'undertook', 'undertaken'],
  ['oversleep', 'overslept', 'overslept'],
];

const PLURALS = ['man', 'men', 'woman', 'women', 'child', 'children', 'foot', 'feet', 'tooth', 'teeth',
  'mouse', 'mice', 'goose', 'geese', 'person', 'people'];

// Службові й схожі слова, які легко сплутати одне з одним.
const CONFUSABLE = ['there', 'where', 'their', 'these', 'those', 'then', 'than', 'this', 'that', 'which',
  'while', 'other', 'another', 'quiet', 'quite', 'lose', 'loose', 'though', 'through', 'thought', 'every',
  'never', 'ever', 'after', 'about', 'would', 'could', 'should', 'might', 'does', 'were', 'was',
  'tired', 'tried', 'lived', 'loved', 'liked', 'better', 'bitter', 'house', 'horse', 'hose', 'wear', 'weather',
  'whether', 'advice', 'advise', 'affect', 'effect', 'price', 'prize', 'bread', 'beard', 'sweat', 'sweet',
  'bored', 'board', 'cloth', 'clothes', 'dairy', 'diary', 'desert', 'dessert', 'angel', 'angle', 'trail',
  'trial', 'forty', 'fourth', 'kitchen', 'chicken'];

export const GUARD = new Set([...IRREGULAR.flat(), ...PLURALS, ...CONFUSABLE]);

const PREFIXES = ['re', 'over', 'under', 'mis', 'out', 'up', 'with', 'un', 'be'];

// Слово зі списку або з одним префіксом (rewrite = re + write) – справжнє.
export function isGuarded(word) {
  if (GUARD.has(word)) return true;
  return PREFIXES.some((p) => word.startsWith(p) && word.length > p.length + 1 && GUARD.has(word.slice(p.length)));
}

// Треті форми: за ними 's читається як has, а 'd як had.
export const PARTICIPLES = new Set(IRREGULAR.map((row) => row[2]));
