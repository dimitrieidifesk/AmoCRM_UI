// Вытаскивает крупные готовые куски интерфейса — не атомарные BEM-блоки,
// а то, из чего реально собирается экран: карточку сделки, колонку воронки,
// строку задачи, событие в ленте, звонок, поля ввода в карточке.
//
// Для каждого куска кладём рядом: разметку как есть, весь её CSS из корпуса
// и самодостаточную страницу с переключателем светлой/тёмной темы.
const fs = require('fs');
const path = require('path');
const { splitDeclarations, splitDeclaration } = require('./css-utils');
const { parse } = require('node-html-parser');
const { toDarkFor } = require('./color');

const ROOT = path.resolve(__dirname, '..', 'extracted');
const PAGES = path.join(ROOT, 'pages');
const OUT = path.join(ROOT, 'blocks');

// page — из какого дампа берём, variants — сколько разных вариантов собрать
const MANIFEST = [
  { id: 'left-menu', title: 'Левое меню', page: 'lead-detail', selector: '.left-menu' },
  { id: 'kanban-column', title: 'Колонка воронки', page: 'leads-pipeline', selector: '.pipeline_status', variants: 2 },
  { id: 'kanban-lead-card', title: 'Карточка сделки на канбане', page: 'leads-pipeline', selector: '.pipeline_leads__item', variants: 5 },
  { id: 'lead-card', title: 'Карточка сделки целиком', page: 'lead-detail', selector: '.card-holder' },
  { id: 'lead-card-fields', title: 'Панель полей карточки сделки', page: 'lead-detail', selector: '.card-holder__fields' },
  { id: 'lead-field', title: 'Поле ввода в карточке', page: 'lead-detail', selector: '.linked-form__field', variants: 14 },
  { id: 'lead-feed', title: 'Лента событий карточки', page: 'lead-detail', selector: '.card-holder__feed' },
  { id: 'card-widgets', title: 'Правая колонка виджетов', page: 'lead-detail', selector: '.card-widgets' },
  { id: 'feed-note', title: 'Событие в ленте', page: 'lead-detail', selector: '.feed-note-wrapper', variants: 8 },
  { id: 'feed-note-call', title: 'Звонок в ленте', page: 'contact-detail', selector: '.feed-note-wrapper-call_in_out', variants: 2 },
  { id: 'feed-note-task', title: 'Задача в ленте', page: 'contact-detail', selector: '.feed-note-wrapper-task', variants: 2 },
  { id: 'task-row', title: 'Строка задачи', page: 'tasks', selector: '.todo-line__item', variants: 6 },
  { id: 'list-row', title: 'Строка таблицы сделок', page: 'leads-list', selector: '.list-row', variants: 5 },
  { id: 'list-top', title: 'Верхняя панель списка', page: 'leads-list', selector: '.list__body-right__top' },
  { id: 'filter-panel', title: 'Панель фильтров (открытая)', page: 'leads-filter-open', selector: '.filter-search' },
  { id: 'filter-presets', title: 'Пресеты фильтра', page: 'leads-filter-open', selector: '.filter-search__left' },
  { id: 'filter-fields', title: 'Поля фильтра и теги', page: 'leads-filter-open', selector: '.filter-search__right' },
  { id: 'filter-actions', title: 'Кнопки фильтра', page: 'leads-filter-open', selector: '.filter__params_manage' },
  { id: 'filter-date', title: 'Фильтр по периоду', page: 'leads-filter-open', selector: '.date_filter', variants: 3 },
  { id: 'list-mass-actions', title: 'Массовые действия над списком', page: 'leads-list-selected', selector: '.list-multiple-actions' },
  { id: 'list-header', title: 'Шапка таблицы', page: 'leads-list-selected', selector: '.list-row-head' },
  { id: 'list-top-search', title: 'Строка поиска над списком', page: 'leads-list-selected', selector: '.list-top-search' },
  { id: 'pagination', title: 'Постраничная навигация', page: 'leads-list-selected', selector: '.pagination-buttons' },
  { id: 'dp-sources', title: 'Источники сделок (digital pipeline)', page: 'pipeline-setup', selector: '.dp-sources' },
  { id: 'switcher-dp', title: 'Тумблер', page: 'pipeline-setup', selector: '.switcher_wrapper', variants: 4 },
  { id: 'imbox-shell', title: 'imBox: каркас экрана', page: 'imbox', selector: '.inbox-messaging__wrapper' },
  { id: 'imbox-aside', title: 'imBox: список бесед', page: 'imbox', selector: '.aside-inbox' },
  { id: 'imbox-filter', title: 'imBox: строка фильтра', page: 'imbox', selector: '.search-container-wrapper' },
  { id: 'lead-add-form', title: 'Форма создания сделки', page: 'lead-add', selector: '.card-holder' },
  { id: 'contact-card', title: 'Карточка контакта', page: 'contact-detail', selector: '.card-holder' },
  { id: 'notification-item', title: 'Уведомление', page: 'lead-detail', selector: '.notification__item', variants: 3 },
  { id: 'dashboard-tile', title: 'Плитка рабочего стола', page: 'dashboard', selector: '.dashboard-tile__item', variants: 6 },
  { id: 'pipeline-status-setup', title: 'Редактор этапа воронки', page: 'settings-pipeline', selector: '.pipeline_cell-head', variants: 3 },
  { id: 'dp-loss-reasons', title: 'Причины отказа (digital pipeline)', page: 'settings-pipeline', selector: '.dp-leads-loss-reasons', variants: 1 },
  { id: 'inbox-list', title: 'Список диалогов', page: 'imbox', selector: '.inbox-list', variants: 1 },
  { id: 'control-select', title: 'Селект', page: 'lead-detail', selector: '.control--select', variants: 6 },
  { id: 'switcher', title: 'Переключатель', page: 'settings', selector: '.switcher', variants: 4 },
  { id: 'tag', title: 'Тег', page: 'lead-detail', selector: '.tag', variants: 2 },
  { id: 'card-fields-buttons', title: 'Кнопки под полями карточки', page: 'lead-detail', selector: '.card-fields__button-block', variants: 1 },
  { id: 'checkbox', title: 'Чекбокс', page: 'leads-list', selector: '.control-checkbox', variants: 4 },
  { id: 'text-input', title: 'Текстовое поле', page: 'leads-list', selector: '.text-input', variants: 6 },
  { id: 'button', title: 'Кнопки', page: 'leads-list', selector: '.button-input', variants: 8 },
];

// ---------- корпус CSS ----------

const cssFiles = [];
for (const dir of [path.join(ROOT, 'css'), path.join(ROOT, 'css', 'chunks')]) {
  for (const f of fs.readdirSync(dir).sort()) if (f.endsWith('.css')) cssFiles.push(path.join(dir, f));
}

function* cssRules(css) {
  let i = 0;
  const at = [];
  let start = 0;
  while (i < css.length) {
    const ch = css[i];
    if (ch === '{') {
      const head = css.slice(start, i).trim();
      if (head.startsWith('@') && /^@(media|supports|layer|container|document)/.test(head)) {
        at.push(head); i++; start = i; continue;
      }
      let depth = 1, j = i + 1;
      while (j < css.length && depth > 0) {
        if (css[j] === '{') depth++;
        else if (css[j] === '}') depth--;
        j++;
      }
      if (head && !head.startsWith('@')) yield { selector: head, body: css.slice(i + 1, j - 1), at: [...at] };
      i = j; start = i; continue;
    }
    if (ch === '}') { at.pop(); i++; start = i; continue; }
    i++;
  }
}

// Порядок стилей берём тот же, что был на живой странице: иначе выигрывает
// не то правило, что в реальном интерфейсе, и блок красится не в те цвета.
// Часть бандлов сохранена без хеша в имени (67501.css), поэтому ищем и по нему,
// иначе главный бандл интерфейса просто не попадёт в подборку.
const localCss = new Map();
for (const f of cssFiles) {
  const base = path.basename(f);
  localCss.set(base, f);
  const id = base.split('.')[0];
  if (!localCss.has(id)) localCss.set(id, f);
}

const pageCssIndex = new Map(); // страница -> { rules, byClass, base }

function buildPageIndex(page) {
  if (pageCssIndex.has(page)) return pageCssIndex.get(page);
  const html = fs.readFileSync(path.join(PAGES, page + '.html'), 'utf8');
  const hrefs = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
  const files = [];
  for (const href of hrefs) {
    const base = href.split('/').pop().split('?')[0];
    const hit = localCss.get(base) || localCss.get(base.split('.')[0]);
    if (hit) files.push(hit);
    else console.log('  !! нет локальной копии', base);
  }
  if (!files.length) files.push(...cssFiles); // на всякий случай

  const rules = [];
  const byClass = new Map();
  const base = [];
  for (const file of files) {
    const source = path.relative(ROOT, file).split(path.sep).join('/');
    for (const r of cssRules(fs.readFileSync(file, 'utf8'))) {
      const idx = rules.length;
      rules.push({ ...r, source });
      const classes = [...r.selector.matchAll(/\.(-?[a-zA-Z_][a-zA-Z0-9_-]*)/g)].map((m) => m[1]);
      if (!classes.length) {
        if (/^[a-z*:,\s>+~[\]="'-]+$/i.test(r.selector) && r.selector.length < 120) base.push(idx);
        continue;
      }
      for (const c of new Set(classes)) {
        if (!byClass.has(c)) byClass.set(c, new Set());
        byClass.get(c).add(idx);
      }
    }
  }
  console.log('  индекс', page + ':', files.length, 'файлов,', rules.length, 'правил');
  const idx = { rules, byClass, base };
  pageCssIndex.set(page, idx);
  return idx;
}

const COLOR_PROP = /^(color|background|background-color|background-image|border(-(top|right|bottom|left))?(-color)?|outline(-color)?|box-shadow|text-shadow|fill|stroke|caret-color|column-rule-color|-webkit-text-fill-color|text-decoration-color|accent-color)$/;
const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g;

/** Вешает признак тёмной темы на корневой элемент селектора. */
function darkify(selector) {
  return selector
    .split(',')
    .map((part) => {
      const s = part.trim();
      if (/^html\b/.test(s)) return s.replace(/^html/, 'html[data-color-scheme="dark"]');
      if (/^:root\b/.test(s)) return s.replace(/^:root/, ':root[data-color-scheme="dark"]');
      if (/^body\b/.test(s)) return s.replace(/^body/, 'html[data-color-scheme="dark"] body');
      return '[data-color-scheme="dark"] ' + s;
    })
    .join(', ');
}

/**
 * Тёмный слой для набора правил.
 * Переносим ВСЕ цветовые объявления, а не только те, где цвет зашит литералом:
 * иначе в тёмной теме побеждает не то правило, что в светлой, и блок красится
 * в случайные цвета. Литералы пересчитываем, var(--…) оставляем — их подменит
 * тёмный набор токенов.
 */
function buildDark(orderedRules) {
  const out = [];
  for (const r of orderedRules) {
    const decls = [];
    for (const decl of splitDeclarations(r.body)) {
      const kv = splitDeclaration(decl);
      if (!kv) continue;
      const prop = kv[0].toLowerCase();
      if (prop.startsWith('--') || !COLOR_PROP.test(prop)) continue;
      COLOR_LITERAL.lastIndex = 0;
      decls.push('  ' + prop + ':' + kv[1].replace(COLOR_LITERAL, (c) => toDarkFor(prop, c) || c));
    }
    if (!decls.length) continue;
    out.push(
      r.at.map((a, i) => '  '.repeat(i) + a + ' {\n').join('') +
        '  '.repeat(r.at.length) + darkify(r.selector) + ' {\n' + decls.join(';\n') + ';\n' +
        '  '.repeat(r.at.length) + '}\n' +
        r.at.map((a, i) => '  '.repeat(r.at.length - 1 - i) + '}\n').join('')
    );
  }
  return out.join('');
}

const renderRule = (r) =>
  r.at.map((a, i) => '  '.repeat(i) + a + ' {\n').join('') +
  '  '.repeat(r.at.length) + r.selector + ' {' + r.body.trim() + '}\n' +
  r.at.map((a, i) => '  '.repeat(r.at.length - 1 - i) + '}\n').join('');

// ---------- спрайт иконок ----------

const spriteSrc = fs.readFileSync(path.join(ROOT, 'icons', 'sprite.svg'), 'utf8');
const symbols = new Map();
for (const m of spriteSrc.matchAll(/<symbol\b[^>]*\bid="([^"]+)"[\s\S]*?<\/symbol>/g)) symbols.set(m[1], m[0]);

// ---------- разбор дампов ----------

const rootAttrs = new Map(); // страница -> { htmlClass, bodyClass }

function getRootAttrs(page) {
  if (rootAttrs.has(page)) return rootAttrs.get(page);
  const html = fs.readFileSync(path.join(PAGES, page + '.html'), 'utf8').slice(0, 20000);
  const h = /<html[^>]*\sclass="([^"]*)"/.exec(html);
  const b = /<body[^>]*\sclass="([^"]*)"/.exec(html);
  const v = { htmlClass: h ? h[1] : '', bodyClass: b ? b[1] : '' };
  rootAttrs.set(page, v);
  return v;
}

const pageCache = new Map();
const getPage = (name) => {
  if (!pageCache.has(name)) {
    pageCache.set(name, parse(fs.readFileSync(path.join(PAGES, name + '.html'), 'utf8'), { comment: false }));
  }
  return pageCache.get(name);
};

/** Убирает из копии узла скрипты и служебный мусор. */
function cleanNode(node) {
  const clone = parse(node.outerHTML).firstChild;
  for (const s of clone.querySelectorAll('script')) s.remove();
  for (const el of clone.querySelectorAll('[style]')) {
    const v = el.getAttribute('style');
    if (v && v.length > 400) el.setAttribute('style', v.slice(0, 200) + '/*…*/');
  }
  return clone;
}

/**
 * Оборачивает кусок в цепочку его родителей (только теги и классы).
 * Половина правил amoCRM написана через контейнер — `.card-holder__fields .foo`,
 * `.list__body-right .bar`. Вырванный из окружения блок такие правила теряет
 * и разъезжается, поэтому окружение восстанавливаем пустыми обёртками.
 */
function wrapInAncestors(el, inner, maxDepth = 6) {
  const chain = [];
  let node = el.parentNode;
  while (node && node.rawTagName && chain.length < maxDepth) {
    const tag = node.rawTagName.toLowerCase();
    if (tag === 'body' || tag === 'html') break;
    const cls = (node.getAttribute('class') || '').split(/\s+/).filter(Boolean).join(' ');
    if (cls) chain.push({ tag, cls });
    node = node.parentNode;
  }
  let out = inner;
  for (const { tag, cls } of chain) {
    // demo-wrap — метка для демо-страницы: у обёрток снимаем ограничения по
    // высоте и прокрутке, они здесь нужны только ради селекторов.
    out = '<' + tag + ' class="' + cls + ' demo-wrap">' + out + '</' + tag + '>';
  }
  return out;
}

/** Подпись элемента, чтобы among вариантов брать разные, а не пять одинаковых. */
const signature = (el) => {
  const cls = (el.getAttribute('class') || '').split(/\s+/).filter(Boolean).sort().join('.');
  const kids = el.querySelectorAll('*').length;
  return cls + '#' + Math.round(Math.log2(kids + 1));
};

fs.mkdirSync(OUT, { recursive: true });
const built = [];

for (const item of MANIFEST) {
  let doc;
  try {
    doc = getPage(item.page);
  } catch {
    console.log('!! нет дампа', item.page, 'для', item.id);
    continue;
  }
  const found = doc.querySelectorAll(item.selector);
  if (!found.length) {
    console.log('!! не найдено', item.selector, 'на', item.page);
    continue;
  }

  const want = item.variants || 1;
  const picked = [];
  const seenSig = new Set();
  for (const el of found) {
    const sig = signature(el);
    if (seenSig.has(sig)) continue;
    seenSig.add(sig);
    picked.push(el);
    if (picked.length >= want) break;
  }
  while (picked.length < Math.min(want, found.length)) picked.push(found[picked.length]);

  const markup = picked.map((el, i) =>
    '<!-- ' + item.title + ' — вариант ' + (i + 1) + ' (' + item.page + ', ' + item.selector + ') -->\n' +
    wrapInAncestors(el, cleanNode(el).outerHTML)
  ).join('\n\n');

  // весь CSS, который может задеть этот кусок — в порядке загрузки страницы
  const { rules: pageRules, byClass, base } = buildPageIndex(item.page);
  const root = getRootAttrs(item.page);
  const classes = new Set([...root.htmlClass.split(/\s+/), ...root.bodyClass.split(/\s+/)].filter(Boolean));
  for (const el of picked) {
    let up = el.parentNode;
    for (let d = 0; up && up.rawTagName && d < 6; d++, up = up.parentNode) {
      for (const c of (up.getAttribute('class') || '').split(/\s+/)) if (c) classes.add(c);
    }
    for (const node of [el, ...el.querySelectorAll('*')]) {
      for (const c of (node.getAttribute('class') || '').split(/\s+/)) if (c) classes.add(c);
    }
  }
  const idxs = new Set(base);
  for (const c of classes) for (const i of byClass.get(c) || []) idxs.add(i);
  const ordered = [...idxs].sort((a, b) => a - b).map((i) => pageRules[i]);
  const css = ordered.map(renderRule).join('');
  const darkCss = buildDark(ordered);

  // иконки, на которые ссылается разметка
  const ids = new Set();
  for (const m of markup.matchAll(/(?:xlink:)?href="#([^"]+)"/g)) if (symbols.has(m[1])) ids.add(m[1]);
  const sprite = ids.size
    ? '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">' + [...ids].map((i) => symbols.get(i)).join('') + '</svg>\n'
    : '';

  fs.writeFileSync(path.join(OUT, item.id + '.raw.html'), markup + '\n');
  fs.writeFileSync(path.join(OUT, item.id + '.css'), css);
  fs.writeFileSync(path.join(OUT, item.id + '.dark.css'), darkCss);

  const demo = `<!doctype html>
<html lang="ru" data-color-scheme="light" class="${root.htmlClass}"><head><meta charset="utf-8">
<title>${item.title} — amoCRM</title>
<link rel="stylesheet" href="${item.id}.css">
<link rel="stylesheet" href="../design-system/theme-light.css">
<link rel="stylesheet" href="../design-system/theme-dark.css">
<style>
  .demo-bar { position:sticky; top:0; z-index:99999; display:flex; gap:12px; align-items:center;
    padding:10px 14px; background:#111827; color:#fff; font:13px/1.4 -apple-system,Segoe UI,Roboto,sans-serif; }
  .demo-bar b { font-weight:600; }
  .demo-bar button { background:#2b7fff; color:#fff; border:0; border-radius:6px; padding:5px 12px; cursor:pointer; font:inherit; }
  .demo-bar a { color:#9ec5ff; }
  .demo-wrap { height:auto !important; min-height:0 !important; max-height:none !important;
    overflow:visible !important; flex:none !important; width:auto !important;
    /* абсолютные обёртки схлопываются в ноль, если вырвать их из экрана */
    position:static !important; inset:auto !important; transform:none !important; }
  .demo-stage { position:relative; padding:20px; min-height:60vh; background:var(--palette-background-default,#fff); color:var(--palette-text-primary,#363b44); }
</style></head>
<body class="${root.bodyClass}">
<div class="demo-bar">
  <b>${item.title}</b>
  <span>${item.page} · ${item.selector} · вариантов: ${picked.length}</span>
  <button id="theme">тёмная тема</button>
  <button id="reveal">показать скрытое</button>
  <a href="index.html">← все блоки</a>
</div>
<div class="demo-stage">
${sprite}${markup}
</div>
<script>
// Панели и выпадашки в amoCRM позиционированы абсолютно относительно своего
// экрана. Вырванные из него, они уезжают за пределы видимости — поэтому
// у корневых элементов блока смещение сбрасываем.
for (const el of document.querySelectorAll('.demo-stage > *')) {
  const cs = getComputedStyle(el);
  if (cs.position === 'absolute' || cs.position === 'fixed') {
    el.style.position = 'relative';
    el.style.inset = 'auto';
    el.style.margin = '0';
  }
}

// Часть кусков интерфейса лежит в DOM спрятанной — панель уведомлений,
// список бесед, кнопки под полями. Снимаем классы вида hidden, иначе на
// странице будет пусто.
function reveal() {
  for (const el of document.querySelectorAll('.demo-stage *')) {
    const cls = el.getAttribute('class');
    if (cls && /(^|[\s_-])hidden([\s_-]|$)/.test(cls)) {
      el.setAttribute('class', cls.replace(/[a-zA-Z0-9_-]*hidden[a-zA-Z0-9_-]*/g, '').trim());
    }
    if (el.style && el.style.display === 'none') el.style.display = '';
  }
}
document.getElementById('reveal').addEventListener('click', reveal);

// Если без этого блок вообще не виден — раскрываем сразу.
const alive = () => [...document.querySelectorAll('.demo-stage *')]
  .filter((n) => { const r = n.getBoundingClientRect(); return r.height > 8 && r.width > 8; }).length;
if (alive() < 3) reveal();

const btn = document.getElementById('theme');
btn.addEventListener('click', () => {
  const dark = document.documentElement.dataset.colorScheme === 'dark';
  document.documentElement.dataset.colorScheme = dark ? 'light' : 'dark';
  btn.textContent = dark ? 'тёмная тема' : 'светлая тема';
});
</script>
</body></html>`;
  fs.writeFileSync(path.join(OUT, item.id + '.html'), demo);

  built.push({ ...item, variants: picked.length, markupSize: markup.length, cssSize: css.length, rules: idxs.size });
  console.log('+', item.id, '— вариантов', picked.length + ',', Math.round(markup.length / 1024) + ' KB разметки,', idxs.size, 'правил CSS');
}

const index = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><title>Блоки интерфейса amoCRM</title>
<style>
 body { font:14px/1.6 -apple-system,Segoe UI,Roboto,sans-serif; background:#f2f4f7; color:#1a1d24; margin:0; padding:24px; }
 h1 { font-size:19px; margin:0 0 4px; }
 p.sub { color:#6b7280; margin:0 0 20px; }
 .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(280px,1fr)); gap:12px; }
 a.card { display:block; background:#fff; border:1px solid #e2e6ee; border-radius:10px; padding:14px; text-decoration:none; color:inherit; }
 a.card:hover { border-color:#2b7fff; }
 a.card b { display:block; font-size:14px; margin-bottom:4px; }
 a.card span { color:#6b7280; font-size:12px; }
 code { font-family:ui-monospace,Consolas,monospace; font-size:11px; color:#2b7fff; }
</style></head><body>
<h1>Блоки интерфейса amoCRM</h1>
<p class="sub">Крупные куски экранов с полной разметкой и собранным под них CSS. В каждом — переключатель светлой и тёмной темы.</p>
<div class="grid">
<a class="card" href="fields.html" style="border-color:#2b7fff"><b>Поля карточки — справочник</b><span>все типы полей с рабочим редактированием: клик, Enter, Esc, список, календарь</span></a>
${built.map((b) => `<a class="card" href="${b.id}.html"><b>${b.title}</b><span><code>${b.selector}</code><br>вариантов: ${b.variants} · разметки ${Math.round(b.markupSize / 1024)} KB · CSS ${Math.round(b.cssSize / 1024)} KB (${b.rules} правил)</span></a>`).join('\n')}
</div>
</body></html>`;
fs.writeFileSync(path.join(OUT, 'index.html'), index);
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(built, null, 1));

console.log('\nсобрано блоков:', built.length, '-> extracted/blocks/');
