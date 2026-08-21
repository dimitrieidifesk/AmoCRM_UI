// Сводит дизайн-токены amoCRM в один аккуратный файл: светлая тема,
// тёмная тема и альтернативная тема ui-kit, только реальные значения.
const fs = require('fs');
const path = require('path');
const { splitDeclarations, splitDeclaration } = require('./css-utils');

const ROOT = path.resolve(__dirname, '..', 'extracted');
const DS = path.join(ROOT, 'design-system');
const css = fs.readFileSync(path.join(DS, 'tokens.css'), 'utf8');

const THEMES = [
  ['light', /^:root$/],
  ['dark', /^:root\[data-color-scheme=dark\]$/],
  ['alt', /^:root\[data-crm-ui-kit-theme=alternative\]$/],
  ['body', /^body$/],
];

const themes = new Map(THEMES.map(([n]) => [n, new Map()]));

for (const m of css.matchAll(/\/\* ([^*]+) \*\/\n([^\n{]+) \{\n([\s\S]*?)\n\}/g)) {
  const selector = m[2].trim();
  const theme = THEMES.find(([, re]) => re.test(selector));
  if (!theme) continue;
  for (const decl of splitDeclarations(m[3])) {
    const kv = splitDeclaration(decl);
    if (!kv || !kv[0].startsWith('--') || !kv[1] || kv[1].includes('{')) continue;
    themes.get(theme[0]).set(kv[0], kv[1]); // последнее объявление побеждает, как в каскаде
  }
}

const emit = (sel, map) =>
  sel + ' {\n' + [...map].map(([k, v]) => '  ' + k + ': ' + v + ';').join('\n') + '\n}\n';

const out =
  '/* Дизайн-токены amoCRM, сведённые из всех бандлов сборки. */\n\n' +
  emit(':root', themes.get('light')) +
  '\n' + emit('body', themes.get('body')) +
  '\n' + emit(':root[data-color-scheme=dark]', themes.get('dark')) +
  '\n' + emit(':root[data-crm-ui-kit-theme=alternative]', themes.get('alt'));
fs.writeFileSync(path.join(DS, 'tokens.merged.css'), out);

// отдельно — только цвета, с превью
const isColor = (v) => /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\()/i.test(v);
const light = [...themes.get('light')].filter(([, v]) => isColor(v));
const dark = new Map([...themes.get('dark')].filter(([, v]) => isColor(v)));

const rows = light
  .map(([k, v]) => {
    const d = dark.get(k);
    return (
      '| `' + k + '` | <code>' + v + '</code> | ' + (d ? '<code>' + d + '</code>' : '—') + ' |'
    );
  })
  .join('\n');

fs.writeFileSync(
  path.join(DS, 'palette.md'),
  '# Палитра amoCRM\n\n' +
    'Всего токенов: светлая тема — ' + themes.get('light').size +
    ', тёмная — ' + themes.get('dark').size +
    ', альтернативная — ' + themes.get('alt').size + '.\n' +
    'Ниже только цветовые значения.\n\n' +
    '| Токен | Светлая | Тёмная |\n|---|---|---|\n' + rows + '\n'
);

console.log('light:', themes.get('light').size, 'dark:', themes.get('dark').size, 'alt:', themes.get('alt').size);
console.log('цветовых токенов:', light.length, '-> design-system/palette.md, tokens.merged.css');
