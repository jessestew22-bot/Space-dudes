// ---------- ENEMIES ----------
// each: hp, box, contact damage, colour, shinies; think(e) runs at 60 Hz; art(e) draws
const EN = {
  c: { hp: 3, w: 14, h: 10, dmg: 10, col: [.7, .35, 1], pay: 1 }, f: { hp: 2, w: 12, h: 11, dmg: 8, col: [.3, .95, .9], pay: 1, fly: 1 }, h: { hp: 3, w: 14, h: 13, dmg: 10, col: [.7, 1, .3], pay: 2 },
  t: { hp: 5, w: 14, h: 14, dmg: 8, col: [1, .5, .35], pay: 2, still: 1 }, s: { hp: 5, w: 15, h: 14, dmg: 12, col: [1, .45, .7], pay: 3 }, r: { hp: 7, w: 22, h: 16, dmg: 16, col: [.4, .7, 1], pay: 4 },
  j: { hp: 4, w: 16, h: 14, dmg: 8, col: [1, .7, .25], pay: 2, fly: 1 }, w: { hp: 3, w: 12, h: 16, dmg: 9, col: [.6, .9, 1], pay: 2, fly: 1 }, k: { hp: 99, w: 8, h: 18, dmg: 14, col: [.8, .95, 1], pay: 0, still: 1 },
  u: { hp: 3, w: 16, h: 12, dmg: 8, col: [1, .3, .4], pay: 2, fly: 1 }, g: { hp: 8, w: 14, h: 26, dmg: 12, col: [.4, .6, 1], pay: 5 },
};
let enemies = [], shots = [], pickups = [], falls = [];
function makeEnemy(type, x, y, o = {}) {
  const D = EN[type], e = { type, D, w: D.w, h: D.h, hp: D.hp, max: D.hp, x: x + 8 - D.w / 2, y: y + 16 - D.h, vx: 0, vy: 0, face: hash(x, y) > .5 ? 1 : -1, seed: hash(x + 5, y) * 10, t: 0, cd: 50 + hash(x, y + 9) * 60, st: 'idle', sx: x, sy: y, flash: 0, dead: false, respawn: 0, sq: 0, alert: 0, ...o };
  if (type === 't') { // cling to the nearest wall
    const n = [[0, 1, 0], [0, -1, Math.PI], [1, 0, -Math.PI / 2], [-1, 0, Math.PI / 2]].find(([dx, dy]) => isSolid(tileAt((x / TS | 0) + dx, (y / TS | 0) + dy))) || [0, 1, 0]; e.wall = n[2]; e.x = x + 1 + n[0] * 2; e.y = y + 1 + n[1] * 2;
  }
  if (type === 'k') { e.x = x + 4; e.y = y - 2; } if (D.fly) e.y = y + 2; e.hx = e.x; e.hy = e.y; return e;
}
const spawnAll = () => { enemies = spawns.map(s => makeEnemy(s.type, s.x, s.y)); };
const eTile = (x, y) => { const c = tileAt(x, y); return c === '|' || c === 'B' ? '#' : c; };
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function losClear(x0, y0, x1, y1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8); for (let i = 1; i < n; i++) if (isSolid(tileAt((x0 + (x1 - x0) * i / n) / TS | 0, (y0 + (y1 - y0) * i / n) / TS | 0))) return false; return true; }
function hostile(x, y, a, v, o = {}) { shots.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 3.4, life: 240, hostile: true, dmg: 8, col: COLS.amber, ...o }); }
function ground(e, sp, acc = .1) { // walk, turning at ledges and walls
  e.vy = Math.min(e.vy + .3, 5); e.vx += clamp(e.face * sp - e.vx, -acc, acc); moveBody(e, eTile, { oneway: true }); if (e.hitX) { e.face = -e.hitX; return true; }
  if (e.onGround) { const fx = Math.floor((e.face > 0 ? e.x + e.w + 1 : e.x - 1) / TS), b = tileAt(fx, Math.floor((e.y + e.h + 2) / TS)); if (!isSolid(b) && b !== '=') { e.face *= -1; e.vx = 0; return true; } } return false;
}
const near60 = e => e.x > cam.x - 90 && e.x < cam.x + VW + 90 && e.y > cam.y - 90 && e.y < cam.y + VH + 90;
// The ship and every boombox are safe ground: bugs lose interest and wander off, until you open fire.
function safeSpot(x, y) { if (boss || G.escape || P.hot > 0) return null; if (Math.abs(x - shipPos.x - 24) < 150 && Math.abs(y - shipPos.y) < 90) return { x: shipPos.x + 24, y: shipPos.y - 8, r: 170 }; for (const b of boxes) if (Math.abs(x - b.x) < 60 && Math.abs(y - b.y + 8) < 52) return { x: b.x, y: b.y - 8, r: 92 }; return null; }
function stepEnemies() {
  let px = P.x + 5, py = P.y + 7; intensity *= .985; if (P.hot > 0) P.hot--; const safe = safeSpot(px, py);
  if (safe) { px = py = -1e5; for (const s of shots) if (s.hostile && Math.abs(s.x - safe.x) < 84 && Math.abs(s.y - safe.y) < 70) { s.life = 0; sparks(s.x, s.y, 5, COLS.cyan); } }
  for (const e of enemies) {
    if (e.dead) { if (e.minion || G.escape) continue; if (--e.respawn <= 0 && (Math.abs(e.hx - cam.x - VW / 2) > VW * .75 || Math.abs(e.hy - cam.y - VH / 2) > VH * .8)) Object.assign(e, makeEnemy(e.type, e.sx, e.sy)); continue; }
    if (!near60(e)) continue;
    e.t++; if (e.flash > 0) e.flash--; if (e.hitCd > 0) e.hitCd--; e.sq *= .86; const cx = e.x + e.w / 2, cy = e.y + e.h / 2, dx = px - cx, dy = py - cy, dist = Math.hypot(dx, dy), sees = dist < 150 && Math.abs(dy) < 110; if (sees) { intensity = Math.min(1, intensity + .02); if (!e.alert) { e.alert = 1; } }
    if (safe && Math.abs(cx - safe.x) < safe.r && Math.abs(cy - safe.y) < 80) { const out = Math.sign(cx - safe.x) || 1; if ('fwu'.includes(e.type)) { e.vx += out * .1; e.vy -= .03; } else if (!e.D.still && e.t % 40 === 0) e.face = out; }
    switch (e.type) {
      case 'c': { const hot = Math.abs(dy) < 20 && Math.abs(dx) < 110; if (hot && e.onGround && e.t % 20 === 0) { const nf = Math.sign(dx) || 1; const fx = Math.floor((nf > 0 ? e.x + e.w + 1 : e.x - 1) / TS); if (isSolid(tileAt(fx, Math.floor((e.y + e.h + 2) / TS)))) e.face = nf; } ground(e, hot ? .95 : .45); e.ph = (e.ph || 0) + Math.abs(e.vx) * .32; break; }
      case 'f': {
        if (e.st === 'dive') { e.vy += .02; if (--e.cd <= 0 || e.hitX || e.onGround || e.hitCeil) { e.st = 'idle'; e.cd = 90; } }
        else if (e.st === 'aim') { e.vx *= .85; e.vy = -.5; if (--e.cd <= 0) { e.st = 'dive'; e.cd = 46; const a = Math.atan2(dy, dx); e.vx = Math.cos(a) * 2.9; e.vy = Math.sin(a) * 2.7; Snd.sfx.swoop(cx); } }
        else { const tx = sees ? px + Math.sin(e.seed + e.t * .02) * 50 : e.hx, ty = sees ? py - 48 : e.hy + Math.sin(e.t * .05 + e.seed) * 9; e.vx += clamp((tx - cx) * .002, -.05, .05); e.vy += clamp((ty - cy) * .003, -.05, .05); e.vx *= .97; e.vy *= .96; if (sees && --e.cd <= 0 && losClear(cx, cy, px, py)) { e.st = 'aim'; e.cd = 24; e.flash = 0; ring(cx, cy, 14, COLS.amber, { life: 14, a: .6 }); } }
        e.face = Math.sign(dx) || 1; moveBody(e, eTile); break; }
      case 'h': { e.vy = Math.min(e.vy + .24, 5.4); if (e.onGround) { e.vx *= .7; if (--e.cd <= 0) { e.face = sees ? Math.sign(dx) || 1 : -e.face; e.vy = -rand(4.2, 5.4); e.vx = e.face * (sees ? clamp(Math.abs(dx) / 34, .9, 2.3) : 1.1); e.cd = sees ? 38 : 80; e.sq = -.3; e.air = 1; Snd.sfx.boing(cx); } else if (e.cd < 12) e.sq = .22; } const v = e.vx, was = e.onGround; moveBody(e, eTile, { oneway: true }); if (e.hitX) { e.vx = -v * .6; e.face *= -1; } if (e.onGround && !was && e.air) { e.air = 0; e.sq = .35; smoke(cx, e.y + e.h, 3, [.4, .5, .4], { s: .6 }); } break; }
      case 't': { e.look = Math.atan2(dy, dx); if (--e.cd <= 0) { if (dist < 190 && losClear(cx, cy, px, py)) { e.burst = 2; e.cd = 120; } else e.cd = 30; } if (e.burst && e.cd % 9 === 0) { e.burst--; e.sq = .3; hostile(cx + Math.cos(e.look) * 9, cy + Math.sin(e.look) * 9, e.look, 1.9); glow(cx + Math.cos(e.look) * 9, cy + Math.sin(e.look) * 9, 12, COLS.amber, 7); Snd.sfx.spit(cx); } break; }
      case 's': { const want = Math.sign(dx) || 1; if (sees && want !== e.face) { if (++e.turn > 36) { e.face = want; e.turn = 0; e.sq = .2; } } else e.turn = 0; if (sees) { e.vy = Math.min(e.vy + .3, 5); const fx = Math.floor((e.face > 0 ? e.x + e.w + 1 : e.x - 1) / TS), sup = tileAt(fx, Math.floor((e.y + e.h + 2) / TS)); e.vx += clamp((isSolid(sup) || sup === '=' ? e.face * .55 : 0) - e.vx, -.06, .06); moveBody(e, eTile, { oneway: true }); } else ground(e, .35); e.ph = (e.ph || 0) + Math.abs(e.vx) * .3; break; }
      case 'r': {
        if (e.st === 'rush') { e.vx = e.face * 3.5; e.vy = Math.min(e.vy + .3, 5); moveBody(e, eTile, { oneway: true }); e.ph = (e.ph || 0) + .5; if (e.t % 3 === 0) smoke(e.face > 0 ? e.x : e.x + e.w, e.y + e.h - 1, 1, [.5, .5, .6], { s: .7 }); const fx = Math.floor((e.face > 0 ? e.x + e.w + 3 : e.x - 3) / TS), sup = tileAt(fx, Math.floor((e.y + e.h + 2) / TS)); if (e.hitX) { e.st = 'dizzy'; e.cd = 70; e.vx = -e.face * 1.2; e.vy = -2; trauma(.4); Snd.sfx.thud(cx); debris(e.face > 0 ? e.x + e.w : e.x, cy, 8, [.5, .45, .55]); } else if ((!isSolid(sup) && sup !== '=') || --e.cd <= 0) { e.st = 'idle'; e.cd = 60; } }
        else if (e.st === 'wind') { e.vx *= .8; e.vy = Math.min(e.vy + .3, 5); moveBody(e, eTile, { oneway: true }); if (e.t % 4 === 0) smoke(cx - e.face * 9, e.y + e.h - 1, 1, [.6, .6, .7], { s: .6, vx: -e.face * .7 }); if (--e.cd <= 0) { e.st = 'rush'; e.cd = 80; Snd.sfx.rush(cx); } }
        else if (e.st === 'dizzy') { e.vx *= .9; e.vy = Math.min(e.vy + .3, 5); moveBody(e, eTile, { oneway: true }); if (e.t % 12 === 0) part({ x: cx + rand(-8, 8), y: e.y - 4, vy: -.3, life: 26, col: COLS.gold, s: 5, kind: 5, a: .9 }); if (--e.cd <= 0) { e.st = 'idle'; e.cd = 40; } }
        else { ground(e, .5); e.ph = (e.ph || 0) + Math.abs(e.vx) * .25; if (e.cd > 0) e.cd--; else if (Math.abs(dy) < 22 && Math.abs(dx) < 150 && losClear(cx, cy, px, cy)) { e.face = Math.sign(dx) || 1; e.st = 'wind'; e.cd = 30; Snd.sfx.snort(cx); } } break; }
      case 'j': { e.y = e.hy + Math.sin(e.t * .025 + e.seed) * 15; e.x = e.hx + Math.sin(e.t * .011 + e.seed * 2) * 20; if (--e.cd <= 0) { e.cd = 170; e.zap = 34; } if (e.zap > 0) { e.zap--; if (e.zap === 16) { ring(cx, cy, 36, COLS.gold, { life: 16 }); sparks(cx, cy, 16, COLS.gold, { max: 3, grav: 0 }); if (dist < 90) Snd.sfx.zap(cx); if (dist < 38) hurt(12, cx); } } break; }
      case 'w': { if (e.st === 'lunge') { if (--e.cd <= 0) { e.st = 'idle'; e.cd = 90; } if (e.t % 2 === 0) embers(cx, cy, 1, COLS.ice, { max: .3 }); } else if (e.st === 'aim') { e.vx *= .8; e.vy *= .8; if (--e.cd <= 0) { e.st = 'lunge'; e.cd = 40; const a = Math.atan2(dy, dx); e.vx = Math.cos(a) * 3.1; e.vy = Math.sin(a) * 3.1; Snd.sfx.swoop(cx); } } else { const a = e.t * .02 + e.seed, tx = sees ? px + Math.cos(a) * 66 : e.hx, ty = sees ? py - 20 + Math.sin(a * 1.3) * 40 : e.hy + Math.sin(e.t * .04) * 8; e.vx += (tx - cx) * .0016; e.vy += (ty - cy) * .0016; e.vx *= .955; e.vy *= .955; if (sees && --e.cd <= 0) { e.st = 'aim'; e.cd = 30; } } e.x += e.vx; e.y += e.vy; e.face = Math.sign(dx) || 1; break; }
      case 'k': { if (e.st === 'idle') { if (Math.abs(dx) < 15 && dy > 0 && dy < 190) { e.st = 'shake'; e.cd = 22; Snd.sfx.crackle(cx); } } else if (e.st === 'shake') { e.jit = rand(-1, 1); if (--e.cd <= 0) { e.st = 'fall'; e.vy = 0; } } else if (e.st === 'fall') { e.vy = Math.min(e.vy + .3, 6.5); e.y += e.vy; if (isSolid(tileAt(cx / TS | 0, (e.y + e.h) / TS | 0))) { e.st = 'gone'; e.cd = 240; debris(cx, e.y + e.h, 12, [.75, .92, 1]); sparks(cx, e.y + e.h, 8, COLS.ice); Snd.sfx.ice(cx); } } else { if (--e.cd <= 0) { e.y = e.hy; e.st = 'idle'; e.grow = 0; } } e.grow = Math.min(1, (e.grow == null ? 1 : e.grow) + .03); break; }
      case 'u': { e.face = Math.sign(dx) || 1; if (e.st === 'aim') { e.vx *= .86; e.vy *= .86; if (e.cd > 12) e.look = Math.atan2(dy, dx); if (--e.cd <= 0) { hostile(cx, cy, e.look, 5.2, { col: COLS.red, r: 2.6, dmg: 10, bolt: 1 }); e.st = 'idle'; e.cd = 110; e.vx = -Math.cos(e.look) * 1.6; e.vy = -Math.sin(e.look) * 1.6; glow(cx, cy, 16, COLS.red, 7); Snd.sfx.laser(cx); } } else { const tx = sees ? px - e.face * 88 : e.hx, ty = sees ? py - 40 + Math.sin(e.t * .04) * 16 : e.hy + Math.sin(e.t * .05) * 6; e.vx += clamp((tx - cx) * .0018, -.045, .045); e.vy += clamp((ty - cy) * .003, -.045, .045); e.vx *= .965; e.vy *= .955; if (sees && --e.cd <= 0 && losClear(cx, cy, px, py)) { e.st = 'aim'; e.cd = 44; e.look = Math.atan2(dy, dx); Snd.sfx.lock(cx); } } moveBody(e, eTile); break; }
      case 'g': { if (e.st === 'shoot') { e.vx *= .8; e.vy = Math.min(e.vy + .3, 5); moveBody(e, eTile, { oneway: true }); e.cd--; if (e.cd === 34 || e.cd === 22 || e.cd === 10) { hostile(cx + e.face * 12, e.y + 9, e.face > 0 ? 0 : Math.PI, 3.1, { col: COLS.cyan, dmg: 9, zig: 1 }); e.rec = 1; Snd.sfx.zap(cx); glow(cx + e.face * 12, e.y + 9, 11, COLS.cyan, 6); } if (e.cd <= 0) { e.st = 'idle'; e.cd = 90; } } else { ground(e, sees ? .8 : .5); if (sees && Math.abs(dy) < 34) { if (e.t % 30 === 0) e.face = Math.sign(dx) || 1; if (--e.cd <= 0) { e.face = Math.sign(dx) || 1; e.st = 'shoot'; e.cd = 56; Snd.sfx.lock(cx); } } } e.ph = (e.ph || 0) + e.vx * .22; e.rec = (e.rec || 0) * .85; break; }
    }
    if (e.st === 'gone') continue;
    if (P.inDash && G.shop.wings && !e.D.still && overlap(e, { x: P.x - 4, y: P.y - 3, w: 18, h: 20 }) && !(e.hitCd > 0)) { e.hitCd = 20; hitEnemy(e, 4, P.dashDir, 0, true); }
    if (!safe && !P.inDash && P.inv <= 0 && overlap(e, P) && !(e.type === 'k' && e.st !== 'fall')) hurt(e.D.dmg, cx);
  }
}
function hitEnemy(e, dmg, dx, dy, pierce) {
  if (e.type === 'k') return false; const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  if (e.type === 's' && !e.broken && dx && Math.sign(dx) === -e.face) { if (dmg >= 4) { e.broken = true; debris(cx + e.face * 8, cy, 16, [.75, .5, 1]); ring(cx, cy, 26, COLS.violet); Snd.sfx.brk(cx); stop(4); } else { sparks(cx + e.face * 10, cy, 5, COLS.violet, { ang: e.face > 0 ? 0 : 3.14 }); Snd.sfx.tink(cx); if (!G.seen.shield) { G.seen.shield = 1; toast(G.ab.charge ? 'Charge shot breaks that shield' : 'Hit it from behind'); } return 'block'; } }
  e.hp -= dmg; e.flash = 7; e.sq = .28; if (!e.D.still) { e.vx += clamp(dx, -1, 1) * (e.type === 'r' || e.type === 'g' ? .5 : 1.4); if (e.D.fly) e.vy += clamp(dy, -1, 1); } Snd.sfx.hit(cx); stop(dmg >= 4 ? 4 : 1);
  if (e.hp <= 0) killEnemy(e, dmg >= 4); return true;
}
function killEnemy(e, big) {
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2, c = e.D.col; e.dead = true; e.respawn = 60 * 28; Snd.sfx.kill(cx); stop(big ? 6 : 3); trauma(.24); ring(cx, cy, 24, c); wave(cx, cy, .35, 4); sparks(cx, cy, 14, c, { max: 4 }); embers(cx, cy, 10, c, { max: 2, life: 50 }); debris(cx, cy, 9, c.map(v => v * .7)); smoke(cx, cy, 4, [.15, .12, .18], { s: 1.2 }); G.kills = (G.kills || 0) + 1;
  if (e.minion && Math.random() < .5) return; const n = e.D.pay * (G.shop.bag ? 2 : 1); for (let i = 0; i < n; i++) pickups.push({ t: 's', x: cx, y: cy, vx: rand(-1.6, 1.6), vy: rand(-3, -1), life: 720 }); if (P.energy < G.maxEnergy && Math.random() < (P.energy < 40 ? .75 : .38)) pickups.push({ t: 'o', x: cx, y: cy, vx: rand(-.6, .6), vy: -2, life: 720 });
}
function drawEnemy(e) {
  const x = e.x + e.w / 2, y = e.y + e.h, m = e.y + e.h / 2, f = e.face, fl = e.flash > 0 ? .85 : 0, sq = e.sq, S = (n, px, py, o) => R.sprite(SPR[n], px, py, { flash: fl, ...o }), c = e.D.col, gx = 1 + sq * .6, gy = 1 - sq;
  switch (e.type) {
    case 'c': { const p = e.ph || 0; for (let i = 0; i < 4; i++) S('leg', x + (-6 + i * 4) * f, y - 5.4, { rot: Math.sin(p + i * 1.7) * .55, sx: f }); S('crawl', x, y - 1.6 - Math.abs(Math.sin(p)) * .7, { sx: f * gx, sy: gy }); R.light(x, m, 34, c, .8); break; }
    case 'f': { const w = Math.sin(e.t * (e.st === 'aim' ? 1.1 : .62)) * .75, tilt = clamp(e.vx * .12, -.5, .5); S('wing', x - 2 * f, m - 3, { rot: (-2.5 + w) * 1, sx: 1 }); S('wing', x + 2 * f, m - 3, { rot: -.6 - w, sx: 1 }); S('fly', x, m, { sx: f * gx * 1.08, sy: gy * 1.08, rot: tilt }); R.light(x, m, e.st === 'aim' ? 58 : 40, e.st === 'aim' ? COLS.red : COLS.gold, .9); break; }
    case 'h': { const up = e.air ? .8 : 0; S('hopLeg', x - 3 * f, y - 4, { sx: -f, rot: -up * f }); S('hopLeg', x + 2 * f, y - 4, { sx: f, rot: up * f }); S('hop', x, y - 6.6, { sx: f * gx, sy: gy }); R.light(x, m, 32, c, .6); break; }
    case 't': { S('turret', x, m, { rot: e.t * .01, sx: gx, sy: gx }); const l = e.look || 0; S('turretEye', x + Math.cos(l) * 1.8, m + Math.sin(l) * 1.8, { rot: l, sy: e.cd < 22 ? 1.25 : e.t % 170 < 6 ? .15 : 1 }); R.light(x, m, 44, COLS.amber, e.cd < 22 ? 1.4 : .7); break; }
    case 's': { S('shield', x, y - 4 - Math.abs(Math.sin(e.ph || 0)) * .6, { sx: f * gx, sy: gy }); if (!e.broken) S('shieldPlate', x + 9 * f, y - 10, { sx: f, em: .8 + Math.sin(e.t * .1) * .3 }); R.light(x + 8 * f, m, 40, COLS.violet, .7); break; }
    case 'r': { const wob = e.st === 'wind' ? Math.sin(e.t * 1.4) * .9 : 0, p = e.ph || 0; for (let i = 0; i < 4; i++) S('leg', x + (-8 + i * 5) * f, y - 5.6, { rot: Math.sin(p + i * 1.9) * .6, sx: f }); S('charge', x + wob, y - 2, { sx: f * gx * 1.05, sy: gy * 1.05, rot: (e.st === 'rush' ? .1 : e.st === 'dizzy' ? Math.sin(e.t * .2) * .12 : 0) * f }); R.light(x + 8 * f, m, 46, e.st === 'wind' || e.st === 'rush' ? COLS.red : COLS.cyan, .9); break; }
    case 'j': { for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) R.part(x - 6 + i * 4 + Math.sin(e.t * .06 + i + k * .7) * (1 + k * .7), m + 5 + k * 3.4, 1.3, 2.1, 0, 1, .6, .2, .6, 1, 0); const z = e.zap > 16; S('jelly', x + (z ? rand(-1, 1) : 0), m, { sx: 1 + Math.sin(e.t * .08) * .09, sy: 1 - Math.sin(e.t * .08) * .09, em: z ? 2.4 : 1 }); R.light(x, m, z ? 80 : 48, COLS.gold, z ? 1.6 : .9); break; }
    case 'w': { const a = e.st === 'aim' ? .6 + Math.sin(e.t) * .4 : 1; S('wisp', x, m, { sx: f * gx, sy: gy * (1 + Math.sin(e.t * .15) * .07), a, rot: clamp(e.vx * .15, -.6, .6) }); R.light(x, m, 62, COLS.ice, 1.1); break; }
    case 'k': { if (e.st === 'gone') break; S('icFall', x + (e.st === 'shake' ? e.jit : 0), e.y, { sy: e.grow, sx: e.grow }); break; }
    case 'u': { S('rotor', x, m - 8, { sx: Math.cos(e.t * .9) }); S('drone', x, m, { sx: f * gx, sy: gy, rot: clamp(e.vx * .16, -.4, .4) }); if (e.st === 'aim') { const L = 190; R.part(x + Math.cos(e.look) * L / 2, m + Math.sin(e.look) * L / 2, L / 2, .8 + (44 - e.cd) * .02, e.look, 1, .15, .25, .35 + (e.cd < 12 ? .5 : 0), 6, 0); } R.light(x, m, 46, COLS.red, .9); break; }
    case 'g': { S('guard', x, y, { sx: f * gx, sy: gy, rot: clamp(e.vx * .05, -.1, .1) * 1 }); S('guardArm', x + (2 - (e.rec || 0) * 4) * f, y - 17, { sx: f }); R.light(x, y - 30, 48, frame % 30 < 15 ? COLS.red : [.2, .4, 1], .8); break; }
  }
  if (e.hp < e.max && e.type !== 'k') { const w = 14, p = e.hp / e.max; R.part(x, e.y - 6, w / 2 + .6, 1.3, 0, 0, 0, 0, .6, 6, 1); R.part(x - w / 2 * (1 - p), e.y - 6, w / 2 * p, .8, 0, 1, .35, .5, .95, 6, 1); }
}
