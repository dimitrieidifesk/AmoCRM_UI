// Отдаёт корень репозитория, чтобы страница сделки видела и свои файлы,
// и дизайн-токены из extracted/design-system.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 8779;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};

http
  .createServer((req, res) => {
    let rel = decodeURIComponent(req.url.split('?')[0]);
    // Страница лежит в /app/ и ссылается на соседние файлы относительно себя,
    // поэтому корень именно редиректим, а не отдаём index.html с другого пути.
    if (rel === '/') return res.writeHead(302, { Location: '/app/' }).end();
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.resolve(ROOT, '.' + rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      return res
        .writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        .end('нет такого файла');
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, '127.0.0.1', () => console.log('сделка: http://127.0.0.1:' + PORT + '/'));
