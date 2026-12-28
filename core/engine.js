// Bộ máy trò chơi Ngày hội HSSV 9/1 – dùng chung cho Vercel Function và máy chủ LAN (server.js)
// Bản quyền © Trường TH – THCS – THPT Ngô Thời Nhiệm. GV hướng dẫn: Võ Thành Tân. Thiết kế – vận hành: Vũ Nguyễn Tùng Lâm (11A4).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const QS = require('./questions');

const P = 'hssv9:';                // tiền tố khóa trong Redis
const QTIME = +process.env.HSSV_QTIME || 15000;               // 15 giây mỗi câu
const GRACE = 1200;                // chấp nhận đáp án trễ do mạng (ms)
const AUTO_GAP = +process.env.HSSV_GAP || 6000;             // tự sang câu sau khi công bố đáp án (ms)
const MAXP = 6;
const TOP = 4;
const TTL = 60 * 60 * 12;          // dữ liệu tự xóa sau 12 giờ

const rid = (n = 8) => crypto.randomBytes(n).toString('hex');
const J = (s, d = null) => { try { return s == null ? d : JSON.parse(s); } catch (e) { return d; } };
const hmap = (arr) => { const o = {}; if (Array.isArray(arr)) for (let i = 0; i < arr.length; i += 2) o[arr[i]] = arr[i + 1]; else if (arr && typeof arr === 'object') Object.assign(o, arr); return o; };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function hostKey() { return process.env.HSSV_KEY || '091950'; }

function freshState(keepPlayers) {
  return { gid: rid(6), ver: 0, phase: 'lobby', auto: true, set: 'main', qi: -1, qStart: 0, deadline: 0, revealAt: 0,
    sc: {}, last: {}, tbi: 0, tbp: [], adv: null, g2: null, img: 'tvon', keepPlayers: !!keepPlayers };
}

function qOf(set, i) {
  if (set === 'main') return QS.G1[i];
  if (set === 'tb') return QS.G1_TB[i];
  if (set === 'g2') return QS.G2[i];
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
      const d = ok ? (star ? 20 : 10) : -10;
      st.sc[id] = (st.sc[id] || 0) + d;
      st.streak[id] = ok ? (st.streak[id] || 0) + 1 : 0;
      st.last[id] = { d, star, c: a ? a.c : null, ok: !!ok, t: a ? a.t : null };
      if (ok && a.t < best) { best = a.t; st.fast = id; }
    }
    st.phase = 'rv'; st.revealAt = now;
  }
  // ---------- trò chơi 2 ----------
  function g2Alive(g) { return g.order.filter(id => g.alive[id]); }
  function g2NextTurn(g) {
    const n = g.order.length;
    for (let s = 1; s <= n; s++) { const j = (g.turn + s) % n; if (g.alive[g.order[j]]) { g.turn = j; return true; } }
    return false;
  }
  async function revealG2(st, now) {
    const g = st.g2; const { ans } = await loadAll(st);
    const cur = g.order[g.turn]; const q = qOf(g.qset, g.qi); const a = ans[cur];
    const ok = a && a.c === q.a;
    g.tiles[g.tile] = ok ? 'o' : 'x';
    if (!ok) g.alive[cur] = false;
    g.res = { pid: cur, ok: !!ok, c: a ? a.c : null };
    st.phase = 'g2rv'; st.revealAt = now;
  }

  async function tick(st, extra) {
    const now = Date.now();
    if (st.phase === 'q' && now >= st.deadline + GRACE) {
      return withLock(async s => { if (s.phase !== 'q' || Date.now() < s.deadline + GRACE) return false; await revealG1(s, Date.now()); }, false);
    }
    if (st.phase === 'rv' && st.auto && st.set === 'main' && now >= st.revealAt + AUTO_GAP) {
      return withLock(async s => { if (s.phase !== 'rv' || !s.auto || s.set !== 'main' || Date.now() < s.revealAt + AUTO_GAP) return false; nextG1(s); }, false);
    }
    if (st.phase === 'g2q' && !(extra && extra.bell) && !(st.g2 && st.g2.pause) && now >= st.deadline + GRACE) {
      return withLock(async s => { if (s.phase !== 'g2q' || s.g2.pause || Date.now() < s.deadline + GRACE) return false; await revealG2(s, Date.now()); }, false);
    }
    return null;
  }
  function startQ(s, set, qi) { s.phase = 'q'; s.set = set; s.qi = qi; s.qStart = Date.now(); s.deadline = s.qStart + QTIME; s.last = {}; }
  function nextG1(s) {
    if (s.set === 'main' && s.qi < QS.G1.length - 1) startQ(s, 'main', s.qi + 1);
    else s.phase = 'res';
  }

  // ---------- views ----------
  function pubPlayers(players) { return Object.entries(players).map(([id, p]) => ({ pid: id, name: p.name, lop: p.lop, khoi: p.khoi, t: p.t })).sort((a, b) => a.t - b.t); }

  async function hostView() {
    let st = await getState();
    let all = await loadAll(st);
    const t = await tick(st, all);
    if (t) { st = t; all = await loadAll(st); }
    const { players, ans, stars, bell } = all;
    const out = { now: Date.now(), st, players: pubPlayers(players), qtime: QTIME, total: QS.G1.length, tbTotal: QS.G1_TB.length };
    if (st.phase === 'q' || st.phase === 'rv') {
      const q = qOf(st.set, st.qi); out.q = q; out.answered = Object.keys(ans);
      const k = qkey(st); out.starNow = Object.keys(stars).filter(id => stars[id] === k);
    }
    out.starUsed = Object.keys(stars);
    if (st.phase === 'res' || st.phase === 'rv') { out.rank = ranking(st, players); out.tie = tieInfo(st, players); }
    if (st.phase === 'rv') { const dist = [0, 0, 0, 0, 0]; Object.values(st.last || {}).forEach(l => { dist[l.c == null ? 4 : l.c]++; }); out.dist = dist; }
    if (st.g2) {
      out.g2q = (st.phase === 'g2q' || st.phase === 'g2rv') ? qOf(st.g2.qset, st.g2.qi) : null;
      out.answered = Object.keys(ans);
      out.bell = bell;
      const im = QS.IMAGES.find(x => x.id === st.img);
      out.imgAnswer = im ? im.answer : (st.imgAnswer || '');
    }
    out.images = QS.IMAGES.map(x => ({ id: x.id, answer: x.answer }));
    out.counts = { g2: QS.G2.length, g2tb: QS.G2_TB.length };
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
    const out = { now: Date.now(), qtime: QTIME, phase: st.phase, me: { name: me.name, lop: me.lop, sc: st.sc[pid] || 0, rank, n: r.length, starUsed: !!stars[pid] }, nPlayers: r.length };
    if (st.phase === 'q' || st.phase === 'rv') {
      const q = qOf(st.set, st.qi);
      const inPlay = st.set === 'main' || st.tbp.includes(pid);
      out.q = { set: st.set, n: st.qi + 1, total: st.set === 'main' ? QS.G1.length : QS.G1_TB.length, o: q.o, text: q.q, deadline: st.deadline, inPlay };
      out.myAns = ans[pid] ? ans[pid].c : null;
      out.starHere = stars[pid] === qkey(st);
      if (st.phase === 'rv') { out.last = st.last[pid] || null; out.correct = q.a; }
    }
    if (st.phase === 'res') { out.tie = tieInfo(st, players); out.adv = st.adv; out.top = topAdv(st, players); }
    if (st.g2) {
      const g = st.g2; const fin = g.order.includes(pid);
      out.g2 = { fin, alive: !!g.alive[pid], isTurn: g.order[g.turn] === pid, winner: g.winner || null, bell: bell ? { mine: bell.pid === pid, name: players[bell.pid] ? players[bell.pid].name : '' } : null };
      if (st.phase === 'g2q' || st.phase === 'g2rv') {
        const q = qOf(g.qset, g.qi); out.q = { o: q.o, text: q.q, deadline: st.deadline, tile: g.tile + 1 };
        out.myAns = ans[pid] ? ans[pid].c : null;
        if (st.phase === 'g2rv') { out.g2.res = g.res; out.correct = q.a; }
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
    if (Object.keys(pm).length >= MAXP) throw new Error('Đã đủ 6 thí sinh.');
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
      if (st.g2.order[st.g2.turn] !== pid) throw new Error('Chưa đến lượt của bạn.');
      if (st.g2.pause) throw new Error('Đang tạm dừng vì có người rung chuông.');
    } else throw new Error('Hiện chưa có câu hỏi.');
    if (now > st.deadline + GRACE) throw new Error('Hết giờ!');
    const r = await store.run([['HSETNX', K.ans(st.gid, qkey(st)), pid, JSON.stringify({ c, t: now - st.qStart })], ['EXPIRE', K.ans(st.gid, qkey(st)), TTL]]);
    if (!r[0]) throw new Error('Bạn đã chọn đáp án cho câu này.');
    return { ok: true };
  }
  async function star(pid, tok) {
    await auth(pid, tok); const st = await getState(); const now = Date.now();
    if (st.phase !== 'q') throw new Error('Chỉ dùng ngôi sao khi câu hỏi đang chạy.');
    if (st.set === 'tb' && !st.tbp.includes(pid)) throw new Error('Bạn không tham gia câu dự phòng.');
    if (now > st.deadline) throw new Error('Hết giờ!');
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
      if (!g || !['g2', 'g2q', 'g2rv'].includes(s.phase)) { err = 'Chưa đến phần rung chuông vàng.'; return false; }
      if (!g.alive[pid]) { err = 'Bạn đã bị loại.'; return false; }
      const r = await store.run([['SET', K.bell(s.gid), JSON.stringify({ pid, text, t: Date.now() }), 'NX', 'EX', TTL]]);
      if (r[0] !== 'OK') { err = 'Đang có thí sinh khác rung chuông, chờ một chút.'; return false; }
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
        case 'intro': if (Object.keys(players).length < 1) throw new Error('Chưa có thí sinh.'); s.phase = 'intro'; s.introAt = now; break;
        case 'start': if (Object.keys(players).length < 1) throw new Error('Chưa có thí sinh.'); Object.keys(players).forEach(id => s.sc[id] = s.sc[id] || 0); startQ(s, 'main', 0); break;
        case 'goto': startQ(s, 'main', Math.max(0, Math.min(QS.G1.length - 1, +a.qi || 0))); break;
        case 'reveal':
          if (s.phase === 'q') await revealG1(s, now);
          else if (s.phase === 'g2q') { if (all.bell) throw new Error('Đang có rung chuông, xử lý trước.'); await revealG2(s, now); }
          else return false; break;
        case 'next':
          if (s.phase === 'rv') nextG1(s);
          else if (s.phase === 'g2rv') { s.g2.res = null; s.g2.tile = null; if (!g2Alive(s.g2).length) { s.phase = 'win'; s.g2.winner = null; } else { g2NextTurn(s.g2); s.phase = 'g2'; } }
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
          s.g2 = { order, alive: Object.fromEntries(order.map(id => [id, true])), turn: 0, tiles: Array(9).fill('c'), asked: Array(9).fill(0), tbUsed: 0, tile: null, qset: null, qi: null, att: 0, res: null, winner: null, pause: 0 };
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
          if (!g.asked[k]) { g.qset = 'g2'; g.qi = k; }
          else { if (g.tbUsed >= QS.G2_TB.length) throw new Error('Đã hết câu hỏi dự phòng cho ô này.'); g.qset = 'g2tb'; g.qi = g.tbUsed++; }
          g.asked[k]++; g.tile = k; g.att++; g.res = null; g.pause = 0;
          s.phase = 'g2q'; s.qStart = now; s.deadline = now + QTIME; break;
        }
        case 'turn': { const j = s.g2.order.indexOf(a.pid); if (j >= 0 && s.g2.alive[a.pid]) s.g2.turn = j; else g2NextTurn(s.g2); break; }
        case 'bellok': case 'bellno': {
          const b = all.bell; if (!b) throw new Error('Không có rung chuông nào.');
          const g = s.g2; await store.run([['DEL', K.bell(s.gid)]]);
          if (cmd === 'bellok') { g.winner = b.pid; g.tiles = g.tiles.map(() => 'o'); s.phase = 'win'; g.pause = 0; break; }
          g.alive[b.pid] = false;
          if (s.phase === 'g2q' && g.order[g.turn] === b.pid) { g.tiles[g.tile] = 'x'; g.res = { pid: b.pid, ok: false, bell: true }; s.phase = 'g2rv'; s.revealAt = now; g.pause = 0; }
          else if (s.phase === 'g2q') { s.deadline = now + (g.pause || 3000); g.pause = 0; }
          if (!g2Alive(g).length) { s.phase = 'win'; g.winner = null; }
          else if (s.phase === 'g2' && !g.alive[g.order[g.turn]]) g2NextTurn(g);
          break;
        }
        case 'aud': if (!s.g2 || s.phase === 'win') throw new Error('Chỉ dùng trong Rung chuông vàng.'); s.g2.aud = !s.g2.aud; break;
        case 'audok': if (!s.g2) return false; s.g2.aud = false; s.g2.audWin = true; s.g2.winner = null; s.g2.tiles = s.g2.tiles.map(() => 'o'); s.phase = 'win'; s.g2.pause = 0; await store.run([['DEL', K.bell(s.gid)]]); break;
        case 'end': if (s.g2) { s.g2.winner = a.pid && players[a.pid] ? a.pid : null; s.g2.tiles = s.g2.tiles.map(() => 'o'); s.phase = 'win'; } break;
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
      if (query.v === 'host') { if (!isHost) return [401, { error: 'Sai mật khẩu ban tổ chức.' }]; return [200, await hostView()]; }
      if (query.v === 'player') return [200, await playerView(query.pid, query.tok)];
      if (query.v === 'img') {
        if (!isHost) return [401, { error: 'Sai mật khẩu.' }];
        if (query.id === 'custom') { const d = await customImage(); if (!d) return [404, { error: 'Chưa có ảnh.' }]; const m = d.match(/^data:(image\/\w+);base64,(.*)$/); return [200, Buffer.from(m[2], 'base64'), m[1]]; }
        const f = imageFile(query.id); if (!f || !fs.existsSync(f)) return [404, { error: 'Không thấy ảnh.' }];
        return [200, fs.readFileSync(f), 'image/jpeg'];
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
      case 'host': if (!isHost) return [401, { error: 'Sai mật khẩu ban tổ chức.' }]; await host(b.cmd, b); return [200, await hostView()];
      case 'login': return isHost ? [200, { ok: true }] : [401, { error: 'Sai mật khẩu ban tổ chức.' }];
    }
    return [400, { error: 'Yêu cầu không hợp lệ.' }];
  }
  return { handle };
}

module.exports = { makeEngine };
