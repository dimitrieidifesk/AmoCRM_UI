// Собирает настоящие темы amoCRM из значений, снятых с живого интерфейса.
//
// Тем в amoCRM две, и переключаются они разными атрибутами на <html>:
//   data-color-scheme="dark"            -> семейство --palette-*   (старый интерфейс)
//   data-crm-ui-kit-theme="alternative" -> семейство --crm-ui-kit-* (новый ui-kit)
// Ставить нужно оба, иначе половина токенов останется от светлой темы.
// В бандлах определения размазаны по чанкам и перекрывают друг друга, поэтому
// надёжнее прочитать итоговые значения getComputedStyle прямо на странице —
// это и лежит в live-tokens.json.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'extracted');
const DS = path.join(ROOT, 'design-system');
const data = JSON.parse(fs.readFileSync(path.join(DS, 'live-tokens.json'), 'utf8'));

const { light, dark } = data;
const names = [...new Set([...Object.keys(light), ...Object.keys(dark)])].sort();

const changed = names.filter((n) => light[n] !== dark[n]);
const same = names.filter((n) => light[n] === dark[n]);

const decl = (map) => (n) => '  ' + n + ': ' + (map[n] === undefined ? 'initial' : map[n]) + ';';

fs.writeFileSync(
  path.join(DS, 'theme-light.css'),
  '/* Светлая тема amoCRM: значения сняты getComputedStyle с работающего\n' +
    ' * интерфейса, поэтому это итог каскада, а не сырые объявления из бандлов.\n' +
    ' * Токенов: ' + names.length + '. */\n\n' +
    ':root {\n' + names.map(decl(light)).join('\n') + '\n}\n'
);

fs.writeFileSync(
  path.join(DS, 'theme-dark.css'),
  '/* Тёмная тема amoCRM — родная, снятая с включённой тёмной темы в аккаунте.\n' +
    ' * Держится на подмене ' + changed.length + ' семантических токенов, остальные\n' +
    ' * ' + same.length + ' совпадают со светлой.\n' +
    ' *\n' +
    ' * В самой amoCRM тем две и переключаются они разными атрибутами:\n' +
    ' *   data-color-scheme="dark"            -> семейство --palette-*\n' +
    ' *   data-crm-ui-kit-theme="alternative" -> семейство --crm-ui-kit-*\n' +
    ' * Здесь блок срабатывает на любой из них, чтобы в своём приложении хватало\n' +
    ' * одного переключателя: <html data-color-scheme="dark">.\n' +
    ' *\n' +
    ' * Ставить поверх theme-light.css — переопределяет только то, что отличается.\n' +
    ' */\n\n' +
    ':root[data-color-scheme="dark"],\n:root[data-crm-ui-kit-theme="alternative"] {\n' +
    changed.map(decl(dark)).join('\n') + '\n}\n'
);

// сводка «что на что меняется» — удобнее читать, чем css
const isColor = (v) => typeof v === 'string' && /^(#|rgba?\(|hsla?\()/.test(v.trim());
const rows = changed
  .filter((n) => isColor(light[n]) || isColor(dark[n]))
  .map((n) => '| `' + n + '` | `' + (light[n] || '—') + '` | `' + (dark[n] || '—') + '` |');

fs.writeFileSync(
  path.join(DS, 'themes.md'),
  '# Темы amoCRM\n\n' +
    'Значения сняты с живого интерфейса в обоих режимах.\n\n' +
    '* всего токенов: **' + names.length + '**\n' +
    '* отличаются в тёмной теме: **' + changed.length + '**\n' +
    '* из них цветовых: **' + rows.length + '**\n\n' +
    'Тема переключается атрибутом `data-color-scheme` на `<html>`; примитивы\n' +
    'вроде `--color-white` не меняются, работает подмена семантических `--palette-*`.\n\n' +
    '| Токен | Светлая | Тёмная |\n|---|---|---|\n' + rows.join('\n') + '\n'
);

console.log('токенов всего:', names.length, '| отличаются в тёмной:', changed.length, '| цветовых из них:', rows.length);
console.log('-> design-system/theme-light.css, theme-dark.css, themes.md');
