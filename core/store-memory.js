// Bộ nhớ trong máy (dùng khi chạy server.js trên laptop, không cần Internet)
function makeMemory() {
  const kv = new Map(), exp = new Map();
  const alive = k => { const e = exp.get(k); if (e && Date.now() > e) { kv.delete(k); exp.delete(k); } return kv.has(k); };
  const H = k => { if (!alive(k) || !(kv.get(k) instanceof Map)) kv.set(k, new Map()); return kv.get(k); };
  function one(c) {
    const [op, k, ...a] = c; const O = op.toUpperCase();
    switch (O) {
      case 'GET': return alive(k) && typeof kv.get(k) === 'string' ? kv.get(k) : null;
      case 'SET': {
        const up = a.slice(1).map(x => String(x).toUpperCase());
        if (up.includes('NX') && alive(k)) return null;
        kv.set(k, String(a[0])); exp.delete(k);
        const ip = up.indexOf('PX'), ie = up.indexOf('EX');
        if (ip >= 0) exp.set(k, Date.now() + +a[ip + 2]); if (ie >= 0) exp.set(k, Date.now() + 1000 * +a[ie + 2]);
        return 'OK';
      }
      case 'DEL': { const h = alive(k); kv.delete(k); exp.delete(k); return h ? 1 : 0; }
      case 'EXPIRE': if (!alive(k)) return 0; exp.set(k, Date.now() + 1000 * +a[0]); return 1;
      case 'HSET': { const m = H(k); for (let i = 0; i < a.length; i += 2) m.set(String(a[i]), String(a[i + 1])); return 1; }
      case 'HSETNX': { const m = H(k); if (m.has(String(a[0]))) return 0; m.set(String(a[0]), String(a[1])); return 1; }
      case 'HGET': { if (!alive(k)) return null; const m = kv.get(k); return m instanceof Map && m.has(String(a[0])) ? m.get(String(a[0])) : null; }
      case 'HDEL': { if (!alive(k)) return 0; return kv.get(k).delete(String(a[0])) ? 1 : 0; }
      case 'HLEN': { if (!alive(k)) return 0; const v = kv.get(k); return v instanceof Map ? v.size : 0; }
      case 'LPUSH': { if (!alive(k) || !Array.isArray(kv.get(k))) kv.set(k, []); const l = kv.get(k); for (const x of a) l.unshift(String(x)); return l.length; }
      case 'LTRIM': { if (!alive(k)) return 'OK'; const l = kv.get(k); const st = +a[0], en = +a[1]; kv.set(k, l.slice(st, en < 0 ? l.length + en + 1 : en + 1)); return 'OK'; }
      case 'LRANGE': { if (!alive(k)) return []; const l = kv.get(k); const st = +a[0], en = +a[1]; return l.slice(st, en < 0 ? l.length + en + 1 : en + 1); }
      case 'HGETALL': { if (!alive(k)) return []; const out = []; for (const [x, y] of kv.get(k)) out.push(x, y); return out; }
    }
    throw new Error('Lệnh chưa hỗ trợ: ' + op);
  }
  return { async run(cmds) { return cmds.map(one); } };
}
module.exports = { makeMemory };
