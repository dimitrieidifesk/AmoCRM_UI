// Чистит список компонентов, раскладывает по разделам и собирает каталог,
// в котором каждый компонент показан вживую: разметка amoCRM + её же стили,
// изолированные в shadow DOM, чтобы соседи не влияли друг на друга.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'extracted');
const COMP = path.join(ROOT, 'components');

const SVG_PRIMITIVES = new Set([
  'path', 'g', 'circle', 'rect', 'use', 'defs', 'stop', 'lineargradient', 'radialgradient',
  'polygon', 'ellipse', 'line', 'polyline', 'mask', 'clippath', 'filter', 'text', 'tspan', 'symbol',
]);

const CATEGORIES = [
  ['Кнопки', /^(button|btn)/],
  ['Поля ввода', /(text-input|^input|textarea|autosized|wysiwyg|search-input|^field)/],
  ['Выбор и списки значений', /(select|dropdown|suggest|combobox|autocomplete|multiselect|picker)/],
  ['Переключатели и флаги', /(checkbox|radio|switcher|toggler|toggle|slider-control)/],
  ['Модальные окна', /(modal|popup|dialog|overlay|lightbox|confirm)/],
  ['Меню и навигация', /(^nav|menu|aside|tabs?|breadcrumb|pagination|sidebar|header|topbar)/],
  ['Таблицы и списки', /(table|list-row|^list|row|cell|grid|content-table)/],
  ['Карточки и виджеты', /(card|widget|tile|panel|box)/],
  ['Воронка и статусы', /(pipeline|status|funnel|kanban|stage|dp-)/],
  ['Лента, чат, письма', /(feed|chat|message|note|mail|talk|imbox|inbox)/],
  ['Подсказки и уведомления', /(tips?|tooltip|hint|notification|alert|badge|toast|banner|counter)/],
  ['Фильтры и поиск', /(filter|search)/],
  ['Задачи и календарь', /(task|todo|calendar|date|time|period)/],
  ['Аватары и пользователи', /(avatar|user|person|contact)/],
  ['Загрузка и прогресс', /(loader|spinner|progress|skeleton|preload)/],
  ['Иконки', /(^icon|^svg)/],
  ['Аналитика и графики', /(chart|graph|stat|analytic|report|diagram)/],
  ['Разное', /./],
];

const index = JSON.parse(fs.readFileSync(path.join(COMP, 'index.json'), 'utf8'));

// 1. выкидываем то, что компонентом не является: куски SVG-иллюстраций
const kept = [];
for (const item of index) {
  const file = path.join(COMP, item.file);
  const html = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const firstTag = (html.match(/<([a-zA-Z][a-zA-Z0-9-]*)/) || [])[1] || '';
  const isSvgJunk = SVG_PRIMITIVES.has(firstTag.toLowerCase());
  const isHashName = /^a[0-9a-f]{8,}$/.test(item.block);
  if (isSvgJunk || isHashName) {
    fs.rmSync(file, { force: true });
    if (item.css) fs.rmSync(path.join(COMP, item.css), { force: true });
    continue;
  }
  item.html = html;
  kept.push(item);
}

// 2. раскладываем по разделам
for (const item of kept) {
  item.category = (CATEGORIES.find(([, re]) => re.test(item.block)) || ['Разное'])[0];
}
const byCat = new Map(CATEGORIES.map(([c]) => [c, []]));
for (const item of kept) byCat.get(item.category).push(item);
for (const list of byCat.values()) list.sort((a, b) => b.count - a.count);

const clean = kept.map(({ html, ...rest }) => rest);
fs.writeFileSync(path.join(COMP, 'index.json'), JSON.stringify(clean, null, 1));

// 3. каталог
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nav = [...byCat]
  .filter(([, l]) => l.length)
  .map(([c, l]) => '<a href="#' + encodeURIComponent(c) + '">' + c + ' <b>' + l.length + '</b></a>')
  .join('');

let body = '';
for (const [cat, list] of byCat) {
  if (!list.length) continue;
  body += '<section id="' + encodeURIComponent(cat) + '"><h2>' + cat + ' <span>' + list.length + '</span></h2><div class="grid">';
  for (const item of list) {
    body +=
      '<article class="comp" data-block="' + esc(item.block) + '">' +
      '<header><h3>' + esc(item.block) + '</h3>' +
      '<span class="meta">' + item.count + ' шт · ' + (item.cssRules || 0) + ' правил CSS</span></header>' +
      '<div class="stage"><div class="host"></div></div>' +
      '<footer><a href="components/' + item.file + '" target="_blank">HTML</a>' +
      (item.css ? '<a href="components/' + item.css + '" target="_blank">CSS</a>' : '') +
      '<span class="pages">' + item.pages.join(', ') + '</span></footer>' +
      '</article>';
  }
  body += '</div></section>';
}

const page = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<title>Каталог UI-элементов amoCRM</title>
<link rel="stylesheet" href="design-system/tokens.merged.css">
<link rel="stylesheet" href="design-system/theme-dark.tokens.css">
<style>
  :root { color-scheme: light; --bg:#f2f4f7; --card:#fff; --line:#e2e6ee; --ink:#1a1d24; --dim:#6b7280; --accent:#2b7fff; }
  :root[data-color-scheme="dark"] { color-scheme: dark; --bg:#0e0f11; --card:#17191c; --line:#282c31; --ink:#e6e8ec; --dim:#8b9199; --accent:#5c96ff; }
  :root[data-color-scheme="dark"] .stage { background:#121212; }
  * { box-sizing: border-box; }
  body { margin:0; font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif; background:var(--bg); color:var(--ink); }
  header.top { position:sticky; top:0; z-index:10; background:var(--card); border-bottom:1px solid var(--line); padding:14px 20px; }
  header.top h1 { margin:0 0 8px; font-size:17px; }
  nav a { display:inline-block; margin:0 10px 6px 0; color:var(--dim); text-decoration:none; font-size:12px; }
  nav a b { color:var(--accent); }
  nav a:hover { color:var(--ink); }
  #q { width:280px; padding:6px 10px; border:1px solid var(--line); border-radius:6px; font-size:13px; }
  .force-label { font-size:12px; color:var(--dim); margin-left:12px; cursor:pointer; }
  section { padding:20px; }
  section h2 { font-size:16px; margin:0 0 12px; }
  section h2 span { color:var(--dim); font-weight:400; font-size:13px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(320px,1fr)); gap:14px; }
  .comp { background:var(--card); border:1px solid var(--line); border-radius:10px; overflow:hidden; display:flex; flex-direction:column; }
  .comp header { padding:10px 12px; border-bottom:1px solid var(--line); }
  .comp h3 { margin:0; font-size:13px; font-family:ui-monospace,Consolas,monospace; }
  .meta { font-size:11px; color:var(--dim); }
  .stage { padding:14px; min-height:70px; background:#fff; overflow:auto; max-height:340px; }
  .comp footer { margin-top:auto; padding:8px 12px; border-top:1px solid var(--line); font-size:11px; display:flex; gap:10px; align-items:center; }
  .comp footer a { color:var(--accent); text-decoration:none; }
  .pages { color:var(--dim); margin-left:auto; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:150px; }
  .hidden { display:none; }
</style></head>
<body>
<header class="top">
  <h1>Каталог UI-элементов amoCRM <small style="font-weight:400;color:var(--dim)">— ${clean.length} компонентов, снято с живого интерфейса</small></h1>
  <input id="q" placeholder="фильтр по названию блока…">
  <label class="force-label"><input type="checkbox" id="force"> показывать скрытые (модалки, меню, выпадашки)</label>
  <label class="force-label"><input type="checkbox" id="dark"> тёмная тема</label>
  <nav>${nav}</nav>
</header>
${body}
<script>
// Превью рендерим лениво и в shadow DOM: стили amoCRM глобальные,
// иначе они разнесут вёрстку самого каталога.
// Спрайт иконок один на всё приложение, но <use> не видит символы за пределами
// своего shadow root — поэтому каждому превью отдаём только нужные ему символы.
const symbols = new Map();
const spriteReady = fetch('icons/sprite.svg')
  .then(r => r.text())
  .then(t => {
    const doc = new DOMParser().parseFromString(t, 'image/svg+xml');
    doc.querySelectorAll('symbol[id]').forEach(s => symbols.set(s.id, s.outerHTML));
  })
  .catch(() => {});

function spriteFor(html) {
  const ids = new Set();
  for (const m of html.matchAll(/(?:xlink:)?href="#([^"]+)"/g)) if (symbols.has(m[1])) ids.add(m[1]);
  if (!ids.size) return '';
  return '<svg style="display:none">' + [...ids].map(id => symbols.get(id)).join('') + '</svg>';
}

async function render(card) {
  if (card.dataset.done) return;
  card.dataset.done = '1';
  const block = card.dataset.block;
  const host = card.querySelector('.host');
  try {
    const [html, css, dark] = await Promise.all([
      fetch('components/html/' + block + '.html').then(r => r.ok ? r.text() : ''),
      fetch('components/css/' + block + '.css').then(r => r.ok ? r.text() : '').catch(() => ''),
      fetch('components/dark/' + block + '.css').then(r => r.ok ? r.text() : '').catch(() => ''),
    ]);
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML =
      '<style>@import url("design-system/tokens.merged.css");</style>' +
      '<style>' + css + '</style>' +
      // Модалки, меню и выпадашки по умолчанию скрыты — этот стиль включается
      // галочкой в шапке и раскрывает их прямо в карточке каталога.
      '<style class="force" media="not all">:host > *:not(style):not(svg){display:block !important;visibility:visible !important;opacity:1 !important;position:static !important;transform:none !important}</style>' +
      // тёмный слой лежит рядом выключенным: правила внутри shadow DOM не видят
      // атрибут темы на <html>, поэтому включаем их подменой media
      '<style class="dark" media="not all">' + dark + '</style>' +
      spriteFor(html) + html;
    if (document.getElementById('force').checked) toggleForce(root, true);
    if (document.getElementById('dark').checked) toggleDark(root, true);
  } catch (err) {
    host.textContent = 'не удалось отрисовать: ' + err.message;
  }
}

// Рисуем очередью, а не по IntersectionObserver: свёрнутая панель браузера
// не считает элементы видимыми, и превью просто не появлялись бы.
(async () => {
  await spriteReady;
  const cards = [...document.querySelectorAll('.comp')];
  for (let i = 0; i < cards.length; i += 12) {
    await Promise.all(cards.slice(i, i + 12).map(render));
    await new Promise(r => setTimeout(r, 0));
  }
  document.body.dataset.ready = '1';
})();

function toggleDark(root, on) {
  const s = root.querySelector('style.dark');
  if (s) s.media = on ? 'all' : 'not all';
}

document.getElementById('dark').addEventListener('change', (e) => {
  document.documentElement.dataset.colorScheme = e.target.checked ? 'dark' : 'light';
  document.querySelectorAll('.host').forEach(h => h.shadowRoot && toggleDark(h.shadowRoot, e.target.checked));
});

function toggleForce(root, on) {
  const s = root.querySelector('style.force');
  if (s) s.media = on ? 'all' : 'not all';
}

document.getElementById('force').addEventListener('change', (e) => {
  document.querySelectorAll('.host').forEach(h => h.shadowRoot && toggleForce(h.shadowRoot, e.target.checked));
});

document.getElementById('q').addEventListener('input', (e) => {
  const v = e.target.value.trim().toLowerCase();
  document.querySelectorAll('.comp').forEach(c => {
    c.classList.toggle('hidden', v && !c.dataset.block.toLowerCase().includes(v));
  });
  document.querySelectorAll('section').forEach(s => {
    s.classList.toggle('hidden', !s.querySelector('.comp:not(.hidden)'));
  });
});
</script>
</body></html>`;

fs.writeFileSync(path.join(ROOT, 'catalog.html'), page);

const md = ['# Компоненты amoCRM по разделам', '', 'Всего: ' + clean.length, ''];
for (const [cat, list] of byCat) {
  if (!list.length) continue;
  md.push('## ' + cat + ' (' + list.length + ')', '');
  for (const it of list) {
    md.push('- `' + it.block + '` — ' + it.count + ' вхожд., ' + (it.cssRules || 0) + ' правил CSS · [html](' + it.file + ')' + (it.css ? ' · [css](' + it.css + ')' : ''));
  }
  md.push('');
}
fs.writeFileSync(path.join(COMP, 'README.md'), md.join('\n'));

console.log('осталось компонентов:', clean.length, '(выброшено', index.length - clean.length + ')');
console.log('-> extracted/catalog.html, extracted/components/README.md');
