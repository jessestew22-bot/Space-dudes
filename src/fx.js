// ---------- FX: particles, shockwaves, camera, hero rig, ambience ----------
const rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, f) => a + (b - a) * f, pickOf = a => a[(Math.random() * a.length) | 0];
const cam = { x: 0, y: 0, tr: 0, zoom: 1, tz: 1, kx: 0, ky: 0, look: 0, lookY: 0 };
let parts = [], waves = [], rips = [], ghosts = [], pops = [], hitstop = 0, flashA = 0, flashC = [1, 1, 1], aberr = 0, slowmo = 0;
const COLS = { mag: [1, .32, .84], cyan: [.25, .9, 1], lime: [.65, 1, .2], amber: [1, .66, .18], red: [1, .2, .25], white: [1, 1, 1], pink: [1, .45, .8], ice: [.6, .92, 1], violet: [.72, .4, 1], heal: [1, .35, .65], gold: [1, .78, .25] };
const PMAX = 1400;
// kind: 0 glow, 1 disc, 2 ring, 3 beam/spark, 5 star, 6 box. cover 0 = additive light, 1 = solid
function part(o) { if (parts.length < PMAX) { o.max = o.life; o.vx = o.vx || 0; o.vy = o.vy || 0; o.rot = o.rot || 0; o.kind = o.kind || 0; parts.push(o); } return o; }
function sparks(x, y, n, col, o = {}) { for (let i = 0; i < n; i++) { const a = o.ang == null ? rand(0, 6.283) : o.ang + rand(-1, 1) * (o.spread == null ? .6 : o.spread), v = rand(o.min || .6, o.max || 3.4); part({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(10, o.life || 26), col, s: rand(.7, 1.3) * (o.s || 1), kind: 3, drag: .9, grav: o.grav == null ? .06 : o.grav, str: 2.4, a: 1.4 }); } }
function embers(x, y, n, col, o = {}) { for (let i = 0; i < n; i++) { const a = o.ang == null ? rand(0, 6.283) : o.ang + rand(-1, 1) * (o.spread || .6), v = rand(o.min || .2, o.max || 2); part({ x: x + rand(-1, 1) * (o.r || 1), y: y + rand(-1, 1) * (o.r || 1), vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(18, o.life || 46), col, s: rand(1, 2.4) * (o.s || 1), drag: .94, grav: o.grav || 0, a: o.a || 1 }); } }
function smoke(x, y, n, col, o = {}) { for (let i = 0; i < n; i++) part({ x: x + rand(-1, 1) * (o.r || 3), y: y + rand(-1, 1) * (o.r || 3), vx: rand(-.4, .4) * (o.v || 1) + (o.vx || 0), vy: rand(-.5, .1) * (o.v || 1) + (o.vy || 0), life: rand(22, o.life || 48), col, s: rand(2.4, 5) * (o.s || 1), grow: .09, kind: 0, cover: o.cover == null ? .75 : o.cover, a: o.a || .34, drag: .95 }); }
function debris(x, y, n, col, o = {}) { for (let i = 0; i < n; i++) { const a = rand(0, 6.283), v = rand(.8, o.max || 3.6); part({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.2, life: rand(34, 70), col: col.map(c => c * rand(.6, 1.15)), s: rand(.8, 2.4) * (o.s || 1), kind: 6, cover: 1, grav: .17, rot: rand(0, 6), vr: rand(-.3, .3), solid: true, a: 1 }); } }
function ring(x, y, r, col, o = {}) { part({ x, y, life: o.life || 18, col, s: o.s0 || 3, grow: (r - (o.s0 || 3)) / (o.life || 18), kind: 2, a: o.a || .9 }); }
function glow(x, y, r, col, life = 8, a = 1) { part({ x, y, life, col, s: r, kind: 0, a }); }
function wave(x, y, k = 1, sp = 5) { waves.push({ x, y, k, r: 4, sp }); if (waves.length > 4) waves.shift(); }
function ripple(x, y, a) { rips.push({ x, y, a, t: 0 }); if (rips.length > 8) rips.shift(); }
const trauma = v => { cam.tr = Math.min(1, Math.max(cam.tr, v)); };
const stop = n => { hitstop = Math.max(hitstop, n); };
function flash(c, a) { flashC = c; flashA = Math.max(flashA, a); }
function boomFx(x, y, k, col = COLS.amber) { ring(x, y, 34 * k, col, { life: 22 }); wave(x, y, .8 * k, 4 + k); glow(x, y, 46 * k, [1, .9, .75], 9, 1.4); sparks(x, y, 22 * k, col, { max: 5 * k, life: 34 }); embers(x, y, 16 * k, col, { max: 2.6 * k, life: 60 }); smoke(x, y, 9 * k, [.16, .12, .15], { r: 9 * k, life: 70, s: 1.8 }); trauma(.35 + .22 * k); }
function pop(x, y, text, col) { pops.push({ x, y, text, col, life: 44 }); }
function stepFx() {
  let n = 0; for (const p of parts) { p.x += p.vx; p.y += p.vy; if (p.grav) p.vy += p.grav; if (p.drag) { p.vx *= p.drag; p.vy *= p.drag; } if (p.grow) p.s += p.grow; if (p.vr) p.rot += p.vr; if (p.wob) p.x += Math.sin(p.life * .07 + p.wob) * .22; if (p.solid && p.vy > 0 && isSolid(tileAt(p.x / TS | 0, p.y / TS | 0))) { p.vy *= -.42; p.vx *= .7; p.vr *= .6; p.y -= 1.5; } if (--p.life > 0) parts[n++] = p; } parts.length = n;
  for (const w of waves) { w.r += w.sp; w.k *= .93; } waves = waves.filter(w => w.k > .03); for (const q of rips) { q.t += 1 / 60; q.a *= .982; } rips = rips.filter(q => q.a > .02); for (const g of ghosts) g.life--; ghosts = ghosts.filter(g => g.life > 0);
  if (flashA > 0) flashA = Math.max(0, flashA - .045); aberr *= .9; cam.tr = Math.max(0, cam.tr - .022);
}
function drawParts(front) { for (const p of parts) { if (p.x < cam.x - 60 || p.x > cam.x + VW + 60 || p.y < cam.y - 60 || p.y > cam.y + VH + 60) continue; const f = p.life / p.max, fade = p.fin ? Math.min(f * 3, (1 - f) * 5, 1) : Math.min(1, f * 1.8), a = p.a * fade; if (p.kind === 3) { const v = Math.hypot(p.vx, p.vy), L = Math.max(1, v * p.str); R.part(p.x, p.y, L, p.s * .62, Math.atan2(p.vy, p.vx), p.col[0], p.col[1], p.col[2], a, 3, 0); } else { const s = p.s * (p.kind === 6 ? .55 : 1); R.part(p.x, p.y, s, s, p.rot, p.col[0], p.col[1], p.col[2], a, p.kind, p.cover || 0); } } }

// ---- hero rig: every pose is computed, nothing is a canned frame ---------------------------------
// o: face, ph (run phase), run (0..1), vy, ground, aim (-1 up, 0 side, 1 down), lean, sq (squash), dash, gun, flash, a, tint, k (scale), charge, idle
const O = { rot: 0, sx: 1, sy: 1, a: 1, tint: null, em: 1, flash: 0, lit: 1, skew: 0 };
function drawHero(who, x, y, o) {
  const f = o.face || 1, k = (o.k || 1) * .84, sq = o.sq || 0, KX = k * (1 + sq * .55), KY = k * (1 - sq), t = o.t == null ? T : o.t, lean = (o.lean || 0) * f, run = o.run || 0, ph = o.ph || 0, gr = o.ground !== false;
  const bob = gr ? Math.abs(Math.sin(ph)) * 1.1 * run + Math.sin(t * 2.6 + (o.seed || 0)) * .28 * (1 - run) : 0, hy = -7.9 + bob, cl = Math.cos(lean), sl = Math.sin(lean);
  O.a = o.a == null ? 1 : o.a; O.tint = o.tint || null; O.em = o.em == null ? 1 : o.em; O.flash = o.flash || 0; O.lit = 1; O.skew = 0;
  const S = (n, lx, ly, rot, body = true) => { if (body) { const dx = lx, dy = ly - hy; lx = dx * cl - dy * sl * f; ly = hy + dy * cl + dx * sl * f; rot += lean * f; } O.rot = rot * f; O.sx = f * KX; O.sy = KY; R.sprite(SPR[n], x + f * lx * KX, y + ly * KY, O); };
  const arm = (sxx, syy, a, n = 'arm_' + who) => S(n, sxx, syy, a);
  const leg = (off, p0, dim) => {
    let th, kn; if (!gr) { const u = clamp((o.vy || 0) / 5, -1, 1); th = off > 0 ? -1.0 + u * .55 : .25 - u * .3; kn = off > 0 ? 1.15 - u * .4 : .75 + u * .2; if (o.dash) { th = off > 0 ? .75 : 1.05; kn = .35; } } else { const s = Math.sin(p0); th = -s * .82 * run + (1 - run) * (off > 0 ? -.07 : .07); kn = run * (Math.max(0, Math.cos(p0)) * 1.25 + .12) + (1 - run) * .04; if (o.dash) { th = off > 0 ? .7 : 1; kn = .4; } }
    const X = off * 1.25, Y = hy + .4; if (dim) O.tint = o.tint || [.72, .72, .8]; S('thigh_' + who, X, Y, th, false); S('shin_' + who, X - Math.sin(th) * 3.2, Y + Math.cos(th) * 3.2, th + kn, false); if (dim) O.tint = o.tint || null; };
  const sw = Math.sin(ph) * .85 * run, aim = o.aim || 0, ga = o.gunA != null ? o.gunA : aim < 0 ? -Math.PI / 2 : aim > 0 ? Math.PI / 2 : Math.sin(t * 2.2) * .02 * (1 - run);
  O.tint = o.tint || [.75, .75, .82]; arm(-1, hy - 5.6, o.arms === 'up' ? 2.7 + Math.sin(t * 9) * .3 : gr ? sw + .1 : -.9); O.tint = o.tint || null;
  S('pack_' + who, -1.6, hy - 1.2, 0); leg(-1, ph + Math.PI, true); leg(1, ph, false); S('torso_' + who, 0, hy, 0); S('head_' + who, .5, hy - 10.2 + (gr ? Math.sin(ph * 2) * .25 * run : 0), (aim < 0 ? -.28 : aim > 0 ? .22 : 0) + (o.nod || 0));
  if (o.gun !== false) { const rc = o.recoil || 0, sx0 = 1, sy0 = hy - 5.2, d = 5.4 - rc * 2.4, cx = Math.cos(ga), cy = Math.sin(ga); S('gun', sx0 + cx * d, sy0 + cy * d, ga); arm(sx0, sy0, ga - Math.PI / 2); } else if (o.arms === 'up') arm(1.4, hy - 5.6, -2.7 - Math.sin(t * 9 + 1) * .3); else if (o.katana) { const a = -.7 + Math.sin(t * 5) * 1.2, cx = Math.cos(a), cy = Math.sin(a); S('katana', 1 + cx * 6, hy - 5.2 + cy * 6, a); arm(1, hy - 5.2, a - Math.PI / 2); } else arm(1, hy - 5.4, gr ? -sw * .9 - .1 : -1.2);
  O.flash = 0; O.a = 1; O.tint = null;
}
// ---- ambience: each zone breathes ------------------------------------------------------------------
function ambient(z) {
  const X = () => cam.x + rand(-20, VW + 20), Y = () => cam.y + rand(-20, VH + 20), dens = VW * VH / 70000, every = n => frame % Math.max(1, Math.round(n / dens)) === 0;
  const free = (x, y) => sdfAt(x, y) > 3;
  if (z === 'surface') { if (every(9)) { const x = X(), y = Y(); if (free(x, y)) part({ x, y, vx: rand(-.35, -.1), vy: rand(-.08, .08), life: 200, col: pickOf([[1, .7, .85], [.4, 1, .85]]), s: rand(.7, 1.5), a: .55, fin: 1, wob: rand(1, 9) }); } }
  else if (z === 'caves') { if (every(6)) { const x = X(), y = Y(); if (free(x, y)) part({ x, y, vx: rand(-.1, .1), vy: rand(-.22, -.04), life: rand(120, 240), col: [.3, .95, 1], s: rand(.8, 2), a: .6, fin: 1, wob: rand(1, 9) }); } if (every(70)) drip(X(), Y(), COLS.cyan); }
  else if (z === 'crystal') { if (every(5)) { const x = X(), y = Y(); part({ x, y, life: rand(26, 60), col: pickOf([[1, .7, 1], [.75, .6, 1], [1, 1, 1]]), s: rand(2, 5), kind: 5, a: .75, fin: 1, rot: 0 }); } }
  else if (z === 'acid') { if (every(6)) { const x = X(), y = Y(); if (free(x, y)) part({ x, y, vx: rand(-.08, .08), vy: rand(-.4, -.12), life: rand(90, 170), col: [.7, 1, .2], s: rand(.7, 1.8), a: .5, fin: 1, wob: rand(1, 9) }); } if (every(45)) drip(X(), Y(), COLS.lime); }
  else if (z === 'frost') { const out = cam.y < 26 * TS; for (let i = 0; i < (out ? 2 : 1); i++) if (out || every(5)) { const x = X() + 40, y = out ? cam.y - 6 + rand(0, VH) * (Math.random() < .5 ? 0 : 1) : Y(); if (free(x, y)) part({ x, y, vx: out ? rand(-1.6, -.6) : rand(-.12, .12), vy: out ? rand(.5, 1.3) : rand(.05, .2), life: 170, col: [.85, .96, 1], s: rand(.6, 1.7), a: out ? .8 : .4, kind: 1, fin: 1, wob: rand(1, 9) }); } }
  else if (z === 'mall') { if (every(8)) { const x = X(), y = Y(); if (free(x, y)) part({ x, y, vx: rand(-.06, .06), vy: rand(-.05, .08), life: 220, col: pickOf([[1, .4, .8], [.4, .9, 1], [1, .9, .7]]), s: rand(.6, 1.3), a: .42, fin: 1, wob: rand(1, 9) }); } if (every(150)) { const d = decor.filter(q => q.k === 'lamp' && Math.abs(q.x - cam.x - VW / 2) < VW / 2 && Math.abs(q.y - cam.y - VH / 2) < VH / 2)[0]; if (d) sparks(d.x, d.y + 12, 8, COLS.amber, { ang: 1.57, spread: .9 }); } }
  else { if (every(4)) { const x = X(), y = Y(); if (free(x, y)) part({ x, y, vx: rand(-.25, .25), vy: rand(-.8, -.2), life: rand(60, 130), col: [1, rand(.3, .6), .15], s: rand(.6, 1.6), a: .75, fin: 1, wob: rand(1, 9) }); } }
}
function drip(x, y, col) { if (sdfAt(x, y) < 4) return; for (let i = 0; i < 20; i++) { if (sdfAt(x, y - i * 6) < 3) { part({ x, y: y - i * 6 + 3, vy: .2, life: 90, col, s: 1.2, grav: .12, a: .9 }); return; } } }
// ---- camera -------------------------------------------------------------------------------------------
let baseW = 320, baseH = 180;
function camLimits() { return [MW * TS - VW, MH * TS - VH]; }
function snapCam() { VW = baseW * cam.zoom; VH = baseH * cam.zoom; const [mx, my] = camLimits(); cam.x = clamp(P.x + 5 - VW / 2, 0, mx); cam.y = clamp(P.y + 7 - VH / 2, 0, my); cam.look = 0; cam.lookY = 0; }
function stepCam() {
  cam.zoom += (cam.tz - cam.zoom) * .04; VW = baseW * cam.zoom; VH = baseH * cam.zoom;
  cam.look += (P.face * 30 + clamp(P.vx, -3, 3) * 9 - cam.look) * .035; const wantY = P.onGround ? (input.down && !input.left && !input.right && P.idle > 25 ? 46 : input.up && P.idle > 25 ? -46 : 0) : clamp(P.vy * 9, -10, 40); cam.lookY += (wantY - cam.lookY) * .06;
  let tx = P.x + 5 - VW / 2 + cam.look, ty = P.y + 7 - VH / 2 - VH * .03 + cam.lookY; const [mx, my] = camLimits();
  if (boss && boss.ar) { const a = boss.ar, ax0 = a.x0 * TS - 16, ax1 = (a.x1 + 1) * TS + 16, ay1 = (a.y1 + 1) * TS + 26, ay0 = a.y0 * TS - 14; const bx = clamp(boss.x, ax0, ax1), mid = clamp((P.x + bx) / 2, P.x - VW * .3, P.x + VW * .3) - VW / 2; tx = ax1 - ax0 < VW ? (ax0 + ax1 - VW) / 2 : clamp(mid, ax0, ax1 - VW); ty = ay1 - ay0 < VH ? ay1 - VH + Math.max(0, (VH - (ay1 - ay0)) * .35) : clamp(ty, ay0, ay1 - VH); }
  tx = clamp(tx, 0, mx); ty = clamp(ty, 0, my); cam.x += (tx - cam.x) * .11; cam.y += (ty - cam.y) * (P.onGround || Math.abs(ty - cam.y) > VH * .3 ? .11 : .075);
  const s = cam.tr * cam.tr * 13; cam.kx = (Math.sin(frame * 1.31) + Math.sin(frame * 2.17)) * .5 * s; cam.ky = (Math.sin(frame * 1.73 + 2) + Math.sin(frame * 2.51)) * .5 * s;
}
