// Вытаскивает адаптивный и сенсорный слои дизайн-системы.
//
// Отдельного мобильного интерфейса у amoCRM нет: разметка та же, отличаются
// только две вещи — медиазапросы, которые переставляют существующие блоки, и
// ветка html.touch, где :hover заменён на :active. Их и собираем по отдельности.
const fs = require('fs');
const path = require('path');
const { iterateRules, renderRule, cssFiles, ROOT } = require('./page-css');

const DS = path.join(ROOT, 'design-system');
fs.mkdirSync(DS, { recursive: true });

const TOUCH = /(^|[\s,])(html\.touch|\.touch)\b/;
const NO_TOUCH = /(^|[\s,])(html\.no-touch|\.no-touch)\b/;

const byBreakpoint = new Map(); // ширина -> [правила]
const touchRules = [];
const noTouchRules = [];
const seen = new Set();

let total = 0;
for (const file of cssFiles) {
  const source = path.relative(ROOT, file).split(path.sep).join('/');
  for (const r of iterateRules(fs.readFileSync(file, 'utf8'))) {
    total++;
    const key = r.selector + '|' + r.at.join('|') + '|' + r.body.length;
    if (seen.has(key)) continue;
    seen.add(key);

    const media = r.at.find((a) => /max-width/.test(a));
    if (media) {
      const m = /max-width:\s*(\d+)px/.exec(media);
      const bp = m ? Number(m[1]) : 0;
      if (!byBreakpoint.has(bp)) byBreakpoint.set(bp, []);
      byBreakpoint.get(bp).push({ ...r, source });
    }
    if (TOUCH.test(r.selector)) touchRules.push({ ...r, source });
    else if (NO_TOUCH.test(r.selector)) noTouchRules.push({ ...r, source });
  }
}

// ---------- адаптив ----------

const breakpoints = [...byBreakpoint.keys()].sort((a, b) => b - a);
let out =
  '/* Адаптивный слой amoCRM: все правила под @media (max-width), сгруппированные\n' +
  ' * по точкам перелома — от широкой к узкой. Отдельной мобильной вёрстки у них\n' +
  ' * нет, эти запросы просто ужимают тот же интерфейс.\n' +
  ' */\n\n';
for (const bp of breakpoints) {
  const list = byBreakpoint.get(bp);
  out += '\n/* ======== до ' + (bp || '?') + 'px — правил: ' + list.length + ' ======== */\n\n';
  out += list.map(renderRule).join('');
}
fs.writeFileSync(path.join(DS, 'responsive.css'), out);

// ---------- сенсорный ввод ----------

const touchCss =
  '/* Сенсорная ветка amoCRM.\n' +
  ' * На тач-устройствах <html> получает класс touch вместо no-touch, и всё\n' +
  ' * наведение переезжает на :active — иначе состояние hover залипало бы после\n' +
  ' * касания. Ниже обе половины: сначала сенсорная, потом мышиная.\n' +
  ' */\n\n' +
  '/* ---- html.touch: ' + touchRules.length + ' правил ---- */\n\n' +
  touchRules.map(renderRule).join('') +
  '\n/* ---- html.no-touch: ' + noTouchRules.length + ' правил ---- */\n\n' +
  noTouchRules.map(renderRule).join('');
fs.writeFileSync(path.join(DS, 'touch.css'), touchCss);

// ---------- сводка ----------

const md = [
  '# Адаптив и сенсорный ввод в amoCRM',
  '',
  '## Мобильной версии как таковой нет',
  '',
  'Сравнение дампов, снятых с одной страницы в узком и широком окне, даёт',
  'разницу только в служебных классах на `<html>`:',
  '',
  '| Узкое окно / телефон | Широкое окно |',
  '|---|---|',
  '| `android` `mobile` `touch` | `desktop` `no-touch` |',
  '| `devicePixelRatio-2` `scrollbar-width-0` | `devicePixelRatio-1` `scrollbar-width-15` |',
  '| — | `ui-draggable` `hs-wrapper` `hs__pane` `hs__bar` |',
  '',
  'Ни одного своего компонента под мобильный интерфейс не появляется: разметка',
  'та же самая. Пропадают только мышиные механики — перетаскивание колонок',
  'воронки и ручная ширина колонок таблицы.',
  '',
  'Вдобавок `<meta name="viewport">` у них пустой, то есть на телефоне страница',
  'не переходит на ширину устройства, а рисует те же 980px и масштабирует их',
  '(в браузере это видно как `scale: 0.38`). Мобильных пользователей amoCRM уводит',
  'в родное приложение, а не в адаптивную вёрстку.',
  '',
  '## Что при этом всё же меняется',
  '',
  '**Адаптивный слой** — `responsive.css`. Точки перелома и число правил:',
  '',
  '| До ширины | Правил |',
  '|---|---|',
  ...breakpoints.filter((b) => b).map((b) => '| ' + b + 'px | ' + byBreakpoint.get(b).length + ' |'),
  '',
  'На практике при сужении: левое меню всегда остаётся полосой иконок в 65px,',
  'колонка виджетов в карточке схлопывается до такой же полосы, строка поиска',
  'над списком получает класс `list-top-search-responsive`, а таблица и доска',
  'просто уезжают в горизонтальную прокрутку.',
  '',
  '**Сенсорный слой** — `touch.css`: ' + touchRules.length + ' правил под `html.touch`',
  'и ' + noTouchRules.length + ' под `html.no-touch`. Приём простой: всё, что на мыши',
  'висит на `:hover`, на тач-устройстве переезжает на `:active`.',
  '',
  '```css',
  'html.no-touch .list-row:hover { … }',
  'html.touch    .list-row:active { … }',
  '```',
  '',
  '## Снятые узкие экраны',
  '',
  '`narrow-pipeline`, `narrow-lead-detail`, `narrow-leads-list` — ширина 640px,',
  '`tablet-pipeline` — 1000px, `mobile-pipeline` — эмуляция Android с той же',
  'страницы. Лежат в `extracted/pages/` наравне с остальными.',
  '',
].join('\n');
fs.writeFileSync(path.join(DS, 'responsive.md'), md);

console.log('правил просмотрено:', total);
console.log('точек перелома:', breakpoints.filter((b) => b).length, '| адаптивных правил:', [...byBreakpoint.values()].reduce((a, b) => a + b.length, 0));
console.log('touch:', touchRules.length, '| no-touch:', noTouchRules.length);
console.log('-> design-system/responsive.css, touch.css, responsive.md');
