// Локальный приёмник дампов из браузера.
// Страница amoCRM шлёт сюда данные, сервер кладёт файлы на диск,
// чтобы не гонять мегабайты разметки через контекст модели.
//
// Два канала:
//   1) POST /save?name=... — прямой (работает, если страница на http)
//   2) GET  /sink — страница-приёмник: открывается из amoCRM через window.open,
//      принимает postMessage и сама отправляет данные на /save
//      (обход блокировки mixed-content: https-страница не может слать fetch на http)
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'extracted');
const PORT = 8777;
const BACKSLASH = String.fromCharCode(92);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Private-Network': 'true',
};

const safe = (name) =>
  path.resolve(ROOT, name.split(BACKSLASH).join('/').replace(/[.][.]+/g, '.').replace(/^[/]+/, ''));

const SINK = `<!doctype html><meta charset="utf-8"><title>sink</title>
<body style="font:14px/1.5 monospace;padding:20px">
<h3>capture sink</h3><pre id="log">ready</pre>
<script>
const log = (m) => { document.getElementById('log').textContent += '\\n' + m; };
window.addEventListener('message', async (e) => {
  const d = e.data;
  if (!d || !d.__capture) return;
  try {
    const r = await fetch('/save?name=' + encodeURIComponent(d.name), { method: 'POST', body: d.body });
    log('saved ' + d.name + ' -> ' + (await r.text()));
    if (e.source) e.source.postMessage({ __captureAck: d.name, ok: true }, '*');
  } catch (err) {
    log('ERROR ' + d.name + ': ' + err.message);
    if (e.source) e.source.postMessage({ __captureAck: d.name, ok: false, error: err.message }, '*');
  }
});
if (window.opener) window.opener.postMessage({ __sinkReady: true }, '*');
log('listening');
</script>`;

http
  .createServer({ maxHeaderSize: 16 * 1024 * 1024 }, (req, res) => {
    if (req.method === 'OPTIONS') return res.writeHead(204, CORS).end();

    if (req.method === 'GET') {
      if (req.url.startsWith('/sink')) {
        return res.writeHead(200, Object.assign({}, CORS, { 'Content-Type': 'text/html; charset=utf-8' })).end(SINK);
      }
      // Канал "навигацией": страница amoCRM уходит сюда со своими данными в URL,
      // мы их сохраняем и отправляем вкладку обратно. Обходит запрет mixed-content,
      // потому что переход верхнего уровня им не считается.
      if (req.url.startsWith('/nav')) {
        const q = new URL(req.url, 'http://localhost').searchParams;
        const name = q.get('name');
        const back = q.get('back') || '';
        const data = q.get('data') || '';
        if (name) {
          const file = safe(name);
          if (file.startsWith(ROOT)) {
            fs.mkdirSync(path.dirname(file), { recursive: true });
            const buf = q.get('b64') === '1' ? Buffer.from(data, 'base64') : Buffer.from(data, 'utf8');
            fs.writeFileSync(file, buf);
            console.log('saved(nav) ' + path.relative(ROOT, file) + ' (' + buf.length + ' bytes)');
          }
        }
        const html =
          '<!doctype html><meta charset="utf-8"><title>saved</title>' +
          (back ? '<meta http-equiv="refresh" content="0;url=' + back.replace(/"/g, '&quot;') + '">' : '') +
          '<body>saved ' + (name || '') + '</body>';
        return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      }
      return res.writeHead(404, CORS).end('no');
    }

    if (req.method !== 'POST') return res.writeHead(405, CORS).end('POST only');

    const name = new URL(req.url, 'http://localhost').searchParams.get('name');
    if (!name) return res.writeHead(400, CORS).end('name required');

    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const file = safe(name);
      if (!file.startsWith(ROOT)) return res.writeHead(400, CORS).end('bad path');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const body = Buffer.concat(chunks);
      fs.writeFileSync(file, body);
      console.log('saved ' + path.relative(ROOT, file) + ' (' + body.length + ' bytes)');
      res.writeHead(200, Object.assign({}, CORS, { 'Content-Type': 'text/plain' })).end('ok ' + body.length);
    });
  })
  .listen(PORT, '127.0.0.1', () => console.log('capture server on http://127.0.0.1:' + PORT));
