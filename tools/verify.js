// Proves the world is beatable with the real physics: node tools/verify.js
// Floods the map with human-ish moves for every power set, checks gates hold, and hunts for softlocks.
const { newBody, stepPlayer } = require('../src/phys.js');
const map = require('./map.js');
const DIRS = [-1, 1];
function macros(ab) {
  const m = [];
  for (const d of DIRS) { m.push({ d, n: 9 }); m.push({ d, n: 26 }); if (ab.dash) m.push({ d, dash: 1, n: 24 }); }
  m.push({ d: 0, drop: 1, n: 60 });
  for (const d of [-1, 0, 1]) for (const hold of [5, 22]) for (const late of d ? [0, 14] : [0]) {
    m.push({ d, j: hold, late, n: 130 });
    if (ab.dj) for (const at of [16, 26, 38]) for (const d2 of d ? [d, -d] : [-1, 0, 1]) m.push({ d, j: hold, late, at, d2, n: 160 });
    if (ab.dash && d) { m.push({ d, j: hold, late, n: 130, dashAt: 14 }); if (ab.dj) for (const at of [16, 30]) m.push({ d, j: hold, late, at, d2: d, n: 160, dashAt: at + 16 }); }
  }
  return m;
}
const SWIM = []; for (const d of [-1, 0, 1]) for (const up of [0, 12, 36]) for (const d2 of up === 36 && d ? [d, 0] : [d]) SWIM.push({ d, up, d2 });
function explore(starts, ab, opt) {
  const { rows } = map, W = map.W, H = map.H;
  const flat = rows.map(r => r.split('').map(ch => ch === 'x' ? '.' : ch === 'X' && ab.charge ? '.' : ch === 'D' && opt.D ? '.' : ch === 'G' && opt.G ? '.' : ch));
  const tile = (x, y) => (x < 0 || x >= W || y >= H) ? '#' : y < 0 ? '.' : flat[y][x];
  const nodes = new Map(), q = [], cells = new Set(), M = macros(ab);
  const key = p => p.liquid ? `L${p.x >> 3},${p.y >> 3}` : `${p.x >> 2},${Math.round(p.y)}`;
  const add = (p, from, mv) => { const k = key(p); let n = nodes.get(k); if (!n) { n = { from: from && from.k, mv, k, x: p.x, y: p.y, liquid: p.liquid, under: p.under, into: [] }; nodes.set(k, n); q.push(n); } if (from) n.into.push(from.k); return n; };
  const run = (n, fn, frames) => {
    const p = newBody(n.x, n.y); p.under = n.under; p.onGround = !n.liquid; p.liquid = n.liquid; p.canDouble = true; p.coyote = 7;
    let prevJ = 0, left = false;
    for (let f = 0; f < frames; f++) {
      const I = fn(f); I.jumpP = I.jump && !prevJ; prevJ = I.jump;
      stepPlayer(p, I, ab, tile);
      if (p.spike || (p.liquid && !ab.suit) || p.y > H * 16) return null;
      cells.add(((p.x + 5) >> 4) + ',' + ((p.y + 7) >> 4));
      if (!p.onGround) left = true;
      if (!n.liquid && p.liquid) return p;
      if (n.liquid && p.liquid && f >= 25) return p;
      if (p.onGround && left && f > 3 && !p.dashT) return p;
    }
    return p.onGround || p.liquid ? p : null;
  };
  starts.forEach(([x, y]) => add({ ...newBody(x * 16 + 3, y * 16 + 2), under: tile(x, y + 1) }));
  let head = 0; while (opt.goal ? head < q.length : q.length) {
    const n = opt.goal ? q[head++] : q.pop(); if (opt.goal && Math.abs(n.x + 5 - opt.goal[0] * 16 - 8) < (opt.rx || 20) && Math.abs(n.y + 7 - opt.goal[1] * 16 - 8) < 20) { const path = []; for (let c = n; c.from; c = nodes.get(c.from)) path.unshift({ mv: c.mv, x: c.x, y: c.y }); return { path, nodes }; }
    const go = (fn, k, mv) => { const p = run(n, fn, k); if (p) add(p, n, mv); };
    if (n.liquid) for (const s of SWIM) go(f => { const d = f < 30 ? s.d2 : s.d; return { left: d < 0, right: d > 0, up: 0, down: 0, jump: s.up && f % s.up < s.up / 2 ? 1 : 0 }; }, 120, { swim: s });
    else for (const m of M) go(f => {
      const d = m.at != null && f >= m.at ? m.d2 : (f >= (m.late || 0) ? m.d : 0);
      return { left: d < 0, right: d > 0, down: m.drop ? 1 : 0, jump: (m.drop && f === 1) || (m.j && f < m.j) || (m.at != null && f >= m.at && f < m.at + 22) ? 1 : 0, dashP: (m.dash && f === 1) || f === m.dashAt };
    }, m.n, { m });
  }
  return { nodes, cells };
}
module.exports = { explore, map };
if (require.main !== module) return;
const at = t => map.ents.filter(e => e[0] === t).map(e => [e[1], e[2]]);
const near = (c, [x, y], r = 1) => { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (c.has((x + dx) + ',' + (y + dy))) return true; return false; };
let bad = 0;
const say = (ok, msg) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
const F = at('F'), H = at('H'), C = at('C'), ship = at('S')[0];
const nm = { R: at('R')[0], E: at('E')[0], T: at('T')[0], Q: at('Q')[0], Z: at('Z')[0], K: at('K')[0], P: at('P')[0], V: at('V')[0], b1: at('1')[0], b2: at('2')[0], b3: at('3')[0] };
F.forEach((p, i) => nm['F' + (i + 1)] = p); H.forEach((p, i) => nm['H' + (i + 1)] = p); C.forEach((p, i) => nm['C' + (i + 1)] = p);
const stages = [
  ['start', {}, {}, [ship], ['b1', 'R', 'V'], ['E', 'T', 'F1', 'F2', 'H1', 'H2', 'Q'], ['R']],
  ['+boots', { dj: 1 }, {}, [ship, nm.R], ['F1', 'E', 'H1', 'H2', 'H3', 'C1', 'C2'], ['F2', 'T', 'Q', 'b2'], ['E']],
  ['+charge', { dj: 1, charge: 1 }, {}, [ship, nm.E], ['b2', 'F2', 'T', 'C3', 'C4'], ['Q', 'Z', 'F3'], ['T']],
  ['+suit', { dj: 1, charge: 1, suit: 1 }, {}, [ship, nm.T], ['Q', 'Z', 'H4', 'H6', 'C5'], ['F3', 'H5', 'b3', 'K'], ['Z']],
  ['+dash', { dj: 1, charge: 1, suit: 1, dash: 1 }, {}, [ship, nm.Z], ['b3', 'F3', 'H5', 'C6'], ['K'], ['F3']],
  ['hive open', { dj: 1, charge: 1, suit: 1, dash: 1 }, { D: 1 }, [ship, nm.F3], ['K', 'P', 'C7'], [], ['P']],
  ['escape', { dj: 1, charge: 1, suit: 1, dash: 1 }, { D: 1, G: 1 }, [nm.P], ['shipTop'], [], ['shipTop']],
];
nm.shipTop = ship;
// run one stage per process so the whole proof finishes fast
if (process.argv[2] == null) {
  const { spawn } = require('child_process'); let left = stages.length;
  stages.forEach((_, i) => { let out = ''; const c = spawn(process.execPath, [__filename, i]); c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d); c.on('close', code => { process.stdout.write(out); if (code) process.exitCode = 1; if (!--left) console.log(process.exitCode ? 'PROBLEMS FOUND' : 'WORLD IS BEATABLE'); }); });
} else for (const [name, ab, opt, starts, must, mustNot, goals] of [stages[+process.argv[2]]]) {
  const t0 = Date.now(), r = explore(starts, ab, opt);
  must.forEach(k => { if (!nm[k]) return say(false, `${name}: ${k} missing`); say(near(r.cells, nm[k]), `${name}: can reach ${k} @${nm[k]}`); });
  mustNot.forEach(k => say(!near(r.cells, nm[k], 0), `${name}: gated from ${k}`));
  // softlocks: every node must still lead to a goal
  const good = new Set(), st = [];
  for (const n of r.nodes.values()) for (const k of goals) if (Math.abs((n.x + 5) / 16 - nm[k][0] - 0.5) < 2 && Math.abs((n.y + 7) / 16 - nm[k][1] - 0.5) < 2.5) { good.add(n.k); st.push(n); }
  while (st.length) { const n = st.pop(); for (const k of n.into) if (!good.has(k)) { good.add(k); st.push(r.nodes.get(k)); } }
  const stuck = [...r.nodes.values()].filter(n => !good.has(n.k)), spots = new Set(stuck.map(n => `${n.x >> 6 << 2},${n.y >> 6 << 2}`));
  say(stuck.length === 0, `${name}: no softlocks (${r.nodes.size} spots, ${Date.now() - t0} ms)` + (stuck.length ? ` STUCK near ${[...spots].slice(0, 12).join(' | ')}` : ''));
}
if (bad) process.exitCode = 1;
