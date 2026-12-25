// Optional local server: node serve.js   (the game also runs by opening index.html directly)
const http = require('http'), fs = require('fs'), path = require('path');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg' };
http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html');
  const file = path.join(__dirname, rel);
  if (!file.startsWith(__dirname + path.sep) || !TYPES[path.extname(file)]) { res.writeHead(404); res.end(); return; }
  fs.readFile(file, (err, data) => {
    res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] + '; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(err ? '' : data);
  });
}).listen(4173, '127.0.0.1', () => console.log('http://localhost:4173'));
