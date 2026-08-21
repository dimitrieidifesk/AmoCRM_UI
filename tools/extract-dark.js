// Собирает тёмную тему amoCRM в один файл.
//
// Тема у них построена на подмене токенов: компоненты читают var(--...),
// а под :root[data-color-scheme=dark] эти переменные переопределяются.
// Плюс есть точечные правила, где тёмный режим меняет не только цвет.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'extracted');
const DS = path.join(ROOT, 'design-system');
fs.mkdirSync(DS, { recursive: true });

const DARK = /\[data-color-scheme=["']?dark["']?\]|\.theme-dark\b/;

const files = [];
for (const dir of [path.join(ROOT, 'css'), path.join(ROOT, 'css', 'chunks')]) {
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.css')) files.push(path.join(dir, f));
}

/** Разбор CSS на правила с учётом вложенных @-правил. */
function* rules(css) {
  let i = 0;
  const at = [];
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
      let depth = 1;
      let j = i + 1;
      while (j < css.length && depth > 0) {
        if (css[j] === '{') depth++;
        else if (css[j] === '}') depth--;
        j++;
      }
      if (head && !head.startsWith('@')) yield { selector: head, body: css.slice(i + 1, j - 1), at: [...at] };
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

const tokens = new Map(); // имя -> значение (последнее объявление побеждает)
const overrides = []; // точечные правила тёмной темы
const seen = new Set();

for (const file of files) {
  const source = path.relative(ROOT, file).split(path.sep).join('/');
  const css = fs.readFileSync(file, 'utf8');
  for (const r of rules(css)) {
    if (!DARK.test(r.selector)) continue;
    const key = r.selector + '|' + r.at.join('|') + '|' + r.body.length;
    if (seen.has(key)) continue;
    seen.add(key);

    const decls = r.body.split(';').map((d) => d.trim()).filter(Boolean);
    const onlyVars = decls.length > 0 && decls.every((d) => d.startsWith('--'));
    const isRootish = /^:root\[data-color-scheme=["']?dark["']?\]$/.test(r.selector.trim());

    if (onlyVars && isRootish && !r.at.length) {
      for (const d of decls) {
        const i = d.indexOf(':');
        tokens.set(d.slice(0, i).trim(), d.slice(i + 1).trim());
      }
    } else {
      overrides.push({ source, ...r, decls });
    }
  }
}

const wrap = (r) =>
  r.at.map((a, i) => '  '.repeat(i) + a + ' {\n').join('') +
  '  '.repeat(r.at.length) + r.selector + ' {' + r.body.trim() + '}\n' +
  r.at.map((a, i) => '  '.repeat(r.at.length - 1 - i) + '}\n').join('');

const out =
  '/* Тёмная тема amoCRM, собранная из всех бандлов сборки.\n' +
  '   Подключается как есть: тема включается атрибутом data-color-scheme="dark"\n' +
  '   на <html>. Первый блок — подмена токенов, дальше точечные правила. */\n\n' +
  ':root[data-color-scheme="dark"] {\n' +
  [...tokens].map(([k, v]) => '  ' + k + ': ' + v + ';').join('\n') +
  '\n}\n\n/* --- точечные правила тёмной темы (' + overrides.length + ') --- */\n\n' +
  overrides.map((r) => '/* ' + r.source + ' */\n' + wrap(r)).join('\n');

fs.writeFileSync(path.join(DS, 'dark-theme.css'), out);

console.log('токенов тёмной темы:', tokens.size);
console.log('точечных правил:', overrides.length);
console.log('-> design-system/dark-theme.css (' + Math.round(out.length / 1024) + ' KB)');
