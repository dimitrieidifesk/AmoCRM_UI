// Разбирает снятые дампы DOM и раскладывает интерфейс на компоненты.
//
// Компонент = BEM-блок (класс без "__" и не служебный js-*), взятый в самом
// внешнем месте, где он встречается. Для каждого блока сохраняем несколько
// живых примеров разметки, подрезав глубину и длинные тексты, чтобы код
// оставался читаемым.
const fs = require('fs');
const path = require('path');
const { parse } = require('node-html-parser');

const ROOT = path.resolve(__dirname, '..', 'extracted');
const PAGES = path.join(ROOT, 'pages');
const OUT = path.join(ROOT, 'components');

const MAX_EXAMPLES = 3; // примеров разметки на блок
const MAX_DEPTH = 7; // глубина поддерева в примере
const MAX_TEXT = 90; // длина текстового узла
const MAX_CHARS = 20000; // потолок на один пример

// Служебные и утилитарные классы — блоками не считаем.
const SKIP = /^(js-|is-|has-|ng-|v-|svelte-|css-[0-9a-z]{5,}$)/;
const STATE = /^(active|hidden|show|shown|open|opened|closed|selected|disabled|current|expanded|collapsed|folded|minimized|visible|invisible|empty|loading|touch|no-touch|desktop|mobile|portrait|landscape)$/;
const NOISE_ATTR = /^(data-(id|entity-id|element-id|uid|hash|timestamp|params|options|json|state|analytics.*)|id|aria-owns|aria-controls|aria-labelledby|aria-describedby|for)$/;

const isBlock = (c) => c && !c.includes('__') && !SKIP.test(c) && !STATE.test(c) && c.length > 2 && !/^[a-z]{1,2}[0-9]+$/.test(c);
const blockOf = (c) => c.split('--')[0].split(/_(?=[a-z])/)[0];

/** Чистит атрибут от значений, которые меняются от запроса к запросу. */
function cleanAttrs(node) {
  for (const name of Object.keys(node.attributes || {})) {
    if (NOISE_ATTR.test(name)) {
      const v = node.getAttribute(name);
      if (v && /[0-9]{4,}/.test(v)) node.setAttribute(name, v.replace(/[0-9]{4,}/g, 'ID'));
      if (v && v.length > 120) node.setAttribute(name, v.slice(0, 40) + '…');
    } else {
      const v = node.getAttribute(name);
      if (v && v.length > 300) node.setAttribute(name, v.slice(0, 120) + '…');
    }
  }
}

/** Копия поддерева с ограничением глубины и длины текста. */
function prune(node, depth) {
  const clone = parse(node.outerHTML, { blockTextElements: { script: false, style: false } }).firstChild;
  const walk = (n, d) => {
    if (!n || n.nodeType !== 1) return;
    cleanAttrs(n);
    if (n.rawTagName === 'script' || n.rawTagName === 'style' || n.rawTagName === 'svg') {
      if (n.rawTagName !== 'svg') n.set_content('');
      return;
    }
    if (d >= depth) {
      if (n.childNodes.length) n.set_content('<!-- … -->');
      return;
    }
    for (const child of [...n.childNodes]) {
      if (child.nodeType === 3) {
        const t = child.rawText;
        if (t && t.trim().length > MAX_TEXT) child.rawText = t.trim().slice(0, MAX_TEXT) + '…';
      } else {
        walk(child, d + 1);
      }
    }
  };
  walk(clone, 0);
  let html = clone.outerHTML;
  if (html.length > MAX_CHARS) html = html.slice(0, MAX_CHARS) + '\n<!-- … обрезано -->';
  return html;
}

const blocks = new Map(); // block -> { pages:Set, count:number, examples:[{page, html}] }

const files = fs.readdirSync(PAGES).filter((f) => f.endsWith('.html'));
for (const file of files) {
  const page = file.replace(/\.html$/, '');
  const html = fs.readFileSync(path.join(PAGES, file), 'utf8');
  const doc = parse(html, { comment: false });
  console.log('parsing', file, '(' + Math.round(html.length / 1024) + ' KB)');

  const seenHere = new Set();
  const stack = [{ node: doc, ancestors: new Set() }];
  while (stack.length) {
    const { node, ancestors } = stack.pop();
    for (const child of node.childNodes) {
      if (child.nodeType !== 1) continue;
      const classes = (child.getAttribute('class') || '').split(/\s+/).filter(Boolean);
      const own = new Set(ancestors);
      for (const c of classes) {
        if (!isBlock(c)) continue;
        const b = blockOf(c);
        if (ancestors.has(b)) continue; // уже внутри такого же блока — не самый внешний
        own.add(b);
        let rec = blocks.get(b);
        if (!rec) blocks.set(b, (rec = { pages: new Set(), count: 0, examples: [] }));
        rec.count++;
        rec.pages.add(page);
        const key = b + '@' + page;
        if (rec.examples.length < MAX_EXAMPLES && !seenHere.has(key)) {
          seenHere.add(key);
          rec.examples.push({ page, html: prune(child, MAX_DEPTH) });
        }
      }
      stack.push({ node: child, ancestors: own });
    }
  }
}

fs.mkdirSync(path.join(OUT, 'html'), { recursive: true });
const index = [];
for (const [name, rec] of [...blocks].sort((a, b) => b[1].count - a[1].count)) {
  const safeName = name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const body = rec.examples
    .map((e, i) => '<!-- ' + name + ' — пример ' + (i + 1) + ', страница: ' + e.page + ' -->\n' + e.html)
    .join('\n\n');
  fs.writeFileSync(path.join(OUT, 'html', safeName + '.html'), body + '\n');
  index.push({ block: name, file: 'html/' + safeName + '.html', count: rec.count, pages: [...rec.pages].sort() });
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1));
console.log('blocks:', index.length, '-> components/html/*.html');
