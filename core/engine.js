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
    sc: {}, tbsc: {}, last: {}, tbi: 0, tbp: [], adv: null, g2: null, img: 'tvon', keepPlayers: !!keepPlayers };
}

const G2POOL = QS.G2.concat(QS.G2_TB);   // Trạm 2 lấy câu lần lượt theo thứ tự
const G2PICKS = 2;                        // mỗi thí sinh 2 lượt chọn mảnh ghép
const G2BELL = 30;                        // đoán đúng hình +30
const G2TILES = 15;                       // hình chia 15 mảnh ghép (5 x 3)
const G2BELLWIN = 5000;                   // sau khi kỹ thuật hiện chuông: 5 giây để bấm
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

// Xếp hạng Trạm 1: điểm chính, bằng điểm thì xét điểm phụ của câu dự phòng (tbsc), rồi thứ tự vào phòng.
// Điểm phụ chỉ dùng để tách các bạn đang bằng điểm, không cộng vào điểm chính (tránh vượt qua bạn không tham gia câu dự phòng).
function ranking(st, players) {
  const ids = Object.keys(players); const tb = st.tbsc || {};
  return ids.map(id => ({ pid: id, sc: st.sc[id] || 0, tb: tb[id] || 0 })).sort((a, b) => (b.sc - a.sc) || (b.tb - a.tb) || (players[a.pid].t - players[b.pid].t));
}
function tieInfo(st, players) {
  const r = ranking(st, players);
  if (r.length <= TOP) return null;
  const k4 = r[TOP - 1], k5 = r[TOP];
  if (k5.sc !== k4.sc || k5.tb !== k4.tb) return null;
  const pids = r.filter(x => x.sc === k4.sc && x.tb === k4.tb).map(x => x.pid);
  const safe = r.filter(x => x.sc > k4.sc || (x.sc === k4.sc && x.tb > k4.tb)).length;
  return { score: k4.sc, tb: k4.tb, pids, need: TOP - safe };
}
function topAdv(st, players) { return ranking(st, players).slice(0, TOP).map(x => x.pid); }

function makeEngine(store) {
  const AUD = makeAudience(store);
  let hvCache = null, hvAt = 0;
  const K = {
    st: P + 'st', lock: P + 'lock', pl: P + 'pl',
    ans: (gid, k) => `${P}a:${gid}:${k}`, star: (gid) => `${P}s:${gid}`, bell: (gid) => `${P}b:${gid}`, imgc: P + 'imgc', av: P + 'av',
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
      if (st.set === 'tb') { st.tbsc = st.tbsc || {}; st.tbsc[id] = (st.tbsc[id] || 0) + d; } // câu dự phòng: cộng điểm phụ
      else st.sc[id] = (st.sc[id] || 0) + d;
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
    if (g.tiles.every(t => t === 'o') || !g.order.some(id => g2CanPick(g, id))) { s.phase = 'g2wait'; return; } // hết lượt: chờ kỹ thuật hiện chuông
    if (!g2CanPick(g, g.order[g.turn])) g2NextTurn(g);
    s.phase = 'g2';
  }
  async function revealG2(st, now) {
    const g = st.g2; const { ans } = await loadAll(st);
    const cur = g.order[g.turn]; const q = qOf(g.qset, g.qi); const a = ans[cur];
    const ok = g.alive[cur] && a && a.c === q.a;
    g.tiles[g.tile] = 'o'; // đúng hay sai đều mở mảnh ghép (chỉ khác điểm)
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
  function startQ(s, set, qi, noStar) { const now = Date.now(); s.phase = 'q'; s.set = set; s.qi = qi; s.starEnd = noStar ? now : now + STARTIME; s.qStart = s.starEnd; s.deadline = s.qStart + QTIME; s.last = {}; }
  // Hết ngôi sao: tất cả thí sinh của câu (hoặc nhóm câu dự phòng) đã dùng ngôi sao thì bỏ qua thời gian chọn sao
  const starsDone = (s, all, set) => { const ids = set === 'tb' ? (s.tbp || []) : Object.keys(all.players); return ids.length > 0 && ids.every(id => all.stars[id]); };
  function nextG1(s, all) {
    if (s.set === 'main' && s.qi < QS.G1.length - 1) startQ(s, 'main', s.qi + 1, all && starsDone(s, all, 'main'));
    else s.phase = 'res';
  }

  // ---------- views ----------
  function pubPlayers(players) { return Object.entries(players).map(([id, p]) => ({ pid: id, name: p.name, lop: p.lop, khoi: p.khoi, t: p.t, av: p.av || 0 })).sort((a, b) => (a.khoi - b.khoi) || (a.t - b.t)); }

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
    out.counts = { g2: G2POOL.length, g2tb: 0, g2used: st.g2 ? (st.g2.qn || 0) : 0, picks: G2PICKS, bell: G2BELL, tiles: G2TILES, bellwin: G2BELLWIN };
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
    const out = { now: Date.now(), qtime: QTIME, startime: STARTIME, phase: st.phase, me: { av: me.av || 0, pid, name: me.name, lop: me.lop, khoi: me.khoi, sc: st.sc[pid] || 0, rank, n: r.length, starUsed: !!stars[pid] }, nPlayers: r.length };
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
      out.g2 = { fin, alive: !!g.alive[pid], elim: fin && !g.alive[pid], picksLeft: fin ? Math.max(0, G2PICKS - ((g.picks || {})[pid] || 0)) : 0, bellWin: g.bellWin || null, canBell: fin && !!g.alive[pid] && !(g.bellOut || {})[pid] && st.phase === 'g2bell' && !bell && Date.now() <= g.bellEnd + 300, bellStart: g.bellStart || 0, bellEnd: g.bellEnd || 0, bellRound: g.bellRound || 0,
        tiles: g.tiles, img: fin ? (QS.IMAGES.find(x => x.id === st.img) ? QS.IMAGES.find(x => x.id === st.img).file : '/api?v=img&id=custom&r=' + (st.imgv || '') + '&pid=' + pid + '&tok=' + tok) : null, sc2: (g.sc2 || {})[pid] || 0, isTurn: g.order[g.turn] === pid, winner: g.winner || null, bell: bell ? { mine: bell.pid === pid, name: players[bell.pid] ? players[bell.pid].name : '', text: bell.pid === pid ? bell.text : '' } : null };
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
  // Ảnh đại diện: thí sinh tự chụp khi vào phòng (ảnh vuông nhỏ, JPEG). Lưu cùng thời hạn với danh sách thí sinh.
  async function avatar(pid, tok, data) {
    await auth(pid, tok); const d = String(data || '');
    if (!/^data:image\/(jpeg|webp|png);base64,/.test(d) || d.length > 160000) throw new Error('Ảnh không hợp lệ hoặc quá lớn.');
    const r = await store.run([['HGET', K.pl, pid]]); const p = J(r[0]); if (!p) throw new Error('Không tìm thấy thí sinh.');
    p.av = Date.now();
    await store.run([['HSET', K.av, pid, d], ['EXPIRE', K.av, TTL], ['HSET', K.pl, pid, JSON.stringify(p)]]);
    return { ok: true, av: p.av };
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
    if (st.set === 'tb') throw new Error('Câu hỏi dự phòng không dùng ngôi sao hy vọng.');
    if (st.starEnd ? now > st.starEnd + 600 : now > st.deadline) throw new Error('Đã hết thời gian chọn ngôi sao. Ngôi sao chỉ bật được trước khi hiện đáp án.');
    const r = await store.run([['HSETNX', K.star(st.gid), pid, qkey(st)], ['EXPIRE', K.star(st.gid), TTL]]);
    if (!r[0]) throw new Error('Bạn đã dùng ngôi sao hy vọng rồi.');
    return { ok: true };
  }
  // Bấm chuông: chỉ khi kỹ thuật đã hiện chuông (phase g2bell), trong 5 giây; ai bấm trước giành quyền trả lời
  async function bell(pid, tok) {
    await auth(pid, tok); let err = null, out = null;
    await withLock(async s => {
      const g = s.g2; const now = Date.now();
      if (!g || s.phase !== 'g2bell') { err = 'Chưa đến lúc bấm chuông. Chờ kỹ thuật hiện chuông.'; return false; }
      if (!g.order.includes(pid)) { err = 'Bạn không thi Trạm 2.'; return false; }
      if ((g.bellOut && g.bellOut[pid]) || !g.alive[pid]) { err = 'Em đã bị loại khỏi Trạm 2.'; return false; }
      if (now < g.bellStart - 150) { err = 'Chờ chuông sáng lên rồi mới bấm!'; return false; }
      if (now > g.bellEnd + 300) { err = 'Đã hết 5 giây bấm chuông.'; return false; }
      const r = await store.run([['SET', K.bell(s.gid), JSON.stringify({ pid, text: '', t: now - g.bellStart }), 'NX', 'EX', TTL]]);
      if (r[0] !== 'OK') { err = 'Bạn đã chậm hơn một chút!'; return false; }
      out = { ok: true, t: now - g.bellStart }; return false;
    });
    if (err) throw new Error(err);
    return out;
  }
  // Người giành quyền nhập đáp án đoán hình (không bắt buộc: có thể trả lời miệng)
  async function bellAns(pid, tok, text) {
    await auth(pid, tok); text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    const st = await getState(); if (st.phase !== 'g2bell') throw new Error('Chưa đến lúc đoán hình.');
    const r = await store.run([['GET', K.bell(st.gid)]]); const b = J(r[0]);
    if (!b || b.pid !== pid) throw new Error('Bạn chưa giành được quyền trả lời.');
    b.text = text; await store.run([['SET', K.bell(st.gid), JSON.stringify(b), 'EX', TTL]]);
    return { ok: true };
  }


  // ---------- lệnh của ban tổ chức ----------
  async function host(cmd, a) {
    if (cmd === 'reset' || cmd === 'resetAll') {
      return withLock(async s => {
        const keep = cmd === 'reset';
        const n = freshState(keep); Object.keys(s).forEach(k => delete s[k]); Object.assign(s, n);
        if (!keep) await store.run([['DEL', K.pl], ['DEL', K.av]]);
        await store.run([['DEL', K.bell(n.gid)]]);
      });
    }
    return withLock(async s => {
      const all = await loadAll(s); const players = all.players; const now = Date.now();
      switch (cmd) {
        case 'kick': if (a.pid) await store.run([['HDEL', K.pl, a.pid], ['HDEL', K.av, a.pid]]); delete s.sc[a.pid]; break;
        case 'auto': s.auto = !s.auto; break;
        case 'opts': if (s.phase !== 'q' || !s.starEnd || now >= s.starEnd) return false; s.starEnd = now; s.qStart = now; s.deadline = now + QTIME; break;
        case 'board': s.board = a.on === undefined ? !s.board : !!a.on; break;
        case 'music': s.music = s.music === false; break;
        case 'intro': if (Object.keys(players).length < 1) throw new Error('Chưa có thí sinh.'); s.phase = 'intro'; s.introAt = now; break;
        case 'start': if (Object.keys(players).length < 1) throw new Error('Chưa có thí sinh.'); Object.keys(players).forEach(id => s.sc[id] = s.sc[id] || 0); startQ(s, 'main', 0); break;
        case 'goto': startQ(s, 'main', Math.max(0, Math.min(QS.G1.length - 1, +a.qi || 0)), starsDone(s, all, 'main')); break;
        case 'reveal':
          if (s.phase === 'q') await revealG1(s, now);
          else if (s.phase === 'g2q') { if (all.bell) throw new Error('Đang có người bấm chuông, xử lý trước.'); await revealG2(s, now); }
          else return false; break;
        case 'next':
          if (s.phase === 'rv') nextG1(s, all);
          else if (s.phase === 'g2rv') { s.g2.res = null; s.g2.tile = null; if (!g2Alive(s.g2).length) g2Finish(s, 'none'); else { g2NextTurn(s.g2); g2AfterTurn(s); } }
          else return false; break;
        case 'tb': {
          if (s.tbi >= QS.G1_TB.length) throw new Error('Đã dùng hết 3 câu dự phòng.');
          const pids = (a.pids || []).filter(id => players[id]);
          if (pids.length < 2) throw new Error('Chọn ít nhất 2 thí sinh.');
          s.tbp = pids; startQ(s, 'tb', s.tbi, true); s.tbi++; break; // câu dự phòng: không có thời gian chọn ngôi sao
        }
        case 'results': s.phase = 'res'; break;
        case 'adv': s.adv = (a.pids || []).filter(id => players[id]).slice(0, TOP); break;
        case 'g2start': {
          const adv = (s.adv && s.adv.length ? s.adv : topAdv(s, players)).filter(id => players[id]);
          const order = adv.slice().sort((x, y) => (players[x].khoi - players[y].khoi) || ((s.sc[y] || 0) - (s.sc[x] || 0)));
          s.g2 = { order, alive: Object.fromEntries(order.map(id => [id, true])), sc2: Object.fromEntries(order.map(id => [id, 0])), bellOut: {}, picks: Object.fromEntries(order.map(id => [id, 0])), qn: 0, bellWin: null, turn: 0, tiles: Array(G2TILES).fill('c'), asked: Array(G2TILES).fill(0), tbUsed: 0, tile: null, qset: null, qi: null, att: 0, res: null, winner: null, pause: 0 };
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
          if (!(k >= 0 && k < G2TILES) || g.tiles[k] === 'o') throw new Error('Ô không hợp lệ.');
          g.picks = g.picks || {}; const cur = g.order[g.turn];
          if (!g2CanPick(g, cur) && !g2NextTurn(g)) { s.phase = 'g2wait'; break; }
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
            g2Finish(s, 'bell'); break;
          }
          // Đoán sai: bị loại khỏi Trạm 2 (không trả lời, không chọn mảnh ghép, không bấm chuông nữa). Các bạn khác thi tiếp.
          g.bellOut = g.bellOut || {}; g.bellOut[b.pid] = true; g.alive[b.pid] = false; g.lastBellWrong = { pid: b.pid, text: b.text, t: now };
          if (!g2Alive(g).length) { g2Finish(s, 'none'); break; }
          s.phase = 'g2wait'; // kỹ thuật có thể hiện chuông lần nữa cho các bạn còn lại
          break;
        }
        case 'bellopen': { // kỹ thuật hiện chuông cho các bạn còn quyền: đếm 1 → 5 giây
          const g = s.g2; if (!g || !['g2wait', 'g2bell', 'g2'].includes(s.phase)) throw new Error('Chỉ hiện chuông sau khi các bạn đã chơi hết lượt.');
          if (all.bell) throw new Error('Đang có thí sinh giành quyền trả lời, xác nhận Đúng/Sai trước.');
          if (!g2Alive(g).length) throw new Error('Không còn thí sinh nào được đoán hình.');
          s.phase = 'g2bell'; g.bellStart = now + 1500; g.bellEnd = g.bellStart + G2BELLWIN; g.bellRound = (g.bellRound || 0) + 1; g.res = null; g.tile = null;
          await store.run([['DEL', K.bell(s.gid)]]); break;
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
      if (query.v === 'av') { // ảnh đại diện (công khai theo mã thí sinh ngẫu nhiên)
        const r = await store.run([['HGET', K.av, String(query.pid || '')]]); const d = r[0];
        if (!d) return [404, { error: 'Chưa có ảnh.' }];
        const m = d.match(/^data:(image\/\w+);base64,(.*)$/); return [200, Buffer.from(m[2], 'base64'), m[1], { 'Cache-Control': 'public, max-age=86400, immutable' }];
      }
      if (query.v === 'img') {
        if (!isHost) { // thí sinh Trạm 2 được xem hình (đã che bằng mảnh ghép trên điện thoại)
          let okp = false; try { await auth(query.pid, query.tok); const st = await getState(); okp = !!(st.g2 && st.g2.order.includes(query.pid)); } catch (e) { okp = false; }
          if (!okp) return [401, { error: 'Sai mật khẩu.' }];
        }
        if (query.id === 'custom') { const d = await customImage(); if (!d) return [404, { error: 'Chưa có ảnh.' }]; const m = d.match(/^data:(image\/\w+);base64,(.*)$/); return [200, Buffer.from(m[2], 'base64'), m[1]]; }
        return [404, { error: 'Ảnh có sẵn nằm ở /img/g2/.' }];
      }
      if (query.v === 'ping') return [200, { ok: true, now: Date.now() }];
      return [400, { error: 'Thiếu tham số.' }];
    }
    const b = body || {};
    switch (b.act) {
      case 'join': return [200, await join(b.name, b.lop, b.pid, b.tok)];
      case 'avatar': return [200, await avatar(b.pid, b.tok, b.data)];
      case 'answer': return [200, await answer(b.pid, b.tok, b.c)];
      case 'star': return [200, await star(b.pid, b.tok)];
      case 'bell': return [200, await bell(b.pid, b.tok)];
      case 'bellans': return [200, await bellAns(b.pid, b.tok, b.text)];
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
