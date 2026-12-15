import { downloadFile } from './dom.js';

// Чи відкрито сайт з іконки на початковому екрані.
export function isStandalone() {
  return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

export function phoneKind() {
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return 'iphone';
  if (/Android/.test(navigator.userAgent)) return 'android';
  return null;
}

// Просить браузер не стирати дані сайту. Відмова нічого не ламає.
export async function askPersist() {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // без дозволу працюємо як завжди
  }
}

// true, якщо текст уже в буфері. Без дозволу чи підтримки false: тоді покажи текст, щоб скопіювати вручну.
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// Передає текст файлом через меню «Поширити», а де його немає – завантажує.
// 'shared' | 'closed' (меню закрили, це не помилка) | 'downloaded'.
// Меню відкривається лише в самому дотику, тому до share тут немає жодного await.
export async function sendFile(name, text) {
  let sharing = null;
  try {
    const files = [new File([text], name, { type: 'text/plain' })];
    if (navigator.canShare?.({ files })) sharing = navigator.share({ files });
  } catch {
    // без меню завантажимо
  }
  try {
    if (sharing) {
      await sharing;
      return 'shared';
    }
  } catch (err) {
    // InvalidStateError: меню вже відкрите попереднім дотиком.
    if (err?.name === 'AbortError' || err?.name === 'InvalidStateError') return 'closed';
  }
  downloadFile(name, text);
  return 'downloaded';
}
