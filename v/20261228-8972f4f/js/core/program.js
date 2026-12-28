// Програма курсу: 20 тижнів, дві доріжки по 48 тем. Джерело: розділ 3 дизайну курсу й розділ 3 дизайну двох доріжок.
export const PARTS = ['Основа й теперішнє', 'Минуле й майбутнє', 'Perfect і модальні', 'Складніші речення'];

const L = (title, topic = null) => ({ title, topic });
const talk = L('Розмова удвох');
const repeat = (n, a, b, c) => ({ n, part: Math.floor((n - 1) / 5), kind: 'repeat', title: 'Закріплення', lessons: [L(a), L(b), L(c), talk] });
const fresh = (n, title, a, b, c) => ({ n, part: Math.floor((n - 1) / 5), kind: 'new', title, lessons: [L(...a), L(...b), L(...c), talk] });

export const WEEKS = [
  fresh(1, 'Знайомство', ['am/is/are', 'be'], ['Present Simple', 'present-simple'], ['Питання й заперечення з do/does', 'present-simple-questions']),
  fresh(2, 'Сім\'я й дім', ['my/mine, me/him', 'possessives-pronouns'], ['have', 'have'], ['there is/are', 'there-is']),
  fresh(3, 'Щоденний побут', ['Present Continuous', 'present-continuous'], ['Simple чи Continuous', 'simple-or-continuous'], ['Дієслова без -ing', 'stative-verbs']),
  fresh(4, 'Їжа', ['a/an/the', 'articles'], ['some/any', 'some-any'], ['much/many/a few', 'quantity']),
  repeat(5, 'Закріплення: теперішні часи', 'Закріплення: іменники й займенники', 'Закріплення: усе впереміш'),
  fresh(6, 'Вихідні, дитинство', ['was/were', 'was-were'], ['Past Simple', 'past-simple'], ['Питання й заперечення з did', 'past-simple-questions']),
  fresh(7, 'Історії', ['Past Continuous', 'past-continuous'], ['Past Simple чи Continuous', 'past-simple-or-continuous'], ['used to', 'used-to']),
  fresh(8, 'Місто й транспорт', ['in/on/at: місце', 'prepositions-place'], ['in/on/at: час', 'prepositions-time'], ['Рух: to, from, into', 'prepositions-movement']),
  fresh(9, 'Плани', ['going to', 'going-to'], ['will', 'will'], ['Present Continuous для домовленостей', 'present-continuous-plans']),
  repeat(10, 'Закріплення: минуле', 'Закріплення: майбутнє', 'Закріплення: минуле, теперішнє, майбутнє впереміш'),
  fresh(11, 'Подорожі', ['Present Perfect: ever/never', 'present-perfect'], ['just/already/yet', 'just-already-yet'], ['Perfect чи Past Simple', 'perfect-or-past']),
  fresh(12, 'Робота й досвід', ['for/since', 'for-since'], ['Present Perfect Continuous', 'present-perfect-continuous'], ['Perfect Simple чи Continuous', 'perfect-simple-or-continuous']),
  fresh(13, 'Покупки', ['cheaper, the best', 'comparatives'], ['as … as', 'as-as'], ['too/enough', 'too-enough']),
  fresh(14, 'Здоров\'я', ['can/could', 'can-could'], ['should', 'should'], ['have to/must', 'have-to-must']),
  repeat(15, 'Закріплення: теперішні й Perfect', 'Закріплення: минулі й Perfect', 'Закріплення: усі часи разом'),
  fresh(16, 'Рішення й мрії', ['if + will', 'first-conditional'], ['if + would', 'second-conditional'], ['I wish', 'i-wish']),
  fresh(17, 'Житло й поломки', ['to чи -ing', 'to-or-ing'], ['Дієслова з прийменниками', 'verb-preposition'], ['Фразові дієслова', 'phrasal-verbs']),
  fresh(18, 'Техніка й AI', ['Пасив', 'passive'], ['who/which/that', 'relative-clauses'], ['because, although, so', 'linking-words']),
  fresh(19, 'Фільми й плітки', ['Past Perfect', 'past-perfect'], ['he said that…', 'reported-speech'], ['Could you tell me where…', 'indirect-questions']),
  repeat(20, 'Закріплення: усі часи', 'Закріплення: складні речення', 'Підсумкова перевірка'),
];

// Тиждень закріплення: без нового правила, слів і «Перевірки».
export const isRepeat = week => WEEKS[week - 1]?.kind === 'repeat';

// Доріжка «next»: тижні ті самі, що у WEEKS, а уроки 1–3 свої.
const NEXT = [
  [['for/since', 'for-since'], ['Perfect чи Past Simple', 'perfect-or-past'], ['Present Perfect Continuous', 'present-perfect-continuous']],
  [['don\'t have to, must not, shouldn\'t', 'not-have-to'], ['a, the чи нічого', 'article-or-nothing'], ['Сталі вирази: at home, go to the mountains', 'fixed-phrases']],
  [['be used to, get used to', 'get-used-to'], ['He\'s always losing his keys', 'always-ing'], ['So do I. Neither do I.', 'so-do-i']],
  [['advice, plenty of, a couple of', 'uncountable'], ['to чи -ing: stop, try, remember', 'to-or-ing-meaning'], ['I\'d rather, I feel like', 'would-rather']],
  ['Закріплення: Perfect', 'Закріплення: артиклі й модальні', 'Закріплення: усе впереміш'],
  [['Past Perfect', 'past-perfect'], ['used to і would про минуле', 'used-to-would'], ['was going to, was supposed to', 'was-going-to']],
  [['said, told і зсув часу', 'said-told'], ['She asked where I lived', 'asked-if'], ['Зв\'язна розповідь', 'storytelling']],
  [['Could you tell me where…', 'indirect-questions'], ['pick me up, drop it off', 'separable-verbs'], ['on the bus, in the car', 'transport-prepositions']],
  [['unless, in case, as long as', 'unless-in-case'], ['might, probably, be likely to', 'might-probably'], ['the чи my', 'the-or-my']],
  ['Закріплення: минуле й розповідь', 'Закріплення: плани й дорога', 'Закріплення: усе впереміш'],
  [['Артиклі з назвами місць', 'place-articles'], ['Розповідь про досвід', 'experience-story'], ['it\'s worth visiting, it takes an hour', 'worth-takes']],
  [['Perfect Simple чи Continuous', 'perfect-simple-or-continuous'], ['depend on, be good at', 'adjective-preposition'], ['make, let, get someone to', 'make-let-get']],
  [['much cheaper, the more the better', 'much-cheaper'], ['so … that, such a … that', 'so-such-that'], ['the one we bought', 'the-one-that']],
  [['He must be tired', 'must-be'], ['She must have forgotten', 'must-have-done'], ['had better, be supposed to', 'had-better']],
  ['Закріплення: Perfect і модальні', 'Закріплення: складні речення', 'Закріплення: усе впереміш'],
  [['If I were you', 'if-i-were-you'], ['If I had known', 'third-conditional'], ['I wish про теперішнє й минуле', 'wish-past']],
  [['is being fixed, has been stolen', 'passive-now'], ['have it fixed, get it done', 'have-it-fixed'], ['run out of, put up with', 'three-word-verbs']],
  [['although, despite, however', 'although-despite'], ['so that, in order to, to', 'so-that'], ['What I like is…', 'what-i-like']],
  [['suggest, promise, admit', 'suggest-doing'], ['seem to, look like', 'seem-look-like'], ['…, which was weird', 'which-was']],
  ['Закріплення: усі часи', 'Закріплення: складні речення', 'Підсумкова перевірка'],
];

function programme(track, weeks, fallback) {
  const lessons = weeks.flatMap(w => w.lessons.filter(l => l.topic).map(l => ({ ...l, week: w.n })));
  const byId = new Map(lessons.map(l => [l.topic, l]));
  return {
    track, weeks, topicIds: lessons.map(l => l.topic),
    // Тиждень, у якому вчиться тема; null, якщо в цій доріжці її немає.
    topicWeek: id => byId.get(id)?.week ?? null,
    // Назва теми, зокрема чужої для доріжки; undefined, якщо такої теми немає.
    topicTitle: id => byId.get(id)?.title ?? fallback?.topicTitle(id),
  };
}

const BASE = programme('base', WEEKS);
const PROGRAMMES = {
  base: BASE,
  next: programme('next', WEEKS.map((w, i) => ({ ...w, lessons: [...NEXT[i].map(x => L(...[x].flat())), talk] })), BASE),
};
export const TRACKS = Object.keys(PROGRAMMES);

// Програма доріжки цієї людини. Без доріжки – з основ.
export const programOf = state => (TRACKS.includes(state?.track) ? PROGRAMMES[state.track] : BASE);

// Програма з основ: довідник, стартовий тест і PDF завжди за нею.
export const { topicIds: TOPIC_IDS, topicWeek, topicTitle } = BASE;

// Теми, які є лише в доріжці next: їхні сторінки довідника лежать у grammar.json окремо, у списку more.
export const NEXT_ONLY = PROGRAMMES.next.topicIds.filter(id => !TOPIC_IDS.includes(id));

// Теми про час: лише для них у правилах і довіднику є лінія часу.
export const TENSE_TOPICS = new Set([
  'present-simple', 'present-simple-questions', 'present-continuous', 'simple-or-continuous', 'was-were', 'past-simple',
  'past-simple-questions', 'past-continuous', 'past-simple-or-continuous', 'used-to', 'going-to', 'will',
  'present-continuous-plans', 'present-perfect', 'just-already-yet', 'perfect-or-past', 'for-since',
  'present-perfect-continuous', 'perfect-simple-or-continuous', 'past-perfect',
  'always-ing', 'used-to-would', 'was-going-to', 'said-told', // лише в next
]);
