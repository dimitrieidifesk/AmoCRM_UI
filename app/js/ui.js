// Мелкие кирпичи интерфейса: создание элементов, иконки из спрайта,
// форматирование, всплывающие меню, модалки и тосты.

/**
 * h('div.card__row', {…}, children) — тег с классами через точку.
 * props: class, text, html, style, dataset, attrs + любые onclick/oninput.
 */
export function h(spec, props = {}, children = []) {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (props.class) el.className = [el.className, props.class].filter(Boolean).join(' ');
  if (props.text != null) el.textContent = props.text;
  if (props.html != null) el.innerHTML = props.html;
  // Кастомные свойства (--stage, --channel) через Object.assign не применяются —
  // их нужно ставить setProperty.
  if (props.style) for (const [k, v] of Object.entries(props.style)) {
    if (k.startsWith('--')) el.style.setProperty(k, v);
    else el.style[k] = v;
  }
  if (props.dataset) Object.assign(el.dataset, props.dataset);
  if (props.attrs) for (const [k, v] of Object.entries(props.attrs)) {
    if (v === false || v == null) continue;
    el.setAttribute(k, v === true ? '' : v);
  }
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
  }
  append(el, children);
  return el;
}

export function append(el, children) {
  const list = Array.isArray(children) ? children : [children];
  list.flat(3).forEach((c) => {
    if (c == null || c === false) return;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  });
  return el;
}

// Отложенный вызов после того, как браузер применит новую разметку.
// Именно setTimeout, а не requestAnimationFrame: в фоновой вкладке кадры не
// рисуются, и фокус с поповерами застревали бы до возвращения на вкладку.
export const nextTick = (fn) => setTimeout(fn, 0);

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/** Иконка из app/icons.svg — спрайт собирается из extracted/icons/single. */
export function icon(name, cls = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon ' + cls);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

export function avatar(user, size = 28) {
  return h('span.avatar', {
    text: user?.initials || '?',
    attrs: { title: user?.name || '' },
    style: {
      width: size + 'px', height: size + 'px',
      background: user?.color || 'var(--app-muted)',
      fontSize: Math.round(size * 0.4) + 'px',
    },
  });
}

/* ---------- форматирование ---------- */

const nf = new Intl.NumberFormat('ru-RU');
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

export const fmt = {
  money: (n) => nf.format(Math.round(Number(n) || 0)) + ' ₽',
  number: (n) => nf.format(Number(n) || 0),
  date: (v) => new Date(v).toLocaleDateString('ru-RU'),
  time: (v) => new Date(v).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
  dateTime: (v) => fmt.date(v) + ' ' + fmt.time(v),
  duration(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ':' + String(s).padStart(2, '0');
  },
  size(bytes) {
    if (bytes < 1024) return bytes + ' Б';
    if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' КБ';
    return (bytes / 1024 / 1024).toFixed(1) + ' МБ';
  },
  dayLabel(v) {
    const d = new Date(v);
    const today = new Date();
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(today) - day(d)) / 86400e3);
    if (diff === 0) return 'Сегодня';
    if (diff === 1) return 'Вчера';
    if (diff === -1) return 'Завтра';
    const base = d.getDate() + ' ' + MONTHS[d.getMonth()];
    return d.getFullYear() === today.getFullYear() ? base : base + ' ' + d.getFullYear();
  },
  relative(v) {
    const diff = new Date(v).getTime() - Date.now();
    const abs = Math.abs(diff);
    const past = diff < 0;
    const pick = (n, forms) => n + ' ' + plural(n, forms);
    let text;
    if (abs < 60e3) return past ? 'только что' : 'через минуту';
    if (abs < 3600e3) text = pick(Math.round(abs / 60e3), ['минуту', 'минуты', 'минут']);
    else if (abs < 86400e3) text = pick(Math.round(abs / 3600e3), ['час', 'часа', 'часов']);
    else if (abs < 30 * 86400e3) text = pick(Math.round(abs / 86400e3), ['день', 'дня', 'дней']);
    else text = pick(Math.round(abs / (30 * 86400e3)), ['месяц', 'месяца', 'месяцев']);
    return past ? text + ' назад' : 'через ' + text;
  },
};

export function plural(n, [one, few, many]) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

export const daysWord = (n) => n + ' ' + plural(n, ['день', 'дня', 'дней']);

/** Локальные значения для <input type="date"> / "time". */
export const toDateInput = (v) => {
  const d = v ? new Date(v) : new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10);
};
export const toTimeInput = (v) => {
  const d = v ? new Date(v) : new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(11, 16);
};
export const fromInputs = (date, time = '12:00') => new Date(date + 'T' + time).toISOString();

/* ---------- всплывающие слои ---------- */

let openLayer = null;

export function closeLayer() {
  if (!openLayer) return;
  openLayer.remove();
  openLayer = null;
  document.removeEventListener('mousedown', onOutside, true);
  document.removeEventListener('keydown', onEsc, true);
}

function onOutside(e) {
  if (openLayer && !openLayer.contains(e.target)) closeLayer();
}
function onEsc(e) {
  if (e.key === 'Escape') { e.stopPropagation(); closeLayer(); }
}

/** Выпадающая панель, привязанная к элементу. */
export function popover(anchor, content, { align = 'left', width } = {}) {
  closeLayer();
  const rect = anchor.getBoundingClientRect();
  const el = h('div.popover', {}, content);
  if (width) el.style.width = typeof width === 'number' ? width + 'px' : width;
  document.body.append(el);
  const box = el.getBoundingClientRect();
  let left = align === 'right' ? rect.right - box.width : rect.left;
  left = Math.max(8, Math.min(left, window.innerWidth - box.width - 8));
  let top = rect.bottom + 6;
  if (top + box.height > window.innerHeight - 8) top = Math.max(8, rect.top - box.height - 6);
  Object.assign(el.style, { left: left + 'px', top: top + 'px' });
  openLayer = el;
  setTimeout(() => {
    document.addEventListener('mousedown', onOutside, true);
    document.addEventListener('keydown', onEsc, true);
  });
  return el;
}

/** items: {label, icon, hint, checked, danger, separator, onClick} */
export function menu(anchor, items, opts = {}) {
  const list = h('ul.menu');
  items.forEach((item) => {
    if (item === '-' || item.separator) return list.append(h('li.menu__sep'));
    const row = h('li.menu__item', {
      class: item.danger ? 'menu__item_danger' : '',
      onclick: () => { closeLayer(); item.onClick?.(); },
    }, [
      item.icon ? icon(item.icon, 'menu__icon') : h('span.menu__icon'),
      h('span.menu__label', { text: item.label }),
      item.hint ? h('span.menu__hint', { text: item.hint }) : null,
      item.checked ? icon('controls--select-checked', 'menu__check') : null,
    ]);
    list.append(row);
  });
  return popover(anchor, list, opts);
}

/** Модальное окно: в дампах amoCRM модалок нет, это своя реализация. */
export function modal({ title, body, submitText = 'Сохранить', cancelText = 'Отмена', onSubmit, wide }) {
  const overlay = h('div.overlay');
  const form = h('form.modal', {
    class: wide ? 'modal_wide' : '',
    onsubmit: (e) => { e.preventDefault(); if (onSubmit?.(win) !== false) close(); },
  });
  const win = form;
  const close = () => { overlay.remove(); document.removeEventListener('keydown', esc, true); };
  const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };

  append(form, [
    h('div.modal__head', {}, [
      h('div.modal__title', { text: title }),
      h('button.icon-btn.modal__close', {
        attrs: { type: 'button', 'aria-label': 'Закрыть' }, onclick: close,
      }, icon('common--cross-close')),
    ]),
    h('div.modal__body', {}, body),
    h('div.modal__foot', {}, [
      h('button.btn.btn_primary', { attrs: { type: 'submit' }, text: submitText }),
      h('button.btn', { attrs: { type: 'button' }, text: cancelText, onclick: close }),
    ]),
  ]);

  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  overlay.append(form);
  document.body.append(overlay);
  document.addEventListener('keydown', esc, true);
  setTimeout(() => form.querySelector('input,textarea,select,button')?.focus());
  return { el: form, close };
}

/* ---------- календарь ---------- */

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * Календарь в разметке Kalendae — той самой, что лежит в blocks/fields.raw.html:
 * .kalendae.k-floating → .k-calendar → .k-title / .k-header / .k-days,
 * дни это span[data-date] с классами k-in-month, k-out-of-month, k-today,
 * k-selected. Стили берутся из fields-kit.css, здесь только поведение.
 * onPick получает Date или null (кнопка «Очистить»).
 */
export function calendarPopover(anchor, { value, withTime = false, onPick } = {}) {
  const selected = value ? new Date(value) : null;
  let cursor = new Date(selected || Date.now());
  cursor.setDate(1);

  const box = h('div.kalendae.k-floating.fx-kalendae');
  const time = withTime ? h('input.text-input.fx-kalendae__time', { attrs: { type: 'time' } }) : null;
  if (time) time.value = toTimeInput(selected || new Date(new Date().setHours(10, 0, 0, 0)));

  const pick = (date) => {
    if (date && time) {
      const [hh, mm] = time.value.split(':').map(Number);
      date.setHours(hh || 0, mm || 0, 0, 0);
    }
    onPick?.(date);
    closeLayer();
  };

  const step = (months) => {
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + months, 1);
    draw();
  };

  function draw() {
    clear(box);
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    // Неделя начинается с понедельника, поэтому воскресенье (0) уходит в конец.
    const start = new Date(first);
    start.setDate(1 - ((first.getDay() + 6) % 7));
    const today = new Date();

    const days = Array.from({ length: 42 }, (_, i) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const out = date.getMonth() !== cursor.getMonth();
      return h('span', {
        class: [
          out ? 'k-out-of-month' : 'k-in-month',
          'k-active',
          sameDay(date, today) ? 'k-today' : '',
          selected && sameDay(date, selected) ? 'k-selected' : '',
        ].filter(Boolean).join(' '),
        text: String(date.getDate()),
        dataset: { date: toDateInput(date) },
        onclick: () => pick(date),
      });
    });

    append(box, h('div.k-calendar', {}, [
      h('div.k-title', {}, [
        h('a.k-btn-previous-year', { attrs: { title: 'Год назад' }, onclick: () => step(-12) }),
        h('a.k-btn-previous-month', { attrs: { title: 'Месяц назад' }, onclick: () => step(-1) }),
        h('a.k-btn-next-year', { attrs: { title: 'Год вперёд' }, onclick: () => step(12) }),
        h('a.k-btn-next-month', { attrs: { title: 'Месяц вперёд' }, onclick: () => step(1) }),
        h('span.k-caption', { text: MONTHS_NOM[cursor.getMonth()] + ' ' + cursor.getFullYear() }),
      ]),
      h('div.k-header', {}, WEEKDAYS.map((d, i) => h('span', { text: d, dataset: { day: String(i) } }))),
      h('div.k-days', {}, days),
      time ? h('div.fx-kalendae__row', {}, [h('span', { text: 'Время' }), time]) : null,
      h('div.fx-kalendae__foot', {}, [
        h('button.fx-kalendae__link', { text: 'Сегодня', attrs: { type: 'button' }, onclick: () => pick(new Date()) }),
        h('button.fx-kalendae__link', { text: 'Очистить', attrs: { type: 'button' }, onclick: () => pick(null) }),
      ]),
    ]));
  }

  draw();
  const layer = popover(anchor, box, { width: 'auto' });
  layer.classList.add('popover_bare');
  return layer;
}

/* ---------- тосты ---------- */

const toasts = h('div.toasts');

export function toast(text, { action, onAction, timeout = 4000, tone = '' } = {}) {
  if (!toasts.isConnected) document.body.append(toasts);
  const el = h('div.toast', { class: tone ? 'toast_' + tone : '' }, [
    h('span.toast__text', { text }),
    action
      ? h('button.toast__action', {
          text: action,
          onclick: () => { onAction?.(); el.remove(); },
        })
      : null,
  ]);
  toasts.append(el);
  const t = setTimeout(() => el.remove(), timeout);
  el.addEventListener('mouseenter', () => clearTimeout(t));
  return el;
}
