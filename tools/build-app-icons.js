// Собирает спрайт для страницы сделки из extracted/icons/single.
// В приложение уезжают только те иконки, которые в нём реально используются,
// а не весь набор из 879 файлов.
const fs = require('fs');
const path = require('path');

const SRC = path.resolve(__dirname, '..', 'extracted', 'icons', 'single');
const OUT = path.resolve(__dirname, '..', 'app', 'icons.svg');

const ICONS = [
  // навигация и шапка
  'dashboard--open-pipeline', 'common--mail', 'common--calendar', 'common--list',
  'common--chats', 'common--settings', 'common--profile', 'common--filter-search',
  'common--timeline', 'common--arrow-left', 'common--in-new-window', 'common--print',
  'common--export-excel', 'common--trash', 'controls--button-more', 'common--star',
  'common--star-border', 'common--copy', 'tasks--notification-bell',
  // поля карточки
  'common--edit-pencil', 'common--tag', 'common--cross-close', 'cards--plus',
  'common--check', 'common--company', 'common--contacts', 'common--user',
  'common--attachment', 'common--amoforms--field-phone', 'common--amoforms--field-email',
  'common--geotag', 'common--collapser--closed', 'common--arrow-down',
  'common--external-link', 'common--download-files', 'common--close',
  'controls--select-checked', 'common--plus-in-circle',
  // лента и задачи
  'notes--feed-attach', 'notes--feed-phone', 'common--chat-bubble', 'card-calendar',
  'analytics--play', 'analytics--pause', 'tasks--clock', 'tasks--clock-add',
  'leads--win', 'leads--loss', 'common--whatsapp', 'common--telegram-sm',
];

// Цвет иконки должен наследоваться от текста: литералы меняем на currentColor,
// «fill:none» не трогаем — на нём держатся контурные иконки.
const recolor = (s) =>
  s
    .replace(/(fill|stroke)="#[0-9a-fA-F]{3,8}"/g, '$1="currentColor"')
    .replace(/(fill|stroke):\s*#[0-9a-fA-F]{3,8}/g, '$1:currentColor');

const symbols = [];
const missing = [];

for (const name of ICONS) {
  const file = path.join(SRC, name + '.svg');
  if (!fs.existsSync(file)) { missing.push(name); continue; }
  const raw = fs.readFileSync(file, 'utf8');
  const open = raw.match(/<svg\b([^>]*)>/);
  if (!open) { missing.push(name); continue; }
  const attrs = open[1];
  const viewBox = (attrs.match(/viewBox="([^"]+)"/) || [, '0 0 24 24'])[1];
  const rootFill = (attrs.match(/\bfill="([^"]+)"/) || [])[1];
  const inner = recolor(raw.slice(open.index + open[0].length).replace(/<\/svg>\s*$/, '').trim());
  symbols.push(
    `<symbol id="i-${name}" viewBox="${viewBox}"${rootFill ? ` fill="${rootFill}"` : ''}>${inner}</symbol>`
  );
}

fs.writeFileSync(
  OUT,
  `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n${symbols.join('\n')}\n</svg>\n`
);

console.log(`иконок в спрайте: ${symbols.length} → ${path.relative(process.cwd(), OUT)}`);
if (missing.length) console.log('не нашлись: ' + missing.join(', '));
