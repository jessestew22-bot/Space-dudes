// ---------- WORLD: grid, zones, distance field, material maps, pools, scenery ----------
const MW = MAP.rows[0].length, MH = MAP.rows.length;
let grid = [];
const spawns = [], items = [], npcs = {}, boxes = [], bossAt = {};
let shipPos = null, wreckPos = null, capturedPos = null, podPos = null, shopPos = null;
const tileAt = (tx, ty) => (tx < 0 || tx >= MW || ty >= MH) ? '#' : (ty < 0 ? '.' : grid[ty][tx]);
function resetGrid() { grid = MAP.rows.map(r => r.split('')); }
function parseMap() {
  resetGrid(); let nC = 0;
  for (const [t, x, y] of MAP.ents) {
    const px = x * TS + 8, foot = (y + 1) * TS;
    if (t === 'S') shipPos = { x: x * TS, y: foot }; else if (t === 'W') wreckPos = { x: px, y: foot };
    else if (t === 'R' || t === 'E' || t === 'T') npcs[{ R: 'richie', E: 'eli', T: 'bigt' }[t]] = { x: px, y: foot };
    else if (t === 'P') capturedPos = { x: px, y: foot }; else if (t === 'Z') podPos = { x: px, y: foot }; else if (t === 'Q') shopPos = { x: px, y: foot };
    else if (t === 'b') boxes.push({ id: `b${x}_${y}`, x: px, y: foot, zone: zoneAt(x, y) });
    else if ('123K'.includes(t)) bossAt[t] = { x: px, y: foot };
    else if ('FHVC'.includes(t)) items.push({ type: t, id: `${t}${x}_${y}`, x: px, y: y * TS + 8, n: t === 'C' ? nC++ : 0 });
    else spawns.push({ type: t, x: x * TS, y: y * TS });
  }
}
// zones ------------------------------------------------------------------------------------
const zoneAt = (x, y) => {
  if (x <= 9 && y >= 20) return 'shaft';
  if (y <= 22 && x <= 91) return 'surface';
  if (y <= 66) return x <= 91 || (x <= 100 && y >= 42 && (y <= 47 || y >= 59)) ? 'caves' : x <= 160 ? 'crystal' : 'frost';
  if (y >= 103 && x < 148) return 'hive';
  return x >= 170 || (y >= 102 && x >= 157) || y >= 107 ? 'mall' : 'acid';
};
const ZI = { surface: 0, caves: 1, crystal: 2, acid: 3, frost: 4, mall: 5, hive: 6, shaft: 7 };
const ZP = {
  surface: { rock: [.33, .17, .37], acc: [.22, 1, .78], amb: [.62, .40, .60], moss: 1, name: 'CRASH SITE', sub: 'population: you', dark: 1, grade: [1.04, .98, 1.03], map: '#ff6fae' },
  caves: { rock: [.17, .26, .44], acc: [.16, .9, 1], amb: [.15, .23, .36], moss: .95, name: 'GLOWWORM CAVES', sub: 'something ate the floor', dark: 1, grade: [.96, 1.02, 1.08], map: '#39c6ff' },
  crystal: { rock: [.28, .16, .44], acc: [1, .4, .92], amb: [.24, .15, .38], moss: .35, name: 'CRYSTAL CAVERNS', sub: 'look, don\'t lick', dark: 1, grade: [1.03, .97, 1.08], map: '#d06bff' },
  acid: { rock: [.18, .30, .21], acc: [.7, 1, .18], amb: [.17, .27, .13], moss: .85, name: 'ACID DEPTHS', sub: 'no swimming. seriously', dark: 1, grade: [1, 1.05, .94], map: '#a6ff3a' },
  frost: { rock: [.2, .34, .52], acc: [.55, .9, 1], amb: [.32, .44, .62], moss: 0, name: 'FROSTBITE RIDGE', sub: 'should\'ve packed sleeves', dark: 1, grade: [.95, 1.01, 1.09], map: '#b9f0ff' },
  mall: { rock: [.25, .24, .36], acc: [1, .28, .74], amb: [.27, .23, .40], moss: 0, name: 'THREE MOONS MALL', sub: 'closed since 2087', dark: 1, grade: [1.02, .98, 1.06], map: '#ff4fd8' },
  hive: { rock: [.38, .1, .16], acc: [1, .42, .14], amb: [.32, .13, .16], moss: .25, name: 'THE HIVE', sub: 'it knows you\'re here', dark: 1, grade: [1.08, .96, .96], map: '#ff4a5e' },
  shaft: { rock: [.3, .2, .2], acc: [1, .6, .2], amb: [.24, .17, .14], moss: .1, name: 'THE EXPRESS SHAFT', sub: 'going up', dark: 1, grade: [1.06, .98, .92], map: '#ffb03a' },
};
// distance field: 4 texels per tile, signed, in pixels -----------------------------------------
const SDN = 4, SDW = MW * SDN, SDH = MH * SDN;
const sdSolid = ch => ch !== '.' && ch !== '=' && ch !== '~' && ch !== '^' && ch !== '|' && ch !== 'B';
function edt(mask, w, h, want) { // squared distance (texels) to the nearest cell whose mask === want
  const INF = 1e9, d = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < w * h; i++) d[i] = mask[i] === want ? 0 : INF;
  const pass = (len, get, set) => {
    for (let q = 0; q < len; q++) f[q] = get(q); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const r = v[k]; set(q, Math.min(INF, (q - r) * (q - r) + f[r])); }
  };
  for (let x = 0; x < w; x++) pass(h, q => d[q * w + x], (q, val) => { d[q * w + x] = val; });
  for (let y = 0; y < h; y++) pass(w, q => d[y * w + q], (q, val) => { d[y * w + q] = val; });
  return d;
}
function sdfWindow(tx0, ty0, tw, th) {
  const w = tw * SDN, h = th * SDN, m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = sdSolid(tileAt(tx0 + (x / SDN | 0), ty0 + (y / SDN | 0))) ? 1 : 0;
  const toS = edt(m, w, h, 1), toA = edt(m, w, h, 0), CELL = TS / SDN; let o = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) o[i] = Math.max(-64, Math.min(64, m[i] ? -(Math.sqrt(toA[i]) - 0.5) * CELL : (Math.sqrt(toS[i]) - 0.5) * CELL));
  const b = new Float32Array(w * h); // soften corners so the rock reads as rock, not tiles
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = i => Math.max(0, Math.min(w - 1, i)), Y = i => Math.max(0, Math.min(h - 1, i)) * w; b[y * w + x] = (o[Y(y) + x] * 4 + (o[Y(y) + X(x - 1)] + o[Y(y) + X(x + 1)] + o[Y(y - 1) + x] + o[Y(y + 1) + x]) * 2 + o[Y(y - 1) + X(x - 1)] + o[Y(y - 1) + X(x + 1)] + o[Y(y + 1) + X(x - 1)] + o[Y(y + 1) + X(x + 1)]) / 16; }
  return { d: b, w, h };
}
function buildWorldTex() {
  const s = sdfWindow(0, 0, MW, MH); WORLD_SDF = s.d;
  const mk = fn => { const a = new Float32Array(MW * MH * 4); for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) a.set(fn(x, y, zoneAt(x, y)), (y * MW + x) * 4); return blurMap(blurMap(a)); };
  R.world(MW * TS, MH * TS, s.d, SDW, SDH, [
    mk((x, y, z) => [...ZP[z].rock, 1]), mk((x, y, z) => [...ZP[z].acc, ZP[z].moss]), mk((x, y, z) => [...ZP[z].amb, z === 'crystal' ? 1 : 0]),
    mk((x, y, z) => [z === 'frost' ? .95 : 0, z === 'mall' ? 1 : 0, z === 'hive' ? 1 : 0, (z === 'surface' && y < 22) || (z === 'frost' && y < 28) || (x > 88 && x < 106 && y < 15) ? 1 : 0]),
  ].map(d => ({ w: MW, h: MH, d })));
}
let WORLD_SDF = null;
function blurMap(a) { const o = new Uint8Array(MW * MH * 4), f = a instanceof Uint8Array ? 1 : 255; const K = 1; for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) for (let c = 0; c < 4; c++) { let s = 0, n = 0; for (let j = -K; j <= K; j++) for (let i = -K; i <= K; i++) { const X = Math.max(0, Math.min(MW - 1, x + i)), Y = Math.max(0, Math.min(MH - 1, y + j)); s += a[(Y * MW + X) * 4 + c]; n++; } o[(y * MW + x) * 4 + c] = Math.min(255, s / n * f); } return o; }
function patchWorld(tx, ty) { // after a tile changes
  const M = 7, x0 = Math.max(0, tx - M), y0 = Math.max(0, ty - M), x1 = Math.min(MW, tx + M + 1), y1 = Math.min(MH, ty + M + 1), s = sdfWindow(x0, y0, x1 - x0, y1 - y0), I = 3;
  const ax = Math.max(0, tx - I), ay = Math.max(0, ty - I), bx = Math.min(MW, tx + I + 1), by = Math.min(MH, ty + I + 1), w = (bx - ax) * SDN, h = (by - ay) * SDN, o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = s.d[(y + (ay - y0) * SDN) * s.w + x + (ax - x0) * SDN]; o[y * w + x] = v; WORLD_SDF[(ay * SDN + y) * SDW + ax * SDN + x] = v; }
  R.patchSdf(ax * SDN, ay * SDN, w, h, o);
}
const sdfAt = (x, y) => { const X = Math.max(0, Math.min(SDW - 1, x / TS * SDN | 0)), Y = Math.max(0, Math.min(SDH - 1, y / TS * SDN | 0)); return WORLD_SDF[Y * SDW + X]; };
// acid pools: merge '~' runs into rectangles
const pools = [];
function buildPools() {
  pools.length = 0; const seen = new Set();
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    if (grid[y][x] !== '~' || seen.has(x + ',' + y)) continue;
    const kind = i => { const c = grid[y - 1][i]; return c === '~' ? 1 : isSolid(c) ? 2 : 0; }, k = kind(x); // 0 open surface, 1 continues a pool above, 2 roofed
    let x1 = x; while (grid[y][x1 + 1] === '~' && kind(x1 + 1) === k) x1++; let y1 = y; while (grid[y1 + 1] && grid[y1 + 1].slice(x, x1 + 1).every(c => c === '~')) y1++;
    for (let j = y; j <= y1; j++) for (let i = x; i <= x1; i++) seen.add(i + ',' + j);
    let top = y; while (tileAt(x, top - 1) === '~') top--;
    pools.push({ x0: x * TS, x1: (x1 + 1) * TS, y0: (k === 2 ? y - 1.6 : top) * TS - 2, y1: (y1 + 1) * TS + 4, col: [.42, .9, .12], open: k === 0 });
  }
}
// scenery ------------------------------------------------------------------------------------
const hash = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const decor = [], bgArt = [], fgArt = [], blocks = [], plats = [], spikes = [];
const DEC = {
  surface: { floor: ['frond', 'frond', 'fern', 'bulb', 'rockA'], ceil: [], fd: .3 }, caves: { floor: ['shroomA', 'shroomB', 'shroomC', 'fern', 'rockA', 'shroomA'], ceil: ['worm', 'worm', 'stalac', 'vine'], fd: .3, cd: .3 },
  crystal: { floor: ['crysA', 'crysB', 'crysC', 'crysB', 'rockA'], ceil: ['crysD', 'stalac', 'crysD'], fd: .28, cd: .2 }, acid: { floor: ['pod', 'shroomD', 'pod', 'bones', 'fern'], ceil: ['drip', 'vine', 'stalac', 'vine'], fd: .26, cd: .3 },
  frost: { floor: ['iceA', 'iceB', 'snowTree', 'iceA'], ceil: ['icicle', 'icicle', 'stalac'], fd: .2, cd: .34 }, mall: { floor: ['planter', 'bench', 'bin', 'sign'], ceil: ['lamp', 'cable', 'lamp'], fd: .1, cd: .13 },
  hive: { floor: ['egg', 'eggB', 'egg', 'spine', 'bones'], ceil: ['tendril', 'sac', 'tendril'], fd: .28, cd: .3 }, shaft: { floor: [], ceil: ['cable'], fd: 0, cd: .2 },
};
function buildDecor() {
  decor.length = bgArt.length = fgArt.length = blocks.length = plats.length = spikes.length = 0;
  const flat = (x, y) => tileAt(x, y) === '#' || tileAt(x, y) === 'i', busy = new Set(); for (const [t, x, y] of MAP.ents) if (/[A-Zb123]/.test(t)) for (let i = -2; i <= 2; i++) busy.add((x + i) + ',' + y); for (let i = 0; i < 10; i++) busy.add((30 + i) + ',19');
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const ch = tileAt(x, y), z = zoneAt(x, y), r = hash(x * 3 + 1, y * 5 + 2), r2 = hash(x * 7 + 3, y * 11 + 5), D = DEC[z];
    if ('XxDG|o'.includes(ch)) blocks.push({ x, y, ch });
    if (ch === '=' && tileAt(x - 1, y) !== '=') { let n = 1; while (tileAt(x + n, y) === '=') n++; plats.push({ x: x * TS, y: y * TS, n, z }); }
    if (ch === '^') spikes.push({ x: x * TS, y: y * TS, z, r });
    if (ch !== '.' || busy.has(x + ',' + y)) continue;
    if (flat(x, y + 1) && r < D.fd && D.floor.length) { const k = D.floor[(r2 * D.floor.length) | 0]; decor.push({ k, x: x * TS + 3 + r / D.fd * 10, y: (y + 1) * TS + 1, s: .75 + r2 * .55, f: r2 > .5 ? 1 : -1, p: r * 40, z }); }
    if (flat(x, y - 1) && y > 1 && 1 - r < (D.cd || 0) && D.ceil.length) { const k = D.ceil[(r2 * D.ceil.length) | 0]; decor.push({ k, x: x * TS + 8, y: y * TS - 2, s: .7 + r2 * .7, f: r2 > .5 ? 1 : -1, p: r * 40, z, ceil: 1 }); }
  }
  // parallax silhouettes in front of the camera
  for (let i = 0; i < 420; i++) { const x = hash(i, 901) * MW * TS, y = hash(i, 902) * MH * TS, z = zoneAt(x / TS | 0, y / TS | 0); const pick = { surface: 'frond', caves: 'vine', crystal: 'crysC', acid: 'vine', frost: 'icicle', mall: 'cable', hive: 'tendril', shaft: 'cable' }[z]; if (Math.abs(sdfAt(x, y)) < 30) fgArt.push({ k: pick, x, y, s: 2.2 + hash(i, 903) * 2, f: i & 1 ? 1 : -1, ceil: pick !== 'frond' && pick !== 'crysC' }); }
}
