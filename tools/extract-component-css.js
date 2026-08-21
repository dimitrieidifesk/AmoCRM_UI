// Для каждого найденного компонента собирает его CSS из всего корпуса стилей.
//
// Проходим по всем .css один раз, режем на правила (с учётом @media/@supports),
// и раскладываем правило по всем блокам, которые встречаются в его селекторе.
const fs = require('fs');
const path = require('path');
const { splitDeclarations, splitDeclaration } = require('./css-utils');

const ROOT = path.resolve(__dirname, '..', 'extracted');
const OUT = path.join(ROOT, 'components', 'css');

const { toDarkFor } = require('./color');

const COLOR_PROP = /^(color|background|background-color|background-image|border(-(top|right|bottom|left))?(-color)?|outline(-color)?|box-shadow|text-shadow|fill|stroke|caret-color|column-rule-color|-webkit-text-fill-color|text-decoration-color|accent-color)$/;
const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)/g;

/**
 * Тёмный слой компонента. Селекторы оставляем как есть — этот файл включается
 * целиком, когда каталог переключают в тёмную тему, поэтому признак темы
 * в самих селекторах не нужен (и не сработал бы внутри shadow DOM).
 * Переносим все цветовые объявления, иначе в тёмной теме победит другое правило.
 */
function darkDecls(body) {
  const out = [];
  for (const decl of splitDeclarations(body)) {
    const kv = splitDeclaration(decl);
    if (!kv) continue;
    const prop = kv[0].toLowerCase();
    if (prop.startsWith('--') || !COLOR_PROP.test(prop)) continue;
    COLOR_LITERAL.lastIndex = 0;
    out.push('  ' + prop + ':' + kv[1].replace(COLOR_LITERAL, (c) => toDarkFor(prop, c) || c));
  }
  return out;
}

const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'components', 'index.json'), 'utf8'));
const wanted = new Set(index.map((i) => i.block));

const files = [];
for (const dir of [path.join(ROOT, 'css'), path.join(ROOT, 'css', 'chunks')]) {
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.css')) files.push(path.join(dir, f));
}

/** Разбивает CSS на правила верхнего и вложенного уровня. */
function* rules(css, source) {
  let i = 0;
  const at = []; // стек @-правил
  let start = 0;
  while (i < css.length) {
    const ch = css[i];
    if (ch === '{') {
      const head = css.slice(start, i).trim();
      if (head.startsWith('@') && /^@(media|supports|layer|container|document)/.test(head)) {
        at.push(head);
        i++;
        start = i;
        continue;
      }
      // обычное правило — ищем закрывающую скобку
      let depth = 1;
      let j = i + 1;
      while (j < css.length && depth > 0) {
        if (css[j] === '{') depth++;
        else if (css[j] === '}') depth--;
        j++;
      }
      const body = css.slice(i + 1, j - 1);
      if (head && !head.startsWith('@')) yield { selector: head, body, at: [...at], source };
      i = j;
      start = i;
      continue;
    }
    if (ch === '}') {
      at.pop();
      i++;
      start = i;
      continue;
    }
    i++;
  }
}

const buckets = new Map(); // block -> string[]
const darkBuckets = new Map();
const seen = new Map(); // block -> Set(hash правила) — чтобы не дублировать
const classRe = /\.(-?[a-zA-Z_][a-zA-Z0-9_-]*)/g;
const blockOf = (c) => c.split('--')[0].split(/_(?=[a-z])/)[0].split('__')[0];

let ruleCount = 0;
for (const file of files) {
  const css = fs.readFileSync(file, 'utf8');
  const source = path.relative(ROOT, file).split(path.sep).join('/');
  for (const r of rules(css, source)) {
    ruleCount++;
    const hit = new Set();
    for (const m of r.selector.matchAll(classRe)) {
      const b = blockOf(m[1]);
      if (wanted.has(b)) hit.add(b);
    }
    if (!hit.size) continue;
    const text =
      r.at.map((a, i) => '  '.repeat(i) + a + ' {\n').join('') +
      '  '.repeat(r.at.length) +
      r.selector +
      ' {' +
      r.body.trim() +
      '}\n' +
      r.at.map((a, i) => '  '.repeat(r.at.length - 1 - i) + '}\n').join('');
    const dark = darkDecls(r.body);
    const darkText = dark.length
      ? r.at.map((a, i) => '  '.repeat(i) + a + ' {\n').join('') +
        '  '.repeat(r.at.length) + r.selector + ' {\n' + dark.join(';\n') + ';\n' +
        '  '.repeat(r.at.length) + '}\n' +
        r.at.map((a, i) => '  '.repeat(r.at.length - 1 - i) + '}\n').join('')
      : '';
    const key = r.selector + '|' + r.at.join('|') + '|' + r.body.length;
    for (const b of hit) {
      if (!seen.has(b)) seen.set(b, new Set());
      if (seen.get(b).has(key)) continue;
      seen.get(b).add(key);
      if (!buckets.has(b)) buckets.set(b, []);
      buckets.get(b).push('/* ' + source + ' */\n' + text);
      if (darkText) {
        if (!darkBuckets.has(b)) darkBuckets.set(b, []);
        darkBuckets.get(b).push(darkText);
      }
    }
  }
}

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(path.join(ROOT, 'components', 'dark'), { recursive: true });
let written = 0;
for (const item of index) {
  const parts = buckets.get(item.block);
  if (!parts || !parts.length) continue;
  const safeName = item.block.replace(/[^a-zA-Z0-9._-]/g, '_');
  fs.writeFileSync(path.join(OUT, safeName + '.css'), parts.join('\n'));
  item.css = 'css/' + safeName + '.css';
  item.cssRules = parts.length;
  const dark = darkBuckets.get(item.block);
  if (dark && dark.length) {
    fs.writeFileSync(path.join(ROOT, 'components', 'dark', safeName + '.css'), dark.join(''));
    item.dark = 'dark/' + safeName + '.css';
  }
  written++;
}
fs.writeFileSync(path.join(ROOT, 'components', 'index.json'), JSON.stringify(index, null, 1));
console.log('css files scanned:', files.length, 'rules:', ruleCount);
console.log('components with css:', written, '/', index.length);
