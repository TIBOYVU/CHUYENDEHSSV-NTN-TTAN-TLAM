// Kết nối Upstash Redis qua REST (dùng biến môi trường của Vercel)
function makeUpstash() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').replace(/\/$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
  if (!url || !token) throw new Error('Chưa cấu hình Upstash: trên Vercel vào Storage, kết nối Upstash Redis (tạo sẵn biến KV_REST_API_URL, KV_REST_API_TOKEN).');
  return {
    async run(cmds) {
      const r = await fetch(url + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds) });
      if (!r.ok) throw new Error('Lỗi Upstash ' + r.status);
      const j = await r.json();
      return j.map(x => { if (x.error) throw new Error('Redis: ' + x.error); return x.result; });
    },
  };
}
module.exports = { makeUpstash };
