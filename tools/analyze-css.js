// Разбор скачанных стилей amoCRM:
//  1) собирает все объявления CSS-переменных (дизайн-токены) в один файл
//  2) строит индекс: какой чанк отвечает за какие BEM-блоки
//  3) собирает список ассетов (url(...)) для отдельной выкачки
const fs = require('fs');
const path = require('path');
const { splitDeclarations, splitDeclaration } = require('./css-utils');

const ROOT = path.resolve(__dirname, '..', 'extracted');
const CSS_DIRS = [path.join(ROOT, 'css'), path.join(ROOT, 'css', 'chunks')];
const OUT = path.join(ROOT, 'design-system');
fs.mkdirSync(OUT, { recursive: true });

const files = [];
for (const dir of CSS_DIRS) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isFile() && f.endsWith('.css')) files.push(p);
  }
}

const tokenBlocks = [];
const assets = new Set();
const index = [];
const blockOwners = new Map(); // BEM-блок -> Set(файлов)

for (const file of files) {
  const css = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file).split(path.sep).join('/');

  // 1. блоки с определениями переменных
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = ruleRe.exec(css))) {
    const sel = m[1].trim();
    const body = m[2];
    if (!/(^|[,\s])(:root|html|body|\[data-theme)/.test(sel)) continue;
    if (!/--[a-zA-Z]/.test(body)) continue;
    tokenBlocks.push('/* ' + rel + ' */\n' + sel + ' {\n  ' + splitDeclarations(body).join(';\n  ') + ';\n}\n');
  }

  // 2. ассеты
  for (const a of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
    const u = a[1].trim();
    if (u.startsWith('data:')) continue;
    assets.add(u);
  }

  // 3. BEM-блоки этого файла
  const blocks = new Set();
  for (const c of css.matchAll(/\.([a-zA-Z][a-zA-Z0-9-]*)(?:__|--|_[a-z])?/g)) {
    const b = c[1];
    if (b.length < 4) continue;
    blocks.add(b);
    if (!blockOwners.has(b)) blockOwners.set(b, new Set());
    blockOwners.get(b).add(rel);
  }
  index.push({ file: rel, size: css.length, blocks: [...blocks].sort() });
}

fs.writeFileSync(path.join(OUT, 'tokens.css'), tokenBlocks.join('\n'));
fs.writeFileSync(path.join(ROOT, 'raw', 'assets.txt'), [...assets].sort().join('\n') + '\n');

index.sort((a, b) => b.size - a.size);
const md = ['# Индекс CSS-чанков amoCRM', '', 'Всего файлов: ' + index.length, ''];
for (const it of index) {
  md.push('## ' + it.file + '  (' + Math.round(it.size / 1024) + ' KB, блоков: ' + it.blocks.length + ')');
  md.push('`' + it.blocks.slice(0, 120).join('`, `') + '`' + (it.blocks.length > 120 ? ' …' : ''));
  md.push('');
}
fs.writeFileSync(path.join(OUT, 'css-index.md'), md.join('\n'));

console.log('files:', files.length);
console.log('token blocks:', tokenBlocks.length, '-> design-system/tokens.css');
console.log('assets:', assets.size, '-> raw/assets.txt');
console.log('unique BEM blocks:', blockOwners.size);
