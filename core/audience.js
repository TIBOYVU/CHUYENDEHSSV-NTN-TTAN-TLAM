// Trò chơi khán giả "Ai nhanh tay" – 5 lượt, mỗi lượt 1 câu, quà cho người đúng nhanh nhất.
// Thiết kế cho khoảng 200 người chơi: điện thoại khán giả đọc trạng thái chung (được CDN của Vercel lưu đệm 1 giây),
// chỉ ghi vào Redis khi vào thi và khi chọn đáp án.
const crypto = require('crypto');
const P = 'hssv9:';
const TTL = 60 * 60 * 12;
const GRACE = 1200;
const rid = (n = 8) => crypto.randomBytes(n).toString('hex');
const J = (s, d = null) => { try { return s == null ? d : JSON.parse(s); } catch (e) { return d; } };
const hmap = (arr) => { const o = {}; if (Array.isArray(arr)) for (let i = 0; i < arr.length; i += 2) o[arr[i]] = arr[i + 1]; else if (arr && typeof arr === 'object') Object.assign(o, arr); return o; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ---------- kiểm tra họ tên thật (chặn biệt danh) ----------
const HO = ('Nguyễn Trần Lê Phạm Hoàng Huỳnh Phan Vũ Võ Đặng Bùi Đỗ Hồ Ngô Dương Lý Đào Đinh Mai Trịnh Đoàn Lâm Cao Lương Hà Tô Tạ Chu Châu Quách Thái La Lưu Kiều Từ Triệu Phùng Tăng Thân Khúc Mạc Âu Diệp Tống Giang Kim Lạc Lại Lục Nghiêm Quang Tiêu Viên Vương Hứa Thạch Trương Đồng Bạch Doãn Hầu Khổng Mẫn Nông Ông Tôn Ninh Trình Cù Lò Hoa Danh Sơn Đàm Lã Mã Phó Thiều Văn Vi Hàn Đường Đậu Khương Quan Tiết Lăng Ung Yên Hồng Giáp Lê Thạch Lữ Nhan Liêu Bế Hà Ma Sầm Lường Lô Khiếu Biện Thi Bành Cát Chế Công Đới Đổng Đôn Hoàng Kha Khuất Lạ Lều Mông Nhữ Ôn Phí Phương Quản Sử Tào Thang Trà Trang Trầm Uông Vòng Vưu Xa').split(/\s+/);
const HOSET = new Set(HO.map(x => x.normalize('NFC').toLowerCase()));
const VIET_LETTERS = 'aàáảãạăằắẳẵặâầấẩẫậbcdđeèéẻẽẹêềếểễệghiìíỉĩịklmnoòóỏõọôồốổỗộơờớởỡợpqrstuùúủũụưừứửữựvxyỳýỷỹỵ';
const SYL = new RegExp('^(ngh|ng|nh|ch|gh|gi|kh|ph|qu|th|tr|b|c|d|đ|g|h|k|l|m|n|p|r|s|t|v|x)?([' + 'aàáảãạăằắẳẵặâầấẩẫậeèéẻẽẹêềếểễệiìíỉĩịoòóỏõọôồốổỗộơờớởỡợuùúủũụưừứửữựyỳýỷỹỵ' + ']{1,3})(ch|ng|nh|c|m|n|p|t|i|y|o|u)?$');
const BAD = ['dit', 'địt', 'lon', 'lồn', 'cac', 'cặc', 'buoi', 'buồi', 'đéo', 'deo', 'chó', 'ngu', 'đần', 'vcl', 'vl', 'admin', 'test'];
function checkName(raw) {
  const s = String(raw || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (s.length < 5 || s.length > 40) return { err: 'Hãy nhập đầy đủ họ và tên (có dấu).' };
  const w = s.toLowerCase().split(' ');
  if (w.length < 2 || w.length > 6) return { err: 'Họ tên phải có từ 2 đến 6 chữ, ví dụ: Nguyễn Văn An.' };
  for (const x of w) {
    for (const ch of x) if (!VIET_LETTERS.includes(ch)) return { err: 'Chỉ nhập chữ cái tiếng Việt, không số, không ký hiệu, không biệt danh.' };
    if (!SYL.test(x)) return { err: `"${x}" không phải chữ tiếng Việt hợp lệ. Hãy nhập tên thật, có dấu.` };
    if (BAD.includes(x)) return { err: 'Tên không phù hợp.' };
  }
  if (!HOSET.has(w[0])) return { err: 'Hãy bắt đầu bằng họ thật, có dấu (ví dụ: Nguyễn, Trần, Lê…).' };
  if (new Set(w).size === 1) return { err: 'Hãy nhập tên thật.' };
  return { name: w.map(x => x[0].toUpperCase() + x.slice(1)).join(' ') };
}
function checkLop(raw) {
  let s = String(raw || '').toUpperCase().replace(/^\s*(LỚP|LOP)\s*/i, '').replace(/\s+/g, '');
  if (s === 'GV' || s === 'GIÁOVIÊN' || s === 'GIAOVIEN') return 'GV';
  const m = s.match(/^(1[0-2]|[1-9])([A-Z]{1,2}\d{0,2})?$/);
  return m ? s : null;
}
const strip = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

// ---------- câu hỏi mẫu (ban tổ chức thay bằng bộ câu của mình trên bảng điều khiển) ----------
const SAMPLE = [
  { q: 'Ngày Truyền thống học sinh, sinh viên Việt Nam là ngày nào?', o: ['26/3', '9/1', '15/5', '20/11'], a: 1 },
  { q: 'Anh hùng học sinh hy sinh ngày 9/1/1950 là ai?', o: ['Lý Tự Trọng', 'Võ Thị Sáu', 'Trần Văn Ơn', 'Kim Đồng'], a: 2 },
  { q: 'Anh Trần Văn Ơn là học sinh trường nào?', o: ['Trường Pétrus Ký', 'Trường Gia Long', 'Trường Bưởi', 'Quốc học Huế'], a: 0 },
  { q: 'Năm 2027 là kỷ niệm bao nhiêu năm Ngày truyền thống HSSV?', o: ['75 năm', '76 năm', '77 năm', '78 năm'], a: 2 },
  { q: 'Chiến dịch tình nguyện hè của sinh viên có tên là gì?', o: ['Xuân tình nguyện', 'Mùa hè xanh', 'Tiếp sức mùa thi', 'Kỳ nghỉ hồng'], a: 1 },
];
function parseQuestions(text) {
  const blocks = String(text || '').replace(/\r/g, '').split(/\n(?=\s*(?:Câu|Cau|CÂU)\s*\d+)/i).map(b => b.trim()).filter(Boolean);
  const out = [];
  for (const b of blocks) {
    const lines = b.split('\n').map(x => x.trim()).filter(Boolean);
    let q = '', o = ['', '', '', ''], a = -1;
    for (const l of lines) {
      let m;
      if ((m = l.match(/^(?:đáp án|dap an|đ\/a|da)\s*[:：.]?\s*([ABCD])\b/i))) a = 'ABCD'.indexOf(m[1].toUpperCase());
      else if ((m = l.match(/^([ABCD])\s*[.):]\s*(.+)$/i))) o['ABCD'.indexOf(m[1].toUpperCase())] = m[2].trim();
      else if (!q) q = l.replace(/^(?:Câu|Cau|CÂU)\s*\d+\s*[:.)]?\s*/i, '').trim();
      else if (o.every(x => !x)) q += ' ' + l;
    }
    if (!q || o.some(x => !x) || a < 0) throw new Error(`Câu "${(q || lines[0] || '').slice(0, 40)}…" chưa đủ: cần đề, 4 đáp án A B C D và dòng "Đáp án: X".`);
    out.push({ q, o, a });
  }
  if (!out.length) throw new Error('Chưa đọc được câu hỏi nào.');
  return out;
}

function makeAudience(store) {
  const K = { st: P + 'aud', qs: P + 'audqs', pl: P + 'aup', nm: P + 'aun', recent: P + 'aur', lock: P + 'audlock', ans: (g, i) => `${P}aua:${g}:${i}` };
  const fresh = () => ({ gid: rid(5), phase: 'off', qi: -1, qStart: 0, deadline: 0, qtime: 20000, excl: false, run: 0, winners: [], top: [], dist: null, nAns: 0, nOk: 0 });
  async function getSt() { const r = await store.run([['GET', K.st]]); const st = J(r[0]) || fresh(); if (st.run === undefined) { st.run = 0; st.excl = false; } return st; }
  async function getQs() { const r = await store.run([['GET', K.qs]]); return J(r[0]) || SAMPLE; }
  async function withLock(fn) {
    for (let i = 0; i < 25; i++) {
      const r = await store.run([['SET', K.lock, '1', 'NX', 'PX', 5000]]);
      if (r[0] === 'OK') { try { const st = await getSt(); const out = await fn(st); if (out !== false) await store.run([['SET', K.st, JSON.stringify(st), 'EX', TTL]]); return st; } finally { await store.run([['DEL', K.lock]]); } }
      await sleep(100);
    }
    throw new Error('Máy chủ đang bận, thử lại.');
  }
  // trạng thái công khai (dùng chung cho mọi điện thoại khán giả; được lưu đệm 1 giây)
  async function pubView() {
    const st = await getSt();
    const out = { phase: st.phase, qi: st.qi, deadline: st.deadline, qtime: st.qtime, winners: st.winners.map(w => ({ pid: w.pid, name: w.name, lop: w.lop, t: w.t, qi: w.qi })), gid: st.gid, run: st.run || 0 };
    const qs = await getQs(); out.total = qs.length;
    const r = await store.run([['HLEN', K.pl]].concat(st.phase === 'q' ? [['HLEN', K.ans(st.gid + '.' + (st.run || 0), st.qi)]] : []));
    out.nPlayers = r[0]; if (st.phase === 'q') out.nAns = r[1];
    if ((st.phase === 'q' || st.phase === 'rv') && qs[st.qi]) { out.q = { text: qs[st.qi].q, o: qs[st.qi].o }; }
    if (st.phase === 'rv') { out.a = qs[st.qi].a; out.dist = st.dist; out.top = st.top; out.nAns = st.nAns; out.nOk = st.nOk; }
    return out;
  }
  async function hostPart() {
    const st = await getSt(); const qs = await getQs();
    const r = await store.run([['HLEN', K.pl], ['LRANGE', K.recent, 0, 9]].concat(st.phase === 'q' ? [['HLEN', K.ans(st.gid + '.' + (st.run || 0), st.qi)]] : []));
    return { st, qs, nPlayers: r[0], recent: (r[1] || []).map(x => J(x)).filter(Boolean), nAns: st.phase === 'q' ? r[2] : st.nAns };
  }
  async function join(nameRaw, lopRaw, pid, tok) {
    if (pid && tok) { const r = await store.run([['HGET', K.pl, pid]]); const p = J(r[0]); if (p && p.tok === tok) return { pid, tok, name: p.name, lop: p.lop }; }
    const c = checkName(nameRaw); if (c.err) throw new Error(c.err);
    const lop = checkLop(lopRaw); if (!lop) throw new Error('Lớp không hợp lệ. Ví dụ: 3A, 7A2, 11A4 (giáo viên ghi GV).');
    const st = await getSt(); if (st.phase === 'off') throw new Error('Trò chơi khán giả chưa mở. Chờ ban tổ chức nhé!');
    const id = rid(5), t2 = rid(8), key = strip(c.name) + '|' + lop;
    const r = await store.run([['HSETNX', K.nm, key, id]]);
    if (!r[0]) throw new Error('Họ tên và lớp này đã được đăng ký trên một điện thoại khác.');
    await store.run([['HSET', K.pl, id, JSON.stringify({ name: c.name, lop, tok: t2, t: Date.now() })], ['LPUSH', K.recent, JSON.stringify({ name: c.name, lop })], ['LTRIM', K.recent, 0, 19], ['EXPIRE', K.pl, TTL], ['EXPIRE', K.nm, TTL], ['EXPIRE', K.recent, TTL]]);
    return { pid: id, tok: t2, name: c.name, lop };
  }
  async function answer(pid, tok, c) {
    c = +c; if (!(c >= 0 && c <= 3)) throw new Error('Đáp án không hợp lệ.');
    const r = await store.run([['GET', K.st], ['HGET', K.pl, pid]]);
    const st = J(r[0]) || fresh(); const p = J(r[1]);
    if (!p || p.tok !== tok) throw new Error('Phiên chơi không hợp lệ, hãy quét mã để vào lại.');
    const now = Date.now();
    if (st.phase !== 'q') throw new Error('Hiện chưa có câu hỏi.');
    if (now > st.deadline + GRACE) throw new Error('Hết giờ!');
    const t = now - st.qStart;
    const w = await store.run([['HSETNX', K.ans(st.gid + '.' + (st.run || 0), st.qi), pid, JSON.stringify({ c, t, n: p.name, l: p.lop })], ['EXPIRE', K.ans(st.gid + '.' + (st.run || 0), st.qi), TTL]]);
    if (!w[0]) throw new Error('Bạn đã chọn đáp án cho câu này.');
    return { ok: true, t, now };
  }
  async function host(cmd, a) {
    if (cmd === 'aqs') { const qs = parseQuestions(a.text); await store.run([['SET', K.qs, JSON.stringify(qs)]]); return; }
    if (cmd === 'aqsSample') { await store.run([['DEL', K.qs]]); return; }
    return withLock(async st => {
      const qs = await getQs(); const now = Date.now();
      switch (cmd) {
        case 'aopen': if (st.phase === 'off') { st.phase = 'lobby'; } break;
        case 'aoff': st.phase = 'off'; break;
        case 'atime': st.qtime = Math.max(5, Math.min(60, +a.sec || 20)) * 1000; break;
        case 'aexcl': st.excl = !st.excl; break;
        case 'astart': case 'anext': {
          const i = cmd === 'astart' ? 0 : st.qi + 1;
          if (i >= qs.length) { st.phase = 'end'; break; }
          st.qi = i; st.phase = 'q'; st.qStart = now; st.deadline = now + st.qtime; st.top = []; st.dist = null; break;
        }
        case 'areveal': {
          if (st.phase !== 'q') return false;
          const r = await store.run([['HGETALL', K.ans(st.gid + '.' + (st.run || 0), st.qi)]]); const m = hmap(r[0]);
          const q = qs[st.qi]; const dist = [0, 0, 0, 0]; const ok = [];
          for (const id in m) { const x = J(m[id]); if (!x) continue; dist[x.c]++; if (x.c === q.a) ok.push({ pid: id, name: x.n, lop: x.l, t: x.t }); }
          ok.sort((x, y) => x.t - y.t);
          const prev = new Set(st.winners.map(w => w.pid));
          const elig = st.excl ? ok.filter(x => !prev.has(x.pid)) : ok;
          st.top = elig.slice(0, 5); st.dist = dist; st.nAns = Object.keys(m).length; st.nOk = ok.length;
          if (st.top[0]) st.winners.push(Object.assign({ qi: st.qi }, st.top[0]));
          st.phase = 'rv'; st.revealAt = now; break;
        }
        case 'aend': st.phase = 'end'; break;
        case 'areplay': { // chơi lại từ lượt 1, GIỮ danh sách khán giả đã vào
          const n = fresh(); n.gid = st.gid; n.run = (st.run || 0) + 1; n.qtime = st.qtime; n.excl = st.excl; n.phase = st.phase === 'off' ? 'off' : 'lobby';
          Object.keys(st).forEach(k => delete st[k]); Object.assign(st, n); break;
        }
        case 'areset': { // xóa hẳn danh sách khán giả (mọi người phải quét lại)
          const n = fresh(); n.qtime = st.qtime; n.excl = st.excl; n.phase = st.phase === 'off' ? 'off' : 'lobby';
          await store.run([['DEL', K.pl], ['DEL', K.nm], ['DEL', K.recent]]);
          Object.keys(st).forEach(k => delete st[k]); Object.assign(st, n); break;
        }
        case 'aredo': { // làm lại lượt hiện tại (xóa đáp án lượt này)
          if (st.qi < 0) return false;
          if (st.phase === 'rv' && st.winners.length && st.winners[st.winners.length - 1].qi === st.qi) st.winners.pop();
          await store.run([['DEL', K.ans(st.gid + '.' + (st.run || 0), st.qi)]]); st.phase = 'q'; st.qStart = now; st.deadline = now + st.qtime; st.top = []; st.dist = null; break;
        }
        default: throw new Error('Lệnh không hợp lệ: ' + cmd);
      }
    });
  }
  return { pubView, hostPart, join, answer, host, checkName };
}
module.exports = { makeAudience, checkName, checkLop, parseQuestions };
