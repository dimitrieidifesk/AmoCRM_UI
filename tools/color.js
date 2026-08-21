// Разбор и преобразование цветов. Нужен, чтобы построить тёмную тему:
// у amoCRM её фактически нет, поэтому светлые значения пересчитываем сами.

const NAMED = {
  white: '#ffffff', black: '#000000', red: '#ff0000', blue: '#0000ff', green: '#008000',
  gray: '#808080', grey: '#808080', silver: '#c0c0c0', transparent: 'rgba(0,0,0,0)',
  orange: '#ffa500', yellow: '#ffff00', purple: '#800080', pink: '#ffc0cb', brown: '#a52a2a',
};

/** '#abc' | '#aabbcc' | 'rgb()' | 'rgba()' | 'hsl()' | имя -> {r,g,b,a} или null */
function parseColor(input) {
  if (!input) return null;
  let s = String(input).trim().toLowerCase();
  if (NAMED[s]) s = NAMED[s];

  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    const h = m[1];
    const ex = (i, len) => parseInt(len === 1 ? h[i] + h[i] : h.slice(i * 2, i * 2 + 2), 16);
    if (h.length === 3 || h.length === 4) {
      return { r: ex(0, 1), g: ex(1, 1), b: ex(2, 1), a: h.length === 4 ? ex(3, 1) / 255 : 1 };
    }
    if (h.length === 6 || h.length === 8) {
      return { r: ex(0, 2), g: ex(1, 2), b: ex(2, 2), a: h.length === 8 ? ex(3, 2) / 255 : 1 };
    }
    return null;
  }

  m = /^rgba?\(([^)]+)\)$/.exec(s);
  if (m) {
    const p = m[1].split(/[,\s/]+/).filter(Boolean);
    if (p.length < 3) return null;
    const num = (v) => (v.endsWith('%') ? (parseFloat(v) * 255) / 100 : parseFloat(v));
    return { r: num(p[0]), g: num(p[1]), b: num(p[2]), a: p[3] === undefined ? 1 : parseFloat(p[3]) };
  }

  m = /^hsla?\(([^)]+)\)$/.exec(s);
  if (m) {
    const p = m[1].split(/[,\s/]+/).filter(Boolean);
    if (p.length < 3) return null;
    const rgb = hslToRgb(parseFloat(p[0]), parseFloat(p[1]) / 100, parseFloat(p[2]) / 100);
    return { ...rgb, a: p[3] === undefined ? 1 : parseFloat(p[3]) };
  }
  return null;
}

function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: l * 100 };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s: s * 100, l: l * 100 };
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  if (s === 0) { const v = Math.round(l * 255); return { r: v, g: v, b: v }; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return { r: Math.round(hue(h + 1 / 3) * 255), g: Math.round(hue(h) * 255), b: Math.round(hue(h - 1 / 3) * 255) };
}

const hex2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');

function format({ r, g, b, a }) {
  if (a === undefined || a >= 1) return '#' + hex2(r) + hex2(g) + hex2(b);
  return 'rgba(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ',' + +a.toFixed(3) + ')';
}

/**
 * Светлый цвет -> тёмный аналог.
 * Нейтрали переворачиваем по светлоте (белый фон -> почти чёрный, чёрный текст ->
 * светло-серый), но не до крайностей: чистый чёрный фон выглядит дёшево.
 * Цветные оставляем в своём тоне, только вытягиваем слишком тёмные и гасим
 * слишком светлые, чтобы они читались на тёмном фоне.
 */
function toDark(color) {
  const rgb = parseColor(color);
  if (!rgb) return null;
  const { h, s, l } = rgbToHsl(rgb);

  let nl;
  if (s <= 20) {
    // Нейтрали (включая холодные серые вроде #363b44) переворачиваем по светлоте.
    // Кривая: почти-белые фоны уводим в тёмный, но не в ноль, а серый текст
    // приподнимаем — иначе средний серый инвертируется в такой же средний
    // и текст на тёмном фоне не читается.
    const inv = 100 - l;
    nl = inv < 12 ? inv + 6 : inv > 80 ? inv : inv * 1.18;
  } else if (l < 35) {
    nl = l + 28; // тёмный цветной на тёмном фоне не виден
  } else if (l > 88) {
    nl = l - 34; // светлые заливки гасим
  } else {
    nl = l; // фирменные цвета сохраняем как есть
  }

  const ns = s <= 20 ? s : Math.min(s, 78);
  const out = hslToRgb(h, ns / 100, Math.max(0, Math.min(100, nl)) / 100);
  return format({ ...out, a: rgb.a });
}

// Свойства, которые красят сам текст и иконки, а не подложку под ними.
const FOREGROUND = /^(color|-webkit-text-fill-color|caret-color|text-decoration-color|fill|stroke)$/;

/**
 * Тёмный аналог с оглядкой на свойство.
 * Белый текст почти всегда лежит на цветной плашке (шапка карточки, кнопка,
 * тег) — если его инвертировать, надпись пропадёт. Поэтому светлый текст
 * оставляем светлым, а фоны пересчитываем как обычно.
 */
function toDarkFor(prop, color) {
  const rgb = parseColor(color);
  if (!rgb) return null;
  if (FOREGROUND.test(prop) && rgbToHsl(rgb).l >= 90) return null;
  return toDark(color);
}

/** Относительная яркость по WCAG — для проверки контраста. */
function luminance({ r, g, b }) {
  const f = (v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(a, b) {
  const ca = parseColor(a), cb = parseColor(b);
  if (!ca || !cb) return null;
  const la = luminance(ca), lb = luminance(cb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

module.exports = { parseColor, rgbToHsl, hslToRgb, format, toDark, toDarkFor, contrast, luminance };
