// Завантаження вмісту: тиждень, граматика, вхідний тест. У браузері лише легка перевірка форми;
// повна перевірка (validate.js) живе в тестах, тут її навмисно не імпортуємо.

const pad2 = n => String(n).padStart(2, '0');
const isObj = v => typeof v === 'object' && v !== null && !Array.isArray(v);

// Немає зв'язку: єдиний збій, коли екран може сказати «перевір інтернет».
const noNetwork = (text, err) => Object.assign(new Error(`${text}: ${err.message}`), { offline: true });

// Завантажує один файл. null для 404; інакше помилка. Щоразу питаємо сервер, чи є новіший файл.
async function loadJson(fetchFn, url, label, shape) {
  const failed = `Не вдалося завантажити ${label} (${url})`;
  let res;
  try {
    res = await fetchFn(url, { cache: 'no-cache' });
  } catch (err) {
    throw noNetwork(failed, err);
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${failed}: відповідь ${res.status}`);
  let data;
  try {
    data = await res.json();
  } catch (err) {
    // Не SyntaxError – це обірване посеред файлу з'єднання.
    if (!(err instanceof SyntaxError)) throw noNetwork(failed, err);
    throw new Error(`${failed}: це не правильний JSON (${err.message})`);
  }
  const problem = shape(data);
  if (problem) throw new Error(`${failed}: ${problem}`);
  return data;
}

// Один запит на ключ, поки він триває; невдачу й успіх не запам'ятовуємо.
function loader(fetchFn, urlOf, label, shape) {
  const running = new Map();
  return key => {
    if (running.has(key)) return running.get(key);
    const url = urlOf(key);
    const p = (async () => {
      try {
        return await loadJson(fetchFn, url, label(key), shape(key));
      } catch (err) {
        // Екран скаже лише «не завантажилось», тож причину лишаємо в консолі: так видно зіпсований файл.
        if (!err.offline) console.error(err);
        throw err;
      } finally {
        running.delete(key);
      }
    })();
    running.set(key, p);
    return p;
  };
}

const weekShape = count => n => data => {
  if (!isObj(data)) return 'файл не є об\'єктом';
  // Чужий файл під цією назвою зламав би заняття.
  if (data.week !== n) return `у файлі week: ${JSON.stringify(data.week)}`;
  if (!Array.isArray(data.lessons) || data.lessons.length !== count) return `у файлі має бути ${count} заняття (lessons)`;
  return '';
};

// → (n, track) => тиждень цієї доріжки, або null, якщо він ще не готовий.
// У next свої лише уроки 1–3, а спільний четвертий лежить у файлі основ: без будь-якого з двох тижня немає.
export function createWeeks(fetchFn) {
  const base = loader(fetchFn, n => `content/week-${pad2(n)}.json`, n => `тиждень ${n}`, weekShape(4));
  const own = loader(fetchFn, n => `content/next/week-${pad2(n)}.json`, n => `тиждень ${n}`, weekShape(3));
  return async (n, track = 'base') => {
    if (track !== 'next') return base(n);
    const [mine, shared] = await Promise.all([own(n), base(n)]);
    return mine && shared && { ...mine, basic: [], lessons: [...mine.lessons, shared.lessons[3]] };
  };
}

export function createGrammar(fetchFn) {
  const load = loader(fetchFn, () => 'content/grammar.json', () => 'граматику', () => data => (
    isObj(data) && Array.isArray(data.topics) && data.topics.length === 48 ? '' : 'у файлі має бути 48 тем (topics)'));
  return () => load('grammar');
}

export function createTest(fetchFn) {
  const load = loader(fetchFn, () => 'content/start-test.json', () => 'вхідний тест', () => data => (
    isObj(data) && Array.isArray(data.tasks) && data.tasks.length === 48 ? '' : 'у файлі має бути 48 завдань (tasks)'));
  return () => load('test');
}
