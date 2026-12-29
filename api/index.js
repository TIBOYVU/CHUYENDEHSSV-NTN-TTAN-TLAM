// Vercel Serverless Function: /api -> trò chơi Ngày hội HSSV 9/1
// Bản quyền © Trường TH – THCS – THPT Ngô Thời Nhiệm. GV hướng dẫn: Võ Thành Tân. Thiết kế – vận hành: Vũ Nguyễn Tùng Lâm (11A4).
const { makeEngine } = require('../core/engine');
const { makeUpstash } = require('../core/store-upstash');
let engine = null;
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (!engine) engine = makeEngine(makeUpstash());
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
    const hd = {}; for (const k in req.headers) hd[k.toLowerCase()] = req.headers[k];
    const [code, data, type, extra] = await engine.handle(req.method, req.query || {}, body, hd);
    if (extra) for (const k in extra) res.setHeader(k, extra[k]);
    if (Buffer.isBuffer(data)) { res.statusCode = code; res.setHeader('Content-Type', type); return res.end(data); }
    res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(data));
  } catch (e) {
    res.statusCode = 400; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ error: e.message || String(e) }));
  }
};
