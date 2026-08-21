// Сбор CSS под кусок разметки — в том составе и порядке, в каком стили
// грузила живая страница. Если брать весь корпус, выигрывает не то правило,
// что в реальном интерфейсе, и вёрстка красится не в те цвета.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'extracted');
const PAGES = path.join(ROOT, 'pages');

const cssFiles = [];
for (const dir of [path.join(ROOT, 'css'), path.join(ROOT, 'css', 'chunks')]) {
  for (const f of fs.readdirSync(dir).sort()) if (f.endsWith('.css')) cssFiles.push(path.join(dir, f));
}

// Часть бандлов сохранена без хеша в имени (67501.css) — ищем и по нему.
const localCss = new Map();
for (const f of cssFiles) {
  const base = path.basename(f);
  localCss.set(base, f);
  const id = base.split('.')[0];
  if (!localCss.has(id)) localCss.set(id, f);
}

/** Разбор CSS на правила с учётом вложенных @-правил. */
function* iterateRules(css) {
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

const cache = new Map();

/** Индекс правил страницы: сами правила, карта «класс → правила» и безклассовая база. */
function buildPageIndex(page) {
  if (cache.has(page)) return cache.get(page);
  const html = fs.readFileSync(path.join(PAGES, page + '.html'), 'utf8');
  const hrefs = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
  const files = [];
  for (const href of hrefs) {
    const base = href.split('/').pop().split('?')[0];
    const hit = localCss.get(base) || localCss.get(base.split('.')[0]);
    if (hit) files.push(hit);
  }
  if (!files.length) files.push(...cssFiles);

  const rules = [];
  const byClass = new Map();
  const base = [];
  for (const file of files) {
    const source = path.relative(ROOT, file).split(path.sep).join('/');
    for (const r of iterateRules(fs.readFileSync(file, 'utf8'))) {
      const idx = rules.length;
      rules.push({ ...r, source });
      const classes = [...r.selector.matchAll(/\.(-?[a-zA-Z_][a-zA-Z0-9_-]*)/g)].map((m) => m[1]);
      if (!classes.length) {
        if (/^[a-z*:,\s>+~[\]="'-]+$/i.test(r.selector) && r.selector.length < 120) base.push(idx);
        continue;
      }
      for (const c of new Set(classes)) {
        if (!byClass.has(c)) byClass.set(c, new Set());
        byClass.get(c).add(idx);
      }
    }
  }
  const idx = { rules, byClass, base, files: files.length };
  cache.set(page, idx);
  return idx;
}

const renderRule = (r) =>
  r.at.map((a, i) => '  '.repeat(i) + a + ' {\n').join('') +
  '  '.repeat(r.at.length) + r.selector + ' {' + r.body.trim() + '}\n' +
  r.at.map((a, i) => '  '.repeat(r.at.length - 1 - i) + '}\n').join('');

/** Правила, которые могут задеть переданный набор классов, в порядке страницы. */
function collect(pageIndex, classes) {
  const idxs = new Set(pageIndex.base);
  for (const c of classes) for (const i of pageIndex.byClass.get(c) || []) idxs.add(i);
  return [...idxs].sort((a, b) => a - b).map((i) => pageIndex.rules[i]);
}

/** Классы, встречающиеся в поддереве (включая корень). */
function classesOf(nodes) {
  const set = new Set();
  for (const el of nodes) {
    for (const node of [el, ...el.querySelectorAll('*')]) {
      for (const c of (node.getAttribute('class') || '').split(/\s+/)) if (c) set.add(c);
    }
  }
  return set;
}

/** Классы корня страницы — многие правила начинаются с html.no-touch / .desktop. */
function rootAttrs(page) {
  const html = fs.readFileSync(path.join(PAGES, page + '.html'), 'utf8').slice(0, 20000);
  const h = /<html[^>]*\sclass="([^"]*)"/.exec(html);
  const b = /<body[^>]*\sclass="([^"]*)"/.exec(html);
  return { htmlClass: h ? h[1] : '', bodyClass: b ? b[1] : '' };
}

module.exports = { ROOT, PAGES, cssFiles, iterateRules, buildPageIndex, renderRule, collect, classesOf, rootAttrs };
