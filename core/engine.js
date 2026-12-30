// Bộ máy trò chơi Ngày hội HSSV 9/1 – dùng chung cho Vercel Function và máy chủ LAN (server.js)
// Bản quyền © Trường TH – THCS – THPT Ngô Thời Nhiệm. GV hướng dẫn: Võ Thành Tân. Thiết kế – vận hành: Vũ Nguyễn Tùng Lâm (11A4).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const QS = require('./questions');
const { makeAudience } = require('./audience');

const P = 'hssv9:';                // tiền tố khóa trong Redis
const QTIME = +process.env.HSSV_QTIME || 15000;               // 15 giây mỗi câu
const STARTIME = +process.env.HSSV_STARTIME || 8000;          // 8 giây chọn ngôi sao hy vọng TRƯỚC khi hiện đáp án
const GRACE = 1200;                // chấp nhận đáp án trễ do mạng (ms)
const AUTO_GAP = +process.env.HSSV_GAP || 6000;             // tự sang câu sau khi công bố đáp án (ms)
const MAXP = 7;                 // 7 thí sinh: mỗi khối 6, 7, 8, 9, 10, 11, 12 một bạn
const TOP = 4;
const TTL = 60 * 60 * 12;          // dữ liệu tự xóa sau 12 giờ

const rid = (n = 8) => crypto.randomBytes(n).toString('hex');
const J = (s, d = null) => { try { return s == null ? d : JSON.parse(s); } catch (e) { return d; } };
const hmap = (arr) => { const o = {}; if (Array.isArray(arr)) for (let i = 0; i < arr.length; i += 2) o[arr[i]] = arr[i + 1]; else if (arr && typeof arr === 'object') Object.assign(o, arr); return o; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function hostKey() { return process.env.HSSV_KEY || '091950'; }

function freshState(keepPlayers) {
  return { gid: rid(6), ver: 0, phase: 'lobby', auto: false, board: false, music: true, set: 'main', qi: -1, qStart: 0, deadline: 0, revealAt: 0,
    sc: {}, last: {}, tbi: 0, tbp: [], adv: null, g2: null, img: 'tvon', keepPlayers: !!keepPlayers };
}

const G2POOL = QS.G2.concat(QS.G2_TB);   // Trạm 2 lấy câu lần lượt theo thứ tự
const G2PICKS = 2;                        // mỗi thí sinh 2 lượt chọn mảnh ghép
const G2BELL = 30;                        // đoán đúng hình +30
function qOf(set, i) {
  if (set === 'main') return QS.G1[i];
  if (set === 'tb') return QS.G1_TB[i];
  if (set === 'g2') return G2POOL[i];
  if (set === 'g2tb') return QS.G2_TB[i];
  return null;
}
const qkey = (st) => st.phase.startsWith('g2') ? `g2-${st.g2 && st.g2.att}` : `${st.set}-${st.qi}`;

function khoiOf(lop) { const m = String(lop).match(/^(\d{1,2})/); return m ? +m[1] : 0; }
function normLop(s) {
  s = String(s || '').toUpperCase().replace(/^\s*(LỚP|LOP)\s*/i, '').replace(/\s+/g, '');
  const m = s.match(/^(6|7|8|9|10|11|12)([A-Z]{1,2}\d{0,2})?$/);
  return m ? s : null;
}
function normName(s) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 40); }

function ranking(st, players) {
  const ids = Object.keys(players);
  return ids.map(id => ({ pid: id, sc: st.sc[id] || 0 })).sort((a, b) => b.sc - a.sc || (players[a.pid].t - players[b.pid].t));
}
function tieInfo(st, players) {
  const r = ranking(st, players);
  if (r.length <= TOP) return null;
  const s4 = r[TOP - 1].sc;
  if (r[TOP].sc !== s4) return null;
  const pids = r.filter(x => x.sc === s4).map(x => x.pid);
  const safe = r.filter(x => x.sc > s4).length;
  return { score: s4, pids, need: TOP - safe };
}
function topAdv(st, players) { return ranking(st, players).slice(0, TOP).map(x => x.pid); }

function makeEngine(store) {
  const AUD = makeAudience(store);
  let hvCache = null, hvAt = 0;
  const K = {
    st: P + 'st', lock: P + 'lock', pl: P + 'pl',
    ans: (gid, k) => `${P}a:${gid}:${k}`, star: (gid) => `${P}s:${gid}`, bell: (gid) => `${P}b:${gid}`, imgc: P + 'imgc',
  };

  async function loadAll(st0) {
    const st = st0;
    const k = st && st.phase !== 'lobby' ? qkey(st) : 'none';
    const gid = st ? st.gid : 'x';
    const r = await store.run([['HGETALL', K.pl], ['HGETALL', K.ans(gid, k)], ['HGETALL', K.star(gid)], ['GET', K.bell(gid)]]);
    const players = {}; const pm = hmap(r[0]);
    for (const id in pm) { const p = J(pm[id]); if (p) players[id] = p; }
    const ans = {}; const am = hmap(r[1]); for (const id in am) ans[id] = J(am[id]);
    const stars = {}; const sm = hmap(r[2]); for (const id in sm) stars[id] = sm[id];
    return { players, ans, stars, bell: J(r[3]) };
  }
  async function getState() {
    const r = await store.run([['GET', K.st]]);
    let st = J(r[0]);
    if (!st) { st = freshState(); await store.run([['SET', K.st, JSON.stringify(st), 'EX', TTL]]); }
    return st;
  }
  async function withLock(fn, wait = true) {
    const tok = rid(4);
    for (let i = 0; i < (wait ? 25 : 1); i++) {
      const r = await store.run([['SET', K.lock, tok, 'NX', 'PX', 5000]]);
      if (r[0] === 'OK') {
        try {
          const st = await getState();
          const out = await fn(st);
          if (out !== false) { st.ver = (st.ver || 0) + 1; await store.run([['SET', K.st, JSON.stringify(st), 'EX', TTL]]); }
          return st;
        } finally { await store.run([['DEL', K.lock]]); }
      }
      if (!wait) return null;
      await sleep(120);
    }
    throw new Error('Máy chủ đang bận, thử lại.');
  }

  // ---------- chấm điểm trò chơi 1 ----------
  async function revealG1(st, now) {
    const { players, ans, stars } = await loadAll(st);
    const q = qOf(st.set, st.qi); const k = qkey(st);
    const who = st.set === 'tb' ? st.tbp : Object.keys(players);
    st.last = {}; st.streak = st.streak || {}; st.fast = null; let best = Infinity;
    for (const id of who) {
      if (!players[id]) continue;
      const a = ans[id]; const star = stars[id] === k;
      const ok = a && a.c === q.a;
      const d = ok ? (star ? 20 : 10) : (star ? -10 : 0);
      st.sc[id] = (st.sc[id] || 0) + d;
      st.streak[id] = ok ? (st.streak[id] || 0) + 1 : 0;
      st.last[id] = { d, star, c: a ? a.c : null, ok: !!ok, t: a ? a.t : null };
      if (ok && a.t < best) { best = a.t; st.fast = id; }
    }
    st.phase = 'rv'; st.revealAt = now;
  }
  // ---------- trò chơi 2 ----------
  function g2Alive(g) { return g.order.filter(id => g.alive[id]); }
  const g2CanPick = (g, id) => g.alive[id] && ((g.picks || {})[id] || 0) < G2PICKS;
  function g2NextTurn(g) {
    const n = g.order.length;
    for (let s = 1; s <= n; s++) { const j = (g.turn + s) % n; if (g2CanPick(g, g.order[j])) { g.turn = j; return true; } }
    return false;
  }
  // Kết thúc Trạm 2: mở hết hình, tổng kết điểm; nhà vô địch = điểm Trạm 2 cao nhất trong các bạn chưa bị loại
  // (bằng điểm: ưu tiên người đoán đúng hình, rồi điểm Trạm 1, rồi thứ tự thi).
  function g2Finish(s, reason) {
    const g = s.g2; g.tiles = g.tiles.map(() => 'o'); g.pause = 0; g.aud = false; g.endReason = reason;
    const pool = g2Alive(g).length ? g2Alive(g) : g.order.slice();
    const rk = pool.slice().sort((x, y) => ((g.sc2[y] || 0) - (g.sc2[x] || 0)) || ((y === g.bellWin) - (x === g.bellWin)) || ((s.sc[y] || 0) - (s.sc[x] || 0)) || (g.order.indexOf(x) - g.order.indexOf(y)));
    g.winner = rk[0] || null; s.phase = 'win';
  }
  function g2AfterTurn(s) { // gọi khi kết thúc một lượt: hết lượt hoặc hết mảnh ghép thì tổng kết
    const g = s.g2;
    if (g.tiles.every(t => t === 'o') || !g.order.some(id => g2CanPick(g, id))) { g2Finish(s, 'turns'); return; }
    if (!g2CanPick(g, g.order[g.turn])) g2NextTurn(g);
    s.phase = 'g2';
  }
  async function revealG2(st, now) {
    const g = st.g2; const { ans } = await loadAll(st);
    const cur = g.order[g.turn]; const q = qOf(g.qset, g.qi); const a = ans[cur];
    const ok = g.alive[cur] && a && a.c === q.a;
    g.tiles[g.tile] = ok ? 'o' : 'x';
    // Trạm 2: người được chọn đúng +20; 3 bạn còn lại trả lời cùng, đúng +10; sai không trừ điểm.
    g.sc2 = g.sc2 || {}; const all = {};
    for (const id of g.order) { if (!g.alive[id]) continue; const x = ans[id]; const k = x && x.c === q.a; const d = k ? (id === cur ? 20 : 10) : 0; g.sc2[id] = (g.sc2[id] || 0) + d; all[id] = { c: x ? x.c : null, ok: !!k, d }; }
    g.res = { pid: cur, ok: !!ok, c: a ? a.c : null, all };
    st.phase = 'g2rv'; st.revealAt = now;
  }

  async function tick(st, extra) {
    const now = Date.now();
    // Không tự công bố, không tự sang câu: kỹ thuật bấm trên bảng điều khiển.
    return null;
  }
  function startQ(s, set, qi) { const now = Date.now(); s.phase = 'q'; s.set = set; s.qi = qi; s.starEnd = now + STARTIME; s.qStart = s.starEnd; s.deadline = s.qStart + QTIME; s.last = {}; }
  function nextG1(s) {
    if (s.set === 'main' && s.qi < QS.G1.length - 1) startQ(s, 'main', s.qi + 1);
    else s.phase = 'res';
  }

  // ---------- views ----------
  function pubPlayers(players) { return Object.entries(players).map(([id, p]) => ({ pid: id, name: p.name, lop: p.lop, khoi: p.khoi, t: p.t })).sort((a, b) => (a.khoi - b.khoi) || (a.t - b.t)); }

  async function hostView() {
    let st = await getState();
    let all = await loadAll(st);
    const t = await tick(st, all);
    if (t) { st = t; all = await loadAll(st); }
    const { players, ans, stars, bell } = all;
    const out = { now: Date.now(), st, players: pubPlayers(players), qtime: QTIME, startime: STARTIME, total: QS.G1.length, tbTotal: QS.G1_TB.length };
    if (st.phase === 'q' || st.phase === 'rv') {
      const q = qOf(st.set, st.qi); out.q = q; out.answered = Object.keys(ans); out.choices = Object.fromEntries(Object.entries(ans).map(([k, v]) => [k, v.c]));
      const k = qkey(st); out.starNow = Object.keys(stars).filter(id => stars[id] === k);
    }
    out.starUsed = Object.keys(stars);
    out.rank = ranking(st, players);
    if (st.phase === 'res' || st.phase === 'rv') { out.rank = ranking(st, players); out.tie = tieInfo(st, players); }
    if (st.phase === 'rv') { const dist = [0, 0, 0, 0, 0]; Object.values(st.last || {}).forEach(l => { dist[l.c == null ? 4 : l.c]++; }); out.dist = dist; }
    if (st.g2) {
      out.g2q = (st.phase === 'g2q' || st.phase === 'g2rv') ? qOf(st.g2.qset, st.g2.qi) : null;
      out.answered = Object.keys(ans); out.choices = Object.fromEntries(Object.entries(ans).map(([k, v]) => [k, v.c]));
      out.bell = bell;
      const im = QS.IMAGES.find(x => x.id === st.img);
      out.imgAnswer = im ? im.answer : (st.imgAnswer || '');
      out.imgFile = im ? im.file : '/api?v=img&id=custom&r=' + (st.imgv || '');
    }
    out.images = QS.IMAGES.map(x => ({ id: x.id, answer: x.answer }));
    out.counts = { g2: G2POOL.length, g2tb: 0, g2used: st.g2 ? (st.g2.qn || 0) : 0, picks: G2PICKS, bell: G2BELL };
    return out;
  }

  async function playerView(pid, tok) {
    let st = await getState();
    let all = await loadAll(st);
    const t = await tick(st, all); if (t) { st = t; all = await loadAll(st); }
    const { players, ans, stars, bell } = all;
    const me = players[pid];
    if (!me || me.tok !== tok) return { now: Date.now(), gone: true, phase: st.phase };
    const r = ranking(st, players); const rank = r.findIndex(x => x.pid === pid) + 1;
    const out = { now: Date.now(), qtime: QTIME, startime: STARTIME, phase: st.phase, me: { name: me.name, lop: me.lop, khoi: me.khoi, sc: st.sc[pid] || 0, rank, n: r.length, starUsed: !!stars[pid] }, nPlayers: r.length };
    if (st.phase === 'q' || st.phase === 'rv') {
      const q = qOf(st.set, st.qi);
      const inPlay = st.set === 'main' || st.tbp.includes(pid);
      // Trong thời gian chọn ngôi sao: chưa gửi đề và đáp án xuống điện thoại (gửi trước ~1,2 giây để kịp hiện đúng lúc)
      const hide = st.phase === 'q' && st.starEnd && Date.now() < st.starEnd - 1200;
      out.q = { set: st.set, n: st.qi + 1, total: st.set === 'main' ? QS.G1.length : QS.G1_TB.length, o: hide ? ['', '', '', ''] : q.o, text: hide ? '' : q.q, hidden: !!hide, deadline: st.deadline, starEnd: st.starEnd || 0, inPlay };
      out.myAns = ans[pid] ? ans[pid].c : null;
      out.starHere = stars[pid] === qkey(st);
      if (st.phase === 'rv') { out.last = st.last[pid] || null; out.correct = q.a; }
    }
    if (st.phase === 'res') { out.tie = tieInfo(st, players); out.adv = st.adv; out.top = topAdv(st, players); }
    if (st.g2) {
      const g = st.g2; const fin = g.order.includes(pid);
      out.g2 = { fin, alive: !!g.alive[pid], elim: fin && !g.alive[pid], picksLeft: fin ? Math.max(0, G2PICKS - ((g.picks || {})[pid] || 0)) : 0, bellWin: g.bellWin || null, canBell: fin && !!g.alive[pid] && !(g.bellOut || {})[pid], sc2: (g.sc2 || {})[pid] || 0, isTurn: g.order[g.turn] === pid, winner: g.winner || null, bell: bell ? { mine: bell.pid === pid, name: players[bell.pid] ? players[bell.pid].name : '' } : null };
      if (st.phase === 'g2q' || st.phase === 'g2rv') {
        const q = qOf(g.qset, g.qi); out.q = { o: q.o, text: q.q, deadline: st.deadline, tile: g.tile + 1 };
        out.myAns = ans[pid] ? ans[pid].c : null;
        if (st.phase === 'g2rv') { out.g2.res = g.res; out.g2.mine = g.res && g.res.all ? g.res.all[pid] : null; out.correct = q.a; }
      }
      out.g2.winnerName = g.winner && players[g.winner] ? players[g.winner].name + ' – ' + players[g.winner].lop : null;
    }
    return out;
  }

  // ---------- hành động của thí sinh ----------
  async function auth(pid, tok) {
    const r = await store.run([['HGET', K.pl, pid]]); const p = J(r[0]);
    if (!p || p.tok !== tok) throw new Error('Phiên chơi không hợp lệ, hãy quét mã để vào lại.');
    return p;
  }
  async function join(name, lop, pid, tok) {
    if (pid && tok) { try { await auth(pid, tok); return { pid, tok }; } catch (e) { /* vào mới */ } }
    name = normName(name); const L = normLop(lop);
    if (name.length < 2) throw new Error('Hãy nhập họ và tên.');
    if (!L) throw new Error('Lớp không hợp lệ. Ví dụ: 6A1, 9A3, 11A4 (khối 6 đến 12).');
    const st = await getState();
    if (st.phase !== 'lobby') throw new Error('Trò chơi đã bắt đầu, không thể vào thêm.');
    const r = await store.run([['HGETALL', K.pl]]); const pm = hmap(r[0]);
    if (Object.keys(pm).length >= MAXP) throw new Error('Đã đủ 7 thí sinh.');
    const k = khoiOf(L); const dup = Object.values(pm).map(x => J(x)).find(p => p && p.khoi === k);
    if (dup) throw new Error(`Khối ${k} đã có thí sinh ${dup.name} (${dup.lop}). Mỗi khối chỉ 1 bạn, hãy kiểm tra lại lớp.`);
    const id = rid(5), t2 = rid(8);
    await store.run([['HSET', K.pl, id, JSON.stringify({ name, lop: L, khoi: khoiOf(L), tok: t2, t: Date.now() })], ['EXPIRE', K.pl, TTL]]);
    return { pid: id, tok: t2 };
  }
  async function answer(pid, tok, c) {
    await auth(pid, tok); c = +c; if (!(c >= 0 && c <= 3)) throw new Error('Đáp án không hợp lệ.');
    const st = await getState(); const now = Date.now();
    if (st.phase === 'q') {
      if (st.set === 'tb' && !st.tbp.includes(pid)) throw new Error('Câu dự phòng chỉ dành cho thí sinh bằng điểm.');
    } else if (st.phase === 'g2q') {
      if (!st.g2.order.includes(pid)) throw new Error('Bạn không thi Trạm 2.');
      if (!st.g2.alive[pid]) throw new Error('Em đã bị loại khỏi Trạm 2.');
      if (st.g2.pause) throw new Error('Đang tạm dừng vì có người bấm chuông.');
    } else throw new Error('Hiện chưa có câu hỏi.');
    if (now > st.deadline + GRACE) throw new Error('Hết giờ!');
    if (st.phase === 'q' && st.starEnd && now < st.starEnd - 400) throw new Error('Chờ hiện đáp án A B C D nhé!');
    const r = await store.run([['HSETNX', K.ans(st.gid, qkey(st)), pid, JSON.stringify({ c, t: Math.max(0, now - st.qStart) })], ['EXPIRE', K.ans(st.gid, qkey(st)), TTL]]);
    if (!r[0]) throw new Error('Bạn đã chọn đáp án cho câu này.');
    return { ok: true };
  }
  async function star(pid, tok) {
    await auth(pid, tok); const st = await getState(); const now = Date.now();
    if (st.phase !== 'q') throw new Error('Chỉ dùng ngôi sao khi câu hỏi đang chạy.');
    if (st.set === 'tb' && !st.tbp.includes(pid)) throw new Error('Bạn không tham gia câu dự phòng.');
    if (st.starEnd ? now > st.starEnd + 600 : now > st.deadline) throw new Error('Đã hết thời gian chọn ngôi sao. Ngôi sao chỉ bật được trước khi hiện đáp án.');
    const r = await store.run([['HSETNX', K.star(st.gid), pid, qkey(st)], ['EXPIRE', K.star(st.gid), TTL]]);
    if (!r[0]) throw new Error('Bạn đã dùng ngôi sao hy vọng rồi.');
    return { ok: true };
  }
  async function bell(pid, tok, text) {
    await auth(pid, tok); text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!text) throw new Error('Hãy nhập đáp án hình ảnh.');
    let err = null;
    await withLock(async s => {
      const g = s.g2;
      if (!g || !['g2', 'g2q', 'g2rv'].includes(s.phase)) { err = 'Chưa đến phần đoán hình.'; return false; }
      if (!g.order.includes(pid)) { err = 'Bạn không thi Trạm 2.'; return false; }
      if ((g.bellOut && g.bellOut[pid]) || !g.alive[pid]) { err = 'Em đã bị loại khỏi Trạm 2.'; return false; }
      const r = await store.run([['SET', K.bell(s.gid), JSON.stringify({ pid, text, t: Date.now() }), 'NX', 'EX', TTL]]);
      if (r[0] !== 'OK') { err = 'Đang có thí sinh khác bấm chuông, chờ một chút.'; return false; }
      if (s.phase === 'g2q') g.pause = Math.max(1000, s.deadline - Date.now());
    });
    if (err) throw new Error(err);
    return { ok: true };
  }

  // ---------- lệnh của ban tổ chức ----------
  async function host(cmd, a) {
    if (cmd === 'reset' || cmd === 'resetAll') {
      return withLock(async s => {
        const keep = cmd === 'reset';
        const n = freshState(keep); Object.keys(s).forEach(k => delete s[k]); Object.assign(s, n);
        if (!keep) await store.run([['DEL', K.pl]]);
        await store.run([['DEL', K.bell(n.gid)]]);
      });
    }
    return withLock(async s => {
      const all = await loadAll(s); const players = all.players; const now = Date.now();
      switch (cmd) {
        case 'kick': if (a.pid) await store.run([['HDEL', K.pl, a.pid]]); delete s.sc[a.pid]; break;
        case 'auto': s.auto = !s.auto; break;
        case 'opts': if (s.phase !== 'q' || !s.starEnd || now >= s.starEnd) return false; s.starEnd = now; s.qStart = now; s.deadline = now + QTIME; break;
        case 'board': s.board = a.on === undefined ? !s.board : !!a.on; break;
        case 'music': s.music = s.music === false; break;
        case 'intro': if (Object.keys(players).length < 1) throw new Error('Chưa có thí sinh.'); s.phase = 'intro'; s.introAt = now; break;
        case 'start': if (Object.keys(players).length < 1) throw new Error('Chưa có thí sinh.'); Object.keys(players).forEach(id => s.sc[id] = s.sc[id] || 0); startQ(s, 'main', 0); break;
        case 'goto': startQ(s, 'main', Math.max(0, Math.min(QS.G1.length - 1, +a.qi || 0))); break;
        case 'reveal':
          if (s.phase === 'q') await revealG1(s, now);
          else if (s.phase === 'g2q') { if (all.bell) throw new Error('Đang có người bấm chuông, xử lý trước.'); await revealG2(s, now); }
          else return false; break;
        case 'next':
          if (s.phase === 'rv') nextG1(s);
          else if (s.phase === 'g2rv') { s.g2.res = null; s.g2.tile = null; if (!g2Alive(s.g2).length) g2Finish(s, 'none'); else { g2NextTurn(s.g2); g2AfterTurn(s); } }
          else return false; break;
        case 'tb': {
          if (s.tbi >= QS.G1_TB.length) throw new Error('Đã dùng hết 3 câu dự phòng.');
          const pids = (a.pids || []).filter(id => players[id]);
          if (pids.length < 2) throw new Error('Chọn ít nhất 2 thí sinh.');
          s.tbp = pids; startQ(s, 'tb', s.tbi); s.tbi++; break;
        }
        case 'results': s.phase = 'res'; break;
        case 'adv': s.adv = (a.pids || []).filter(id => players[id]).slice(0, TOP); break;
        case 'g2start': {
          const adv = (s.adv && s.adv.length ? s.adv : topAdv(s, players)).filter(id => players[id]);
          const order = adv.slice().sort((x, y) => (players[x].khoi - players[y].khoi) || ((s.sc[y] || 0) - (s.sc[x] || 0)));
          s.g2 = { order, alive: Object.fromEntries(order.map(id => [id, true])), sc2: Object.fromEntries(order.map(id => [id, 0])), bellOut: {}, picks: Object.fromEntries(order.map(id => [id, 0])), qn: 0, bellWin: null, turn: 0, tiles: Array(9).fill('c'), asked: Array(9).fill(0), tbUsed: 0, tile: null, qset: null, qi: null, att: 0, res: null, winner: null, pause: 0 };
          s.phase = 'g2'; await store.run([['DEL', K.bell(s.gid)]]); break;
        }
        case 'img': if (a.id === 'custom') { s.img = 'custom'; s.imgAnswer = String(a.answer || '').slice(0, 120); } else if (QS.IMAGES.find(x => x.id === a.id)) s.img = a.id; break;
        case 'upload': {
          const d = String(a.data || ''); if (!/^data:image\/(jpeg|png|webp);base64,/.test(d) || d.length > 900000) throw new Error('Ảnh không hợp lệ hoặc quá lớn.');
          await store.run([['SET', K.imgc, d, 'EX', TTL * 4]]); s.img = 'custom'; s.imgAnswer = String(a.answer || '').slice(0, 120); s.imgv = rid(3); break;
        }
        case 'pick': {
          const g = s.g2; const k = +a.tile;
          if (s.phase !== 'g2') throw new Error('Chưa thể chọn ô lúc này.');
          if (!(k >= 0 && k < 9) || g.tiles[k] === 'o') throw new Error('Ô không hợp lệ.');
          g.picks = g.picks || {}; const cur = g.order[g.turn];
          if (!g2CanPick(g, cur) && !g2NextTurn(g)) { g2Finish(s, 'turns'); break; }
          const who = g.order[g.turn];
          g.qn = g.qn || 0; if (g.qn >= G2POOL.length) throw new Error('Đã dùng hết câu hỏi Trạm 2. Bấm "Kết thúc Trạm 2".');
          g.qset = 'g2'; g.qi = g.qn++; g.picks[who] = (g.picks[who] || 0) + 1;
          g.asked[k]++; g.tile = k; g.att++; g.res = null; g.pause = 0;
          s.phase = 'g2q'; s.qStart = now; s.deadline = now + QTIME; break;
        }
        case 'turn': { const j = s.g2.order.indexOf(a.pid); if (j >= 0 && g2CanPick(s.g2, a.pid)) s.g2.turn = j; else g2NextTurn(s.g2); break; }
        case 'bellok': case 'bellno': {
          const b = all.bell; if (!b) throw new Error('Không có ai bấm chuông.');
          const g = s.g2; await store.run([['DEL', K.bell(s.gid)]]);
          if (cmd === 'bellok') { // đoán đúng hình: +30, dừng trò chơi, tổng kết điểm
            g.sc2[b.pid] = (g.sc2[b.pid] || 0) + G2BELL; g.bellWin = b.pid; g.bellText = b.text;
            if (s.phase === 'g2q') { g.res = null; }
            g2Finish(s, 'bell'); break;
          }
          // Đoán sai: bị loại khỏi Trạm 2 (không trả lời, không chọn mảnh ghép, không bấm chuông nữa). Các bạn khác thi tiếp.
          g.bellOut = g.bellOut || {}; g.bellOut[b.pid] = true; g.alive[b.pid] = false; g.lastBellWrong = { pid: b.pid, text: b.text, t: now };
          if (!g2Alive(g).length) { g2Finish(s, 'none'); break; }
          if (s.phase === 'g2q') { s.deadline = now + (g.pause || 3000); g.pause = 0; }
          else if (s.phase === 'g2' && g.order[g.turn] === b.pid) { if (!g2NextTurn(g)) g2Finish(s, 'turns'); }
          break;
        }
        case 'aud': if (!s.g2 || s.phase === 'win') throw new Error('Chỉ dùng ở Trạm 2.'); s.g2.aud = !s.g2.aud; break;
        case 'audok': if (!s.g2) return false; s.g2.audWin = true; g2Finish(s, 'aud'); await store.run([['DEL', K.bell(s.gid)]]); break;
        case 'end': if (s.g2) { g2Finish(s, 'manual'); if (a.pid && s.g2.order.includes(a.pid)) s.g2.winner = a.pid; await store.run([['DEL', K.bell(s.gid)]]); } break;
        default: throw new Error('Lệnh không hợp lệ: ' + cmd);
      }
    });
  }

  async function customImage() { const r = await store.run([['GET', K.imgc]]); return r[0]; }
  function imageFile(id) {
    const im = QS.IMAGES.find(x => x.id === id); if (!im) return null; const f = path.basename(im.file);
    const cands = [path.join(__dirname, 'images', f), path.join(process.cwd(), 'core', 'images', f), path.join(__dirname, '..', '..', 'core', 'images', f), path.join('/var/task', 'core', 'images', f)];
    return cands.find(p => { try { return fs.existsSync(p); } catch (e) { return false; } }) || cands[0];
  }

  // ---------- định tuyến chung ----------
  async function handle(method, query, body, headers) {
    const key = headers['x-key'] || query.key || '';
    const isHost = key === hostKey();
    if (method === 'GET') {
      if (query.v === 'host') {
        if (!isHost) return [401, { error: 'Sai mật khẩu ban tổ chức.' }];
        if (hvCache && Date.now() - hvAt < 450) return [200, Object.assign({}, hvCache, { now: Date.now() })];
        const hv = await hostView(); hv.aud = await AUD.hostPart(); hvCache = hv; hvAt = Date.now(); return [200, hv];
      }
      if (query.v === 'aud') return [200, Object.assign(await AUD.pubView(), { now: Date.now() }), null, { 'Cache-Control': 'public, max-age=0, s-maxage=1, stale-while-revalidate=1', 'CDN-Cache-Control': 'max-age=1', 'Vercel-CDN-Cache-Control': 'max-age=1' }];
      if (query.v === 'player') return [200, await playerView(query.pid, query.tok)];
      if (query.v === 'img') {
        if (!isHost) return [401, { error: 'Sai mật khẩu.' }];
        if (query.id === 'custom') { const d = await customImage(); if (!d) return [404, { error: 'Chưa có ảnh.' }]; const m = d.match(/^data:(image\/\w+);base64,(.*)$/); return [200, Buffer.from(m[2], 'base64'), m[1]]; }
        return [404, { error: 'Ảnh có sẵn nằm ở /img/g2/.' }];
      }
      if (query.v === 'ping') return [200, { ok: true, now: Date.now() }];
      return [400, { error: 'Thiếu tham số.' }];
    }
    const b = body || {};
    switch (b.act) {
      case 'join': return [200, await join(b.name, b.lop, b.pid, b.tok)];
      case 'answer': return [200, await answer(b.pid, b.tok, b.c)];
      case 'star': return [200, await star(b.pid, b.tok)];
      case 'bell': return [200, await bell(b.pid, b.tok, b.text)];
      case 'host': {
        if (!isHost) return [401, { error: 'Sai mật khẩu ban tổ chức.' }];
        if (['aqs', 'aqsSample', 'aopen', 'aoff', 'atime', 'aexcl', 'astart', 'anext', 'areveal', 'aend', 'areset', 'areplay', 'aredo'].includes(b.cmd)) await AUD.host(b.cmd, b); else await host(b.cmd, b);
        hvCache = null; const hv = await hostView(); hv.aud = await AUD.hostPart(); return [200, hv];
      }
      case 'ajoin': return [200, await AUD.join(b.name, b.lop, b.pid, b.tok)];
      case 'aans': return [200, await AUD.answer(b.pid, b.tok, b.c)];
      case 'login': return isHost ? [200, { ok: true }] : [401, { error: 'Sai mật khẩu ban tổ chức.' }];
    }
    return [400, { error: 'Yêu cầu không hợp lệ.' }];
  }
  return { handle };
}

module.exports = { makeEngine };
