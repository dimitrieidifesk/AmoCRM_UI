// Собирает app/css/fields-kit.css — родные стили полей карточки из
// extracted/blocks/fields.css.
//
// Целиком тот файл в приложение не вставить: в нём 157 правил на html, body,
// button и input,select,textarea — они переопределили бы весь каркас страницы.
// Поэтому берём только правила, которые относятся к самим полям и их
// контролам, а глобальные выбрасываем.
const fs = require('fs');
const path = require('path');

const SRC = path.resolve(__dirname, '..', 'extracted', 'blocks', 'fields.css');
const OUT = path.resolve(__dirname, '..', 'app', 'css', 'fields-kit.css');

// Классы UI-кита, ради которых всё и затевается.
const KEEP = [
  'card-holder__fields', 'card-fields', 'card-cf', 'card-budget',
  'linked-form', 'text-input', 'control--select', 'control-checkbox',
  'control-price', 'control-wrapper', 'control--suggest', 'control-contenteditable',
  'date_field', 'kalendae', 'multisuggest', 'tips', 'currency-symbol',
  'custom-scroll', 'suggest', 'element__',
];

const isKept = (sel) =>
  KEEP.some((c) => sel.includes(c)) || /(^|[\s,(>+~])\.k-[a-z]/.test(sel);

// Селекторы, которые задевают весь документ, а не поля.
const isGlobal = (sel) => /^(html|body|\*|input|select|textarea|button|a|div|ul|li|svg|form)\b/i.test(sel.trim());

// :root оставляем: там одни переменные, и часть из них больше нигде не
// объявлена — на них держатся галочка чекбокса, отметка выбранного пункта
// списка и цвет контролов (--form_elements_color). Кит подключается до тем,
// поэтому общие токены всё равно приходят из theme-*.css.
const isRootVars = (sel) => /^:root/.test(sel.trim());

/** Разбирает CSS на верхнеуровневые куски: правила и @-блоки. */
function split(css) {
  const out = [];
  let depth = 0;
  let start = 0;
  let inString = null;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (inString) {
      if (ch === inString && css[i - 1] !== '\\') inString = null;
      continue;
    }
    if (ch === '"' || ch === "'") { inString = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        out.push(css.slice(start, i + 1).trim());
        start = i + 1;
      }
    } else if (ch === ';' && depth === 0) {
      out.push(css.slice(start, i + 1).trim());
      start = i + 1;
    }
  }
  return out.filter(Boolean);
}

function filterRule(chunk) {
  const brace = chunk.indexOf('{');
  if (brace === -1) return null;                       // @import и прочие однострочники
  const prelude = chunk.slice(0, brace).trim();
  const body = chunk.slice(brace + 1, chunk.lastIndexOf('}'));

  if (prelude.startsWith('@font-face')) return null;   // шрифты отдаются с 403
  if (prelude.startsWith('@keyframes') || prelude.startsWith('@-webkit-keyframes')) return chunk;

  if (prelude.startsWith('@')) {
    // @media, @supports, @layer — фильтруем содержимое и оставляем, если что-то уцелело
    const inner = split(body).map(filterRule).filter(Boolean).join('\n');
    return inner ? prelude + ' {\n' + inner + '\n}' : null;
  }

  const selectors = prelude.split(',').map((s) => s.trim())
    .filter((s) => s && (isRootVars(s) || (isKept(s) && !isGlobal(s))));
  return selectors.length ? selectors.join(',\n') + ' {' + body + '}' : null;
}

const css = fs.readFileSync(SRC, 'utf8');
const kept = split(css).map(filterRule).filter(Boolean);

const header = `/* Стили полей карточки — родной UI-кит amoCRM.
 *
 * Собрано ${'tools/build-fields-kit.js'} из extracted/blocks/fields.css:
 * оставлены только правила про поля и их контролы, правила на html, body,
 * button и input,select,textarea выброшены — иначе они переписывают каркас.
 * Файл подключается ДО тем, чтобы значения токенов брались из theme-*.css.
 */\n`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, header + kept.join('\n') + '\n');

const total = split(css).length;
console.log(
  'правил в исходнике: ' + total +
  ', оставлено: ' + kept.length +
  ', размер: ' + Math.round(fs.statSync(OUT).size / 1024) + ' КБ → ' +
  path.relative(process.cwd(), OUT),
);
