// Вытаскивает SVG-спрайты из снятых дампов: amoCRM держит иконки как <symbol>
// внутри страницы, поэтому в CSS их нет — только ссылки вида <use href="#...">.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'extracted');
const PAGES = path.join(ROOT, 'pages');
const OUT = path.join(ROOT, 'icons');
fs.mkdirSync(OUT, { recursive: true });

const symbols = new Map(); // id -> разметка <symbol>

for (const file of fs.readdirSync(PAGES).filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(PAGES, file), 'utf8');
  for (const m of html.matchAll(/<symbol\b[^>]*\bid="([^"]+)"[\s\S]*?<\/symbol>/g)) {
    if (!symbols.has(m[1])) symbols.set(m[1], m[0]);
  }
}

const ids = [...symbols.keys()].sort();
const sprite =
  '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n' +
  ids.map((id) => symbols.get(id)).join('\n') +
  '\n</svg>\n';
fs.writeFileSync(path.join(OUT, 'sprite.svg'), sprite);
fs.writeFileSync(path.join(OUT, 'icons.json'), JSON.stringify(ids, null, 1));

// каждую иконку отдельным файлом — так удобнее забирать поштучно
const single = path.join(OUT, 'single');
fs.mkdirSync(single, { recursive: true });
for (const id of ids) {
  const body = symbols
    .get(id)
    .replace(/^<symbol\b/, '<svg xmlns="http://www.w3.org/2000/svg"')
    .replace(/<\/symbol>$/, '</svg>');
  fs.writeFileSync(path.join(single, id.replace(/[^a-zA-Z0-9._-]/g, '_') + '.svg'), body);
}

console.log('icons:', ids.length, '-> icons/sprite.svg + icons/single/*.svg');
