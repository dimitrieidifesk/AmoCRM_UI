// Мелкие помощники для разбора CSS.

/**
 * Делит тело правила на объявления.
 * Наивный split(';') ломается на data-URI: в `url(data:image/svg+xml;base64,…)`
 * точка с запятой стоит внутри значения, и правило разрывается пополам —
 * дальше браузер видит незакрытый url( и выбрасывает остаток файла.
 */
function splitDeclarations(body) {
  const out = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quote) {
      if (ch === quote && body[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ';' && depth === 0) {
      const d = body.slice(start, i).trim();
      if (d) out.push(d);
      start = i + 1;
    }
  }
  const last = body.slice(start).trim();
  if (last) out.push(last);
  return out;
}

/** 'color: red' -> ['color', 'red'] (или null, если это не объявление) */
function splitDeclaration(decl) {
  const i = decl.indexOf(':');
  if (i < 0) return null;
  return [decl.slice(0, i).trim(), decl.slice(i + 1).trim()];
}

module.exports = { splitDeclarations, splitDeclaration };
