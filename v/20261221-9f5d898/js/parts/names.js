import { h } from '../dom.js';
import { NAME_MAX, cleanName } from '../core/store.js';

// Два поля з іменами, спільні для вітання й налаштувань.
// read() → { name, partner } або null: тоді помилки вже показано, а фокус стоїть у першому порожньому полі.
export function nameFields(state) {
  const one = (id, label, value, missing) => {
    const error = h('p', { class: 'error', id: `${id}-error`, role: 'alert' });
    const input = h('input', {
      id, type: 'text', maxlength: NAME_MAX, autocomplete: 'off', value, 'aria-describedby': `${id}-error`,
      oninput: () => say(''),
    });
    const say = text => {
      error.textContent = text;
      input.setAttribute('aria-invalid', String(Boolean(text)));
    };
    return {
      el: h('div', { class: 'field' }, h('label', { for: id }, label), input, error),
      input,
      check() {
        const text = cleanName(input.value);
        say(text ? '' : missing);
        return text;
      },
    };
  };
  const name = one('name', 'Твоє ім\'я', state?.name ?? '', 'Впиши своє ім\'я.');
  const partner = one('partner', 'Ім\'я партнера', state?.partner ?? '', 'Впиши ім\'я партнера.');

  return {
    el: h('div', { class: 'names' }, name.el, partner.el),
    read() {
      const value = { name: name.check(), partner: partner.check() };
      if (value.name && value.partner) return value;
      (value.name ? partner : name).input.focus();
      return null;
    },
  };
}
