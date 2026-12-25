// SuperChess: доска W x 8 (по умолчанию 10: две боковые «траншеи» + a..h)
const E = (() => {
  let W = 10, OFF = 1;
  const setWidth = w => { W = w; OFF = (w - 8) / 2; };
  const color = p => (p === p.toUpperCase() ? 'w' : 'b');
  const other = c => (c === 'w' ? 'b' : 'w');
  const KN = [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
  const DIAG = [[1,1],[1,-1],[-1,1],[-1,-1]], ORTH = [[1,0],[-1,0],[0,1],[0,-1]];
  const inside = (x, y) => x >= 0 && x < W && y >= 0 && y < 8;

  function initial() {
    const b = Array(W * 8).fill(null);
    [...'rnbqkbnr'].forEach((p, i) => {
      b[i + OFF] = p; b[W + i + OFF] = 'p';
      b[6 * W + i + OFF] = 'P'; b[7 * W + i + OFF] = p.toUpperCase();
    });
    return { b, turn: 'w', castle: 'KQkq', ep: -1, needles: [], stun: { w: -1, b: -1 }, half: 0 };
  }

  function attacked(s, sq, by) {
    const x = sq % W, y = Math.floor(sq / W), own = p => by === 'w' ? p : p.toLowerCase();
    const at = (dx, dy) => inside(x + dx, y + dy) ? s.b[(y + dy) * W + x + dx] : null;
    const py = by === 'w' ? 1 : -1;
    if (at(1, py) === own('P') || at(-1, py) === own('P')) return true;
    for (const [dx, dy] of KN) if (at(dx, dy) === own('N')) return true;
    for (const [dx, dy] of [...DIAG, ...ORTH]) if (at(dx, dy) === own('K')) return true;
    for (const [dirs, t] of [[DIAG, 'B'], [ORTH, 'R']]) for (const [dx, dy] of dirs) {
      for (let i = 1; inside(x + dx * i, y + dy * i); i++) {
        const p = at(dx * i, dy * i);
        if (p) { if (p === own(t) || p === own('Q')) return true; break; }
      }
    }
    return false;
  }
  const inCheck = (s, c = s.turn) => attacked(s, s.b.indexOf(c === 'w' ? 'K' : 'k'), other(c));

  function pseudo(s) {
    const out = [], c = s.turn;
    const add = (from, to, extra) => out.push({ from, to, ...extra });
    for (let from = 0; from < s.b.length; from++) {
      const p = s.b[from];
      if (!p || color(p) !== c) continue;
      const x = from % W, y = Math.floor(from / W), t = p.toUpperCase();
      if (t === 'P') {
        const d = c === 'w' ? -1 : 1, last = c === 'w' ? 0 : 7, start = c === 'w' ? 6 : 1;
        const push = (to, extra) => {
          if (Math.floor(to / W) === last) for (const promo of 'QRBN') add(from, to, { ...extra, promo });
          else add(from, to, extra);
        };
        if (inside(x, y + d) && !s.b[from + d * W]) {
          push(from + d * W);
          if (y === start && !s.b[from + 2 * d * W]) add(from, from + 2 * d * W, { double: true });
        }
        for (const dx of [-1, 1]) {
          if (!inside(x + dx, y + d)) continue;
          const to = from + d * W + dx;
          if (s.b[to] && color(s.b[to]) !== c) push(to);
          else if (to === s.ep) add(from, to, { ep: true });
        }
        continue;
      }
      const dirs = t === 'N' ? KN : t === 'B' ? DIAG : t === 'R' ? ORTH : [...DIAG, ...ORTH];
      const slide = t === 'B' || t === 'R' || t === 'Q';
      for (const [dx, dy] of dirs) {
        for (let i = 1; inside(x + dx * i, y + dy * i); i++) {
          const to = (y + dy * i) * W + x + dx * i, q = s.b[to];
          if (!q || color(q) !== c) add(from, to);
          if (q || !slide) break;
        }
      }
      if (t === 'K') {
        const row = (c === 'w' ? 7 : 0) * W + OFF, o = other(c);
        const rook = c === 'w' ? 'R' : 'r';
        const free = (...f) => f.every(i => !s.b[row + i]);
        const safe = (...f) => f.every(i => !attacked(s, row + i, o));
        if (from === row + 4) {
          if (s.castle.includes(c === 'w' ? 'K' : 'k') && s.b[row + 7] === rook && free(5, 6) && safe(4, 5, 6))
            add(from, row + 6, { castle: [row + 7, row + 5] });
          if (s.castle.includes(c === 'w' ? 'Q' : 'q') && s.b[row] === rook && free(1, 2, 3) && safe(4, 3, 2))
            add(from, row + 2, { castle: [row, row + 3] });
        }
      }
    }
    return out;
  }

  function apply(s, m) {
    const b = s.b.slice(), c = s.turn, p = b[m.from];
    const captured = m.ep ? b[m.to + (c === 'w' ? W : -W)] : b[m.to];
    b[m.to] = m.promo ? (c === 'w' ? m.promo : m.promo.toLowerCase()) : p;
    b[m.from] = null;
    if (m.ep) b[m.to + (c === 'w' ? W : -W)] = null;
    if (m.castle) { b[m.castle[1]] = b[m.castle[0]]; b[m.castle[0]] = null; }
    let castle = s.castle;
    const drop = ch => { castle = castle.replace(ch, ''); };
    if (p === 'K') { drop('K'); drop('Q'); }
    if (p === 'k') { drop('k'); drop('q'); }
    for (const [sq, ch] of [[7*W+OFF+7,'K'], [7*W+OFF,'Q'], [OFF+7,'k'], [OFF,'q']])
      if (m.from === sq || m.to === sq) drop(ch);
    // укол использованной иглой: фигура пропускает следующий свой ход
    const stun = { ...s.stun, [c]: -1 };
    let needles = s.needles;
    if (needles.includes(m.to) && p.toUpperCase() !== 'K') {
      stun[c] = m.to;
      needles = needles.filter(n => n !== m.to);
    }
    return { b, turn: other(c), castle, needles, stun,
      ep: m.double ? (m.from + m.to) / 2 : -1,
      half: captured || p.toUpperCase() === 'P' ? 0 : s.half + 1 };
  }

  function moves(s) {
    const legal = pseudo(s).filter(m => !inCheck(apply(s, m), s.turn));
    const awake = legal.filter(m => m.from !== s.stun[s.turn]);
    return awake.length ? awake : legal; // если ходить больше нечем, игла не держит
  }

  const VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
  function evaluate(s) {
    let v = 0;
    for (let i = 0; i < s.b.length; i++) {
      const p = s.b[i];
      if (!p) continue;
      const c = color(p), t = p.toUpperCase(), x = i % W, y = Math.floor(i / W);
      const centre = 8 - Math.abs(x - (W - 1) / 2) - Math.abs(y - 3.5);
      let k = VAL[t] + (t === 'K' ? -3 * centre : 4 * centre);
      if (t === 'P') k += 7 * (c === 'w' ? 6 - y : y - 1);
      if (s.stun[c] === i) k -= 40;
      v += c === 'w' ? k : -k;
    }
    return s.turn === 'w' ? v : -v;
  }
  const gain = (s, m) => (s.b[m.to] ? 10 * VAL[s.b[m.to].toUpperCase()] - VAL[s.b[m.from].toUpperCase()] / 10 : 0)
    + (m.promo ? VAL[m.promo] : 0) + (m.ep ? 1000 : 0);
  const ordered = (s, list) => list.sort((a, b) => gain(s, b) - gain(s, a));

  function quiet(s, alpha, beta, d) {
    const stand = evaluate(s);
    if (stand >= beta || d === 0) return stand;
    alpha = Math.max(alpha, stand);
    for (const m of ordered(s, pseudo(s).filter(m => s.b[m.to] && m.from !== s.stun[s.turn]))) {
      const n = apply(s, m);
      if (inCheck(n, s.turn)) continue;
      const v = -quiet(n, -beta, -alpha, d - 1);
      if (v >= beta) return v;
      alpha = Math.max(alpha, v);
    }
    return alpha;
  }
  function search(s, depth, alpha, beta) {
    const list = moves(s);
    if (!list.length) return inCheck(s) ? -100000 - depth : 0;
    if (depth === 0) return quiet(s, alpha, beta, 4);
    for (const m of ordered(s, list)) {
      const v = -search(apply(s, m), depth - 1, -beta, -alpha);
      if (v >= beta) return v;
      alpha = Math.max(alpha, v);
    }
    return alpha;
  }
  // точная оценка каждого хода, лучшие первыми
  const analyse = (s, depth) => ordered(s, moves(s))
    .map(move => ({ move, score: -search(apply(s, move), depth - 1, -Infinity, Infinity) }))
    .sort((a, b) => b.score - a.score);
  function best(s, depth) {
    let pick = null, alpha = -Infinity;
    for (const m of ordered(s, moves(s))) {
      const v = -search(apply(s, m), depth - 1, -Infinity, -alpha);
      if (v > alpha) { alpha = v; pick = m; }
    }
    return pick;
  }
  return { setWidth, get W() { return W; }, initial, moves, apply, inCheck, analyse, best, color };
})();
if (typeof module !== 'undefined') module.exports = E;
