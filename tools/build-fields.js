// Справочник полей карточки amoCRM: по одному живому примеру каждого типа,
// в родной обёртке .card-holder__fields (иначе половина правил не сработает —
// они написаны через неё), со своим CSS и работающим редактированием.
//
// Поведение (клик по значению → правка, Enter/Esc, выпадающий список,
// календарь) в дампе не сохранишь: это чужой JS. Здесь оно переписано заново
// поверх их же разметки и классов.
const fs = require('fs');
const path = require('path');
const { parse } = require('node-html-parser');
const { ROOT, PAGES, buildPageIndex, renderRule, collect, classesOf, rootAttrs } = require('./page-css');

const OUT = path.join(ROOT, 'blocks');
const PAGE = 'lead-detail';

// Порядок здесь = порядок в справочнике.
const TYPES = [
  { key: 'name', match: 'linked-form__field-name', title: 'Название', note: 'Однострочный ввод, растёт по содержимому.' },
  { key: 'budget', match: 'linked-form__field_budget', title: 'Бюджет', note: 'Число с разделителями разрядов и символом валюты справа.' },
  { key: 'text', match: 'linked-form__field-text', title: 'Текст', note: 'Базовый тип: input.text-input внутри значения поля.' },
  { key: 'numeric', match: 'linked-form__field-numeric', title: 'Число', note: 'Тот же input, но с числовой валидацией.' },
  { key: 'url', match: 'linked-form__field-url', title: 'Ссылка', note: 'В режиме просмотра — кликабельная ссылка, по клику превращается в поле.' },
  { key: 'textarea', match: 'linked-form__field-textarea', title: 'Многострочный текст', note: 'textarea с авторастяжением по числу строк.' },
  { key: 'date', match: 'linked-form__field-date', title: 'Дата', note: 'Маскированный ввод + календарь по иконке.' },
  { key: 'date_time', match: 'linked-form__field-date_time', title: 'Дата и время', note: 'То же, плюс время в том же поле.' },
  { key: 'select', match: 'linked-form__field-select', title: 'Список', note: 'Весь список лежит в DOM; открытие — класс control--select--list-opened.' },
  { key: 'checkbox', match: 'linked-form__field-checkbox', title: 'Флаг', note: 'Нативный input[type=checkbox], вид рисует span.control-checkbox__helper.' },
  { key: 'pei', match: 'linked-form__field-pei', title: 'Телефон / e-mail', note: 'Значение плюс выбор подтипа (Раб., Личный, Другой) и кнопка добавить ещё.' },
  { key: 'reassign', match: 'linked-form__field_reassign', title: 'Ответственный', note: 'Подсказка по пользователям с аватаром.' },
  { key: 'status', match: 'linked-form__field_status', title: 'Этап сделки', note: 'Скрытый input плюс отдельный виджет выбора этапа в шапке.' },
  { key: 'tracking-data', match: 'linked-form__field-tracking-data', title: 'Данные аналитики', note: 'Только чтение: utm-метки и источник.' },
];

const doc = parse(fs.readFileSync(path.join(PAGES, PAGE + '.html'), 'utf8'), { comment: false });
const source = doc.querySelector('.card-holder__fields');
if (!source) throw new Error('в дампе нет .card-holder__fields');

const holder = parse(source.outerHTML).firstChild;
for (const s of holder.querySelectorAll('script')) s.remove();

// оставляем по одному полю каждого типа, остальные убираем
const taken = new Map();
for (const field of holder.querySelectorAll('.linked-form__field')) {
  const cls = field.getAttribute('class') || '';
  const type = TYPES.find((t) => cls.split(/\s+/).includes(t.match));
  if (!type || taken.has(type.key)) {
    field.remove();
    continue;
  }
  taken.set(type.key, true);
  field.setAttribute('data-fx-type', type.key);
  field.setAttribute('data-fx-title', type.title);
  field.setAttribute('data-fx-note', type.note);
}

// поля бывают спрятаны вместе с секцией — раскрываем, иначе справочник пустой
for (const el of holder.querySelectorAll('.hidden')) {
  if (el.querySelector('[data-fx-type]') || el.getAttribute('data-fx-type') !== undefined) {
    el.setAttribute('class', (el.getAttribute('class') || '').replace(/\bhidden\b/g, '').trim());
  }
}
for (const el of holder.querySelectorAll('[style]')) {
  const st = el.getAttribute('style') || '';
  if (/display:\s*none/.test(st) && el.querySelector('[data-fx-type]')) {
    el.setAttribute('style', st.replace(/display:\s*none;?/g, ''));
  }
}

// календарь снят отдельным дампом — в обычном DOM его нет
const cal = parse(fs.readFileSync(path.join(PAGES, 'field-datepicker.html'), 'utf8'), { comment: false })
  .querySelector('.kalendae');
const calendar = cal ? cal.outerHTML.replace(/style="[^"]*"/, 'style="display:none"') : '';

const markup = holder.outerHTML;
const missing = TYPES.filter((t) => !taken.has(t.key));

// ---------- CSS ----------

const root = rootAttrs(PAGE);
const idx = buildPageIndex(PAGE);
const classes = classesOf([holder, ...(cal ? [cal] : [])]);
// Классы состояний в статичной разметке не встречаются — их навешивает JS
// при открытии списка. Без них правила открытого списка не попадут в подборку.
for (const c of [
  'control--select--list-opened',
  'control--select--list-to-top',
  'control--select--list--item-key_selected',
  'control--select--list--item-hover',
  'control--select-opened',
  'k-selected',
  'k-today',
  'focused',
  'expanded',
]) classes.add(c);
for (const c of [...root.htmlClass.split(/\s+/), ...root.bodyClass.split(/\s+/)]) if (c) classes.add(c);
const css = collect(idx, classes).map(renderRule).join('');

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'fields.css'), css);
fs.writeFileSync(path.join(OUT, 'fields.raw.html'), markup + '\n\n' + calendar + '\n');

// ---------- иконки ----------

const spriteSrc = fs.readFileSync(path.join(ROOT, 'icons', 'sprite.svg'), 'utf8');
const symbols = new Map();
for (const m of spriteSrc.matchAll(/<symbol\b[^>]*\bid="([^"]+)"[\s\S]*?<\/symbol>/g)) symbols.set(m[1], m[0]);
const ids = new Set();
for (const m of (markup + calendar).matchAll(/(?:xlink:)?href="#([^"]+)"/g)) if (symbols.has(m[1])) ids.add(m[1]);
const sprite = ids.size
  ? '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">' + [...ids].map((i) => symbols.get(i)).join('') + '</svg>'
  : '';

// ---------- страница ----------

const rows = TYPES.filter((t) => taken.has(t.key))
  .map((t) => '<tr><td><code>' + t.match + '</code></td><td>' + t.title + '</td><td>' + t.note + '</td></tr>')
  .join('\n');

const page = `<!doctype html>
<html lang="ru" data-color-scheme="light" class="${root.htmlClass}"><head><meta charset="utf-8">
<title>Поля карточки amoCRM</title>
<link rel="stylesheet" href="fields.css">
<link rel="stylesheet" href="../design-system/theme-light.css">
<link rel="stylesheet" href="../design-system/theme-dark.css">
<style>
  .fx-bar { position:sticky; top:0; z-index:99999; display:flex; gap:12px; align-items:center;
    padding:10px 14px; background:#111827; color:#fff; font:13px/1.4 -apple-system,Segoe UI,Roboto,sans-serif; }
  .fx-bar button { background:#2b7fff; color:#fff; border:0; border-radius:6px; padding:5px 12px; cursor:pointer; font:inherit; }
  .fx-bar a { color:#9ec5ff; }
  .fx-stage { display:flex; flex-wrap:wrap; gap:24px; align-items:flex-start; padding:20px;
    background:var(--palette-background-default,#fff); color:var(--palette-text-primary,#363b44); min-height:70vh; }
  .fx-panel { width:420px; flex:none; margin-left:56px; }
  .fx-doc { font:13px/1.6 -apple-system,Segoe UI,Roboto,sans-serif; flex:1 1 380px; min-width:0; max-width:640px;
    color:var(--palette-text-primary,#363b44); }
  .fx-doc table { border-collapse:collapse; width:100%; }
  .fx-doc td { border-top:1px solid var(--palette-border-primary,#e8eaeb); padding:6px 8px; vertical-align:top; }
  .fx-doc code { font-family:ui-monospace,Consolas,monospace; font-size:11px; }
  /* подпись типа рядом с каждым полем — своя, к разметке amoCRM отношения не имеет */
  [data-fx-type] { position:relative; }
  [data-fx-type]::after { content:attr(data-fx-title); position:absolute; right:100%; top:6px; margin-right:8px;
    font:10px/1 ui-monospace,Consolas,monospace; color:#8b9199; white-space:nowrap; }
  .fx-saved { animation:fx-flash 1s ease-out; }
  @keyframes fx-flash { from { background:rgba(76,139,247,.25); } to { background:transparent; } }
</style></head>
<body class="${root.bodyClass}">
<div class="fx-bar">
  <b>Поля карточки amoCRM</b>
  <span>типов: ${taken.size}${missing.length ? ' · нет в этом аккаунте: ' + missing.map((m) => m.title).join(', ') : ''}</span>
  <button id="fx-theme">тёмная тема</button>
  <a href="index.html">← все блоки</a>
</div>
<div class="fx-stage">
  <div class="fx-panel">${sprite}${markup}</div>
  <div class="fx-doc">
    <h3>Как это работает</h3>
    <p>Разметка и стили — снятые с живого интерфейса. Поведение переписано заново
    поверх их классов: клик по значению включает правку, <b>Enter</b> сохраняет,
    <b>Esc</b> отменяет, клик мимо тоже сохраняет. Список открывается классом
    <code>control--select--list-opened</code>, календарь — виджет Kalendae
    с ячейками <code>span[data-date]</code>.</p>
    <table>${rows}</table>
  </div>
</div>
${calendar}
<script>
const bar = document.getElementById('fx-theme');
bar.addEventListener('click', () => {
  const dark = document.documentElement.dataset.colorScheme === 'dark';
  document.documentElement.dataset.colorScheme = dark ? 'light' : 'dark';
  bar.textContent = dark ? 'тёмная тема' : 'светлая тема';
});

// ---- правка текстовых полей ----
const before = new WeakMap();
document.addEventListener('focusin', (e) => {
  const el = e.target;
  if (el.matches('input.text-input, input.date_field, textarea.text-input, input.linked-form__cf')) {
    before.set(el, el.value);
  }
});
document.addEventListener('keydown', (e) => {
  const el = e.target;
  if (!el.matches || !el.matches('input, textarea')) return;
  if (e.key === 'Enter' && el.tagName !== 'TEXTAREA') { e.preventDefault(); el.blur(); }
  if (e.key === 'Escape') { if (before.has(el)) el.value = before.get(el); el.blur(); }
});
document.addEventListener('focusout', (e) => {
  const el = e.target;
  if (!before.has(el)) return;
  if (el.value !== before.get(el)) {
    const row = el.closest('.linked-form__field') || el.parentElement;
    row.classList.add('fx-saved');
    setTimeout(() => row.classList.remove('fx-saved'), 1000);
  }
  before.delete(el);
});

// ---- выпадающий список ----
// В amoCRM открытие — не добавление класса, а подмена: control--select--list
// уходит, вместо него control--select--list-opened плюс z-index инлайном.
function openList(list) {
  list.classList.remove('control--select--list');
  list.classList.add('control--select--list-opened');
  list.style.zIndex = '30';
}
function closeList(list) {
  list.classList.remove('control--select--list-opened');
  list.classList.add('control--select--list');
  list.style.zIndex = '';
}
document.addEventListener('click', (e) => {
  const item = e.target.closest('.control--select--list--item');
  if (item) {
    const list = item.parentElement;
    for (const li of list.children) {
      li.classList.remove('control--select--list--item-selected', 'control--select--list--item-key_selected');
    }
    item.classList.add('control--select--list--item-selected', 'control--select--list--item-key_selected');
    closeList(list);
    const row = item.closest('.linked-form__field');
    if (row) { row.classList.add('fx-saved'); setTimeout(() => row.classList.remove('fx-saved'), 1000); }
    return;
  }
  const sel = e.target.closest('.control--select');
  document.querySelectorAll('.control--select--list-opened').forEach((l) => {
    if (!sel || !sel.contains(l)) closeList(l);
  });
  if (sel) {
    const list = sel.querySelector('.control--select--list, .control--select--list-opened');
    if (list) (list.classList.contains('control--select--list-opened') ? closeList : openList)(list);
  }
});

// ---- календарь ----
const kal = document.querySelector('.kalendae');
let kalInput = null;
document.addEventListener('click', (e) => {
  const icon = e.target.closest('.date_field_wrapper--calendar');
  if (icon && kal) {
    const wrap = icon.closest('.date_field_wrapper');
    kalInput = wrap.querySelector('input');
    const r = wrap.getBoundingClientRect();
    kal.style.display = 'block';
    kal.style.position = 'fixed';
    kal.style.left = r.left + 'px';
    kal.style.top = r.bottom + 4 + 'px';
    e.stopPropagation();
    return;
  }
  const day = e.target.closest('.k-days span[data-date]');
  if (day && kalInput) {
    const [y, m, d] = day.dataset.date.split('-');
    kalInput.value = d + '.' + m + '.' + y;
    kalInput.classList.remove('empty');
    kal.style.display = 'none';
    const row = kalInput.closest('.linked-form__field');
    if (row) { row.classList.add('fx-saved'); setTimeout(() => row.classList.remove('fx-saved'), 1000); }
    return;
  }
  if (kal && !e.target.closest('.kalendae')) kal.style.display = 'none';
});
</script>
</body></html>`;

fs.writeFileSync(path.join(OUT, 'fields.html'), page);

const md = [
  '# Поля карточки amoCRM',
  '',
  'Живые примеры каждого типа: `blocks/fields.html` (разметка + стили + рабочее редактирование),',
  'сама разметка — `blocks/fields.raw.html`, стили — `blocks/fields.css`.',
  '',
  '## Общая схема',
  '',
  '```html',
  '<div class="linked-form__field linked-form__field-ТИП" data-id="ID_ПОЛЯ">',
  '  <div class="linked-form__field__label" title="Подпись"><span>Подпись</span></div>',
  '  <div class="linked-form__field__value">…контрол…</div>',
  '</div>',
  '```',
  '',
  'Всё лежит внутри `.card-holder__fields` — большая часть правил написана через',
  'этот контейнер, без него поля разъезжаются.',
  '',
  '## Типы',
  '',
  '| Класс | Тип | Контрол | Поведение |',
  '|---|---|---|---|',
  ...TYPES.map((t) => '| `' + t.match + '` | ' + t.title + ' | ' + (taken.has(t.key) ? 'есть в наборе' : '**нет в этом аккаунте**') + ' | ' + t.note + ' |'),
  '',
  '## Поведение, которое пришлось переписать',
  '',
  'Разметку и стили дамп сохраняет, а обработчики — нет. В `fields.html` заново написаны:',
  '',
  '* клик по значению включает правку, `Enter` сохраняет, `Esc` возвращает прежнее значение,',
  '  клик мимо — тоже сохранение (в amoCRM так же);',
  '* список: вся `ul.control--select--list` лежит в DOM, открытие — добавление класса',
  '  `control--select--list-opened`, выбранный пункт помечается `control--select--list--item-selected`;',
  '* календарь: виджет Kalendae, `div.kalendae.k-floating` позиционируется под полем,',
  '  дни — `span[data-date="ГГГГ-ММ-ДД"]` внутри `.k-days`;',
  '* флаг — нативный `input[type=checkbox]`, вид рисует `span.control-checkbox__helper`.',
  '',
].join('\n');
fs.writeFileSync(path.join(OUT, 'FIELDS.md'), md);

console.log('типов в наборе:', taken.size, '| не нашлось:', missing.map((m) => m.key).join(', ') || '—');
console.log('разметка', Math.round(markup.length / 1024) + ' KB, css', Math.round(css.length / 1024) + ' KB');
console.log('-> blocks/fields.html, fields.raw.html, fields.css, FIELDS.md');
