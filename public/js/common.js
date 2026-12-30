// Dùng chung cho màn chiếu và điện thoại
window.API = {
  off: 0, key: '',
  async get(q) {
    const t0 = Date.now();
    const r = await fetch('/api?' + new URLSearchParams(q), { headers: this.key ? { 'x-key': this.key } : {}, cache: 'no-store' });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Lỗi máy chủ');
    if (j.now) { const t1 = Date.now(); const o = j.now - (t0 + t1) / 2; this.off = this.off ? this.off * 0.7 + o * 0.3 : o; }
    return j;
  },
  async post(b) {
    const r = await fetch('/api', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, this.key ? { 'x-key': this.key } : {}), body: JSON.stringify(b) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || 'Lỗi máy chủ');
    return j;
  },
  now() { return Date.now() + this.off; },
};
window.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
window.LET = ['A', 'B', 'C', 'D'];

// Âm thanh tổng hợp (Web Audio), không cần file
window.SFX = (() => {
  let ac = null, master = null, muted = false;
  const A = () => { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = .85; const c = ac.createDynamicsCompressor(); master.connect(c); c.connect(ac.destination); } if (ac.state === 'suspended') ac.resume(); return ac; };
  const tone = (f, t0, d, type = 'sine', g = .3, f2) => { const a = A(), o = a.createOscillator(), gn = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, a.currentTime + t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, a.currentTime + t0 + d); gn.gain.setValueAtTime(0, a.currentTime + t0); gn.gain.linearRampToValueAtTime(g, a.currentTime + t0 + .01); gn.gain.exponentialRampToValueAtTime(.0001, a.currentTime + t0 + d); o.connect(gn); gn.connect(master); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + d + .05); };
  const noise = (t0, d, g = .3, fq = 1000, q = 1, type = 'bandpass') => { const a = A(), n = Math.floor(a.sampleRate * d), b = a.createBuffer(1, n, a.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1; const s = a.createBufferSource(); s.buffer = b; const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = fq; fl.Q.value = q; const gn = a.createGain(); gn.gain.setValueAtTime(g, a.currentTime + t0); gn.gain.exponentialRampToValueAtTime(.0001, a.currentTime + t0 + d); s.connect(fl); fl.connect(gn); gn.connect(master); s.start(a.currentTime + t0); s.stop(a.currentTime + t0 + d + .05); };
  const on = () => !muted;
  return {
    unlock: A, toggle() { muted = !muted; return muted; }, get muted() { return muted; },
    tick() { if (on()) { tone(1800, 0, .06, 'square', .1); tone(2700, 0, .04, 'sine', .06); } },
    tock() { if (on()) { tone(900, 0, .09, 'square', .14); } },
    buzz() { if (on()) { tone(140, 0, .8, 'sawtooth', .25); tone(147, 0, .8, 'sawtooth', .2); } },
    whoosh() { if (on()) noise(0, .6, .22, 500, .8); },
    pop() { if (on()) { tone(660, 0, .12, 'triangle', .2); tone(990, .06, .15, 'triangle', .15); } },
    correct() { if (on()) [[784, 0], [988, .09], [1175, .18], [1568, .28]].forEach(([f, t]) => { tone(f, t, .9, 'triangle', .22); tone(f * 2, t, .5, 'sine', .05); }); },
    wrong() { if (on()) { tone(220, 0, .35, 'sawtooth', .16, 160); tone(165, .3, .5, 'sawtooth', .16, 110); } },
    star() { if (on()) [1047, 1319, 1568, 2093, 2637].forEach((f, i) => { tone(f, i * .06, .6, 'sine', .14); tone(f / 2, i * .06, .4, 'triangle', .06); }); },
    bell() { if (on()) for (let k = 0; k < 6; k++) [1318, 1975, 2637].forEach((f, j) => tone(f * (1 + j * .002), k * .32, 1.4, 'sine', .16 / (j + 1))); },
    fanfare() { if (on()) { [[523, 0], [659, .15], [784, .3], [1047, .45], [784, .62], [1047, .75], [1319, .95]].forEach(([f, t]) => { tone(f, t, .45, 'triangle', .22); tone(f / 2, t, .45, 'sawtooth', .05); }); this.applause(4); } },
    drum(cb) { if (!on()) { cb && cb(); return; } for (let i = 0; i < 20; i++) noise(i * .05, .08, .16 + i * .01, 180, .7, 'lowpass'); tone(110, 1.02, .6, 'sine', .5, 50); setTimeout(() => cb && cb(), 1000); },
    applause(sec = 3) { if (!on()) return; for (let i = 0; i < sec * 110; i++) { const t = Math.random() * sec, env = Math.min(1, t / .5) * Math.min(1, (sec - t) / 1.2); noise(t, .03 + Math.random() * .03, .08 * env + .01, 1500 + Math.random() * 2500, 1.5); } },
  };
})();

// Biểu tượng (nhân vật) đại diện cho từng khối lớp
window.KHOI = {
  6: { e: '🐣', c1: '#FFD54F', c2: '#F59E0B', n: 'Gà con' },
  7: { e: '🐰', c1: '#F9A8D4', c2: '#DB2777', n: 'Thỏ ngọc' },
  8: { e: '🦊', c1: '#FDBA74', c2: '#EA580C', n: 'Cáo lửa' },
  9: { e: '🐼', c1: '#E5E7EB', c2: '#4B5563', n: 'Gấu trúc' },
  10: { e: '🐬', c1: '#7DD3FC', c2: '#0284C7', n: 'Cá heo' },
  11: { e: '🦁', c1: '#FCD34D', c2: '#B45309', n: 'Sư tử' },
  12: { e: '🦅', c1: '#A5B4FC', c2: '#4338CA', n: 'Đại bàng' },
};
// Ảnh đại diện thí sinh (nếu đã chụp), kèm huy hiệu linh vật khối nhỏ ở góc; chưa có ảnh thì dùng linh vật.
window.avatar = (p, size = 64) => { if (!p || !p.av || !p.pid) return mascot(p ? p.khoi : 0, size);
  const k = KHOI[p.khoi] || { e: '⭐', c1: '#ddd', c2: '#999' }, b = Math.max(18, Math.round(size * .36));
  return `<span class="mascot avt" style="position:relative;width:${size}px;height:${size}px;background:${k.c1};overflow:visible"><img src="/api?v=av&pid=${encodeURIComponent(p.pid)}&r=${p.av}" alt="" style="width:100%;height:100%;border-radius:50%;object-fit:cover;display:block"><i style="position:absolute;right:-${Math.round(b*.15)}px;bottom:-${Math.round(b*.15)}px;width:${b}px;height:${b}px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:${Math.round(b*.62)}px;background:radial-gradient(circle at 35% 30%,#fff 0%,${k.c1} 40%,${k.c2} 100%);box-shadow:0 0 0 2px #fff">${k.e}</i></span>`; };
window.mascot = (khoi, size = 64, cls = '') => { const k = KHOI[khoi] || { e: '⭐', c1: '#ddd', c2: '#999' };
  return `<span class="mascot ${cls}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * .58)}px;background:radial-gradient(circle at 35% 30%,#fff 0%,${k.c1} 38%,${k.c2} 100%)">${k.e}</span>`; };
