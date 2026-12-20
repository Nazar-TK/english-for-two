// Програма курсу: 20 тижнів, 48 тем. Джерело: розділ 3 дизайну.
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

export const TOPIC_IDS = WEEKS.flatMap(w => w.lessons.map(l => l.topic).filter(Boolean));

// Тиждень, у якому вчиться тема; null, якщо такої теми немає.
export const topicWeek = id => WEEKS.find(w => w.lessons.some(l => l.topic === id))?.n ?? null;

// Назва теми в програмі; undefined, якщо такої теми немає.
export const topicTitle = id => WEEKS.flatMap(w => w.lessons).find(l => l.topic === id)?.title;

// Теми про час: лише для них у правилах і довіднику є лінія часу.
export const TENSE_TOPICS = new Set([
  'present-simple', 'present-simple-questions', 'present-continuous', 'simple-or-continuous', 'was-were', 'past-simple',
  'past-simple-questions', 'past-continuous', 'past-simple-or-continuous', 'used-to', 'going-to', 'will',
  'present-continuous-plans', 'present-perfect', 'just-already-yet', 'perfect-or-past', 'for-since',
  'present-perfect-continuous', 'perfect-simple-or-continuous', 'past-perfect',
]);
