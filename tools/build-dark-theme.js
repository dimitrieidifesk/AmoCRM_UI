// Строит полноценную тёмную тему поверх дизайн-системы amoCRM.
//
// Своей тёмной темы у amoCRM для основного интерфейса нет (см. dark-theme.css —
// там всего пара десятков токенов для ИИ-чата и промо-экранов). Поэтому тему
// собираем сами и ровно по их же структуре:
//   1) каждый цветовой токен пересчитываем в тёмный аналог;
//   2) для правил, где цвет зашит литералом, дописываем тёмные переопределения.
// Включается атрибутом data-color-scheme="dark" на <html>.
const fs = require('fs');
const path = require('path');
const { splitDeclarations, splitDeclaration } = require('./css-utils');
const { parseColor, rgbToHsl, toDark, toDarkFor } = require('./color');

const ROOT = path.resolve(__dirname, '..', 'extracted');
const DS = path.join(ROOT, 'design-system');

const COLOR_PROP = /^(color|background|background-color|background-image|border(-(top|right|bottom|left))?(-color)?|border|outline(-color)?|box-shadow|text-shadow|fill|stroke|caret-color|column-rule-color|-webkit-text-fill-color|text-decoration-color|accent-color)$/;
const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g;
const DARK_SEL = /\[data-color-scheme=["']?dark["']?\]|\.theme-dark\b/;

// ---------- 1. токены ----------

const merged = fs.readFileSync(path.join(DS, 'tokens.merged.css'), 'utf8');
const rootBlock = /(^|\n):root \{\n([\s\S]*?)\n\}/.exec(merged);
const light = new Map();
for (const decl of splitDeclarations(rootBlock[2])) {
  const kv = splitDeclaration(decl);
  if (kv && kv[0].startsWith('--')) light.set(kv[0], kv[1]);
}

/** Разворачивает var(--a, fallback) до литерала. */
function resolve(value, depth = 0) {
  if (depth > 12 || !value) return value;
  const m = /^var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([\s\S]+))?\)$/.exec(value.trim());
  if (!m) return value;
  const next = light.has(m[1]) ? light.get(m[1]) : m[2];
  return resolve(next, depth + 1);
}

// Токены с «текстовыми» именами, у которых значение почти белое, не трогаем:
// это надписи на цветных плашках, инверсия их бы стёрла.
const TEXTISH = /(text|font|label|title|caption|link|icon|placeholder)/i;

const darkTokens = new Map();
let skipped = 0;
for (const [name, raw] of light) {
  const literal = resolve(raw);
  if (!literal || !parseColor(literal.trim())) { skipped++; continue; }
  if (TEXTISH.test(name) && rgbToHsl(parseColor(literal.trim())).l >= 90) continue;
  const d = toDark(literal.trim());
  if (d) darkTokens.set(name, d);
}

// ---------- 2. правила с зашитыми цветами ----------

function* rules(css) {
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

const files = [];
for (const dir of [path.join(ROOT, 'css'), path.join(ROOT, 'css', 'chunks')]) {
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.css')) files.push(path.join(dir, f));
}

const overrides = [];
const seen = new Set();
let scanned = 0;

for (const file of files) {
  const css = fs.readFileSync(file, 'utf8');
  for (const r of rules(css)) {
    scanned++;
    if (DARK_SEL.test(r.selector)) continue;
    const out = [];
    for (const decl of splitDeclarations(r.body)) {
      const kv = splitDeclaration(decl);
      if (!kv) continue;
      const prop = kv[0].toLowerCase();
      if (prop.startsWith('--') || !COLOR_PROP.test(prop)) continue;
      COLOR_LITERAL.lastIndex = 0;
      // переносим и объявления с var(--…): иначе в тёмной теме победит
      // не то правило, что в светлой, и цвета поедут
      out.push('  ' + prop + ':' + kv[1].replace(COLOR_LITERAL, (c) => toDarkFor(prop, c) || c));
    }
    if (!out.length) continue;
    const key = r.selector + '|' + r.at.join('|') + '|' + out.join(';');
    if (seen.has(key)) continue;
    seen.add(key);
    overrides.push({ ...r, decls: out });
  }
}

const wrap = (r) =>
  r.at.map((a, i) => '  '.repeat(i) + a + ' {\n').join('') +
  '  '.repeat(r.at.length) + darkify(r.selector) + ' {\n' + r.decls.join(';\n') + ';\n' +
  '  '.repeat(r.at.length) + '}\n' +
  r.at.map((a, i) => '  '.repeat(r.at.length - 1 - i) + '}\n').join('');

const authentic = fs.existsSync(path.join(DS, 'dark-theme.css'))
  ? fs.readFileSync(path.join(DS, 'dark-theme.css'), 'utf8')
  : '';

const head =
  '/* Тёмная тема для дизайн-системы amoCRM.\n' +
  ' *\n' +
  ' * Собрана автоматически: цветовые токены пересчитаны в тёмные аналоги,\n' +
  ' * плюс переопределены правила, где цвет зашит литералом мимо токенов.\n' +
  ' * Включение: <html data-color-scheme="dark">.\n' +
  ' *\n' +
  ' * Имена токенов остались от светлой темы (--color-white в тёмной теме\n' +
  ' * действительно тёмный) — так ссылки между токенами продолжают работать.\n' +
  ' */\n\n';

const tokenBlock =
  ':root[data-color-scheme="dark"] {\n' +
  [...darkTokens].map(([k, v]) => '  ' + k + ': ' + v + ';').join('\n') +
  '\n}\n\n';

fs.writeFileSync(path.join(DS, 'theme-dark.tokens.css'), head + tokenBlock);

fs.writeFileSync(
  path.join(DS, 'theme-dark.css'),
  head + tokenBlock +
    '/* --- родная тёмная тема amoCRM (ИИ-чат, промо, настройки) --- */\n\n' +
    authentic.replace(/^\/\*[\s\S]*?\*\/\n\n/, '') +
    '\n\n/* --- переопределения для правил с зашитыми цветами (' + overrides.length + ') --- */\n\n' +
    overrides.map(wrap).join('')
);

console.log('токенов пересчитано:', darkTokens.size, '(не цвета, пропущено:', skipped + ')');
console.log('правил просмотрено:', scanned, '| тёмных переопределений:', overrides.length);
console.log('-> design-system/theme-dark.css');
