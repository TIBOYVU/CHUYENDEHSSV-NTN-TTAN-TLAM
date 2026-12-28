// Chạy trò chơi trên laptop (mạng LAN/Wi-Fi), không cần Internet:  node server.js
// Điện thoại và laptop phải cùng một mạng Wi-Fi. Mật khẩu BTC mặc định: 091950 (đổi bằng: set HSSV_KEY=matkhau)
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { makeEngine } = require('./core/engine');
const { makeMemory } = require('./core/store-memory');
const engine = makeEngine(makeMemory());
const PORT = +process.env.PORT || 8080, ROOT = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api')) {
    let body = ''; req.on('data', d => { body += d; if (body.length > 2e6) req.destroy(); });
    req.on('end', async () => {
      try {
        const q = Object.fromEntries(u.searchParams); const hd = {}; for (const k in req.headers) hd[k.toLowerCase()] = req.headers[k];
        const [code, data, type] = await engine.handle(req.method, q, body ? JSON.parse(body) : null, hd);
        if (Buffer.isBuffer(data)) { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); return res.end(data); }
        res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data));
      } catch (e) { res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: e.message })); }
    });
    return;
  }
  let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
  const f = path.join(ROOT, path.normalize(p).replace(/^(\.\.[\/\\])+/, ''));
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, d) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Không tìm thấy'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream' }); res.end(d);
  });
}).listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
  console.log('\n  TRÒ CHƠI NGÀY HỘI HSSV 9/1 – Trường TH – THCS – THPT Ngô Thời Nhiệm');
  console.log('  Màn chiếu + điều khiển:  http://localhost:' + PORT + '/bang.html');
  ips.forEach(ip => console.log('  Điện thoại (cùng Wi-Fi): http://' + ip + ':' + PORT + '/'));
  console.log('  Mật khẩu ban tổ chức: ' + (process.env.HSSV_KEY ? '(đã đặt bằng HSSV_KEY)' : '091950') + '\n');
});
