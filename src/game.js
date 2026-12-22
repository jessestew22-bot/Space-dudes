// ---------- GAME: state, input, player, combat, triggers, world render ----------
const $ = id => document.getElementById(id), SAVE_KEY = 'spacedudes.save.v2';
let G = null, P = null, state = 'boot', frame = 0, T = 0, trail = [], explored = new Uint8Array(MW * MH), zoneNow = 'surface', zonePrev = null, zoneFade = 0, scene = null, toastT = 0, alarm = 0, lavaY = 1e9, nearBox = null, coinK = 0, coinT = 0, prompt_ = '';
function freshG(who) {
  return { v: 2, who, other: who === 'jesse' ? 'ian' : 'jesse', crew: {}, order: [], fuel: {}, tanks: {}, tapes: {}, tape: false, broken: [], ab: {}, dead: {}, shop: {}, boxes: {}, seen: {}, shiny: 0, maxEnergy: 99, gateOpen: false, easy: false, time: 0, deaths: 0, kills: 0, radio: null, checkpoint: { x: shipPos.x - 14, y: shipPos.y - 14 } };
}
const packBits = a => { let s = ''; for (let i = 0; i < a.length; i += 6) { let v = 0; for (let k = 0; k < 6; k++) v |= (a[i + k] || 0) << k; s += String.fromCharCode(48 + v); } return s; }, unpackBits = (s, a) => { a.fill(0); for (let i = 0; i < s.length; i++) { const v = s.charCodeAt(i) - 48; for (let k = 0; k < 6; k++) if (v >> k & 1) a[i * 6 + k] = 1; } };
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...G, escape: false, map: packBits(explored) })); } catch (e) {} }
function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.v === 2 ? s : null; } catch (e) { return null; } }
const clearSave = () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} };

// ---------------- input: keyboard, touch, gamepad. Taps are latched so a quick tap is never lost.
const KEYS = ['left', 'right', 'up', 'down', 'jump', 'fire', 'dash'], mk0 = () => Object.fromEntries(KEYS.map(k => [k, 0])), input = mk0(), prev = mk0(), kb = mk0(), tc = mk0(), gp = mk0(), tap = mk0();
const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', KeyZ: 'jump', Space: 'jump', KeyK: 'jump', KeyX: 'fire', KeyJ: 'fire', KeyC: 'dash', KeyL: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash' };
addEventListener('keydown', e => { Snd.unlock(); const k = KEYMAP[e.code]; if (k) { if (!kb[k]) tap[k] = 1; kb[k] = 1; e.preventDefault(); } if (e.repeat) return; if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'KeyP') { if (state === 'play') openPause(); else if (state === 'pause') closePause(); else if (state === 'shop') closeShop(); else if (state === 'map') closeMap(); } if (e.code === 'KeyM' || e.code === 'Tab') { e.preventDefault(); if (state === 'play') openMap(); else if (state === 'map') closeMap(); } });
addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) kb[k] = 0; });
addEventListener('blur', () => KEYS.forEach(k => { kb[k] = 0; }));
const pressed = k => input[k] && !prev[k], released = k => !input[k] && prev[k];
function pollPad() { const g = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean); if (!g) return; const b = i => g.buttons[i] && g.buttons[i].pressed ? 1 : 0, n = { left: b(14) || g.axes[0] < -.35 ? 1 : 0, right: b(15) || g.axes[0] > .35 ? 1 : 0, up: b(12) || g.axes[1] < -.5 ? 1 : 0, down: b(13) || g.axes[1] > .5 ? 1 : 0, jump: b(0), fire: b(2) || b(7), dash: b(1) || b(5) || b(6) }; for (const k of KEYS) { if (n[k] && !gp[k]) tap[k] = 1; gp[k] = n[k]; } if (b(9) && !gp.st) { if (state === 'play') openPause(); else if (state === 'pause') closePause(); } gp.st = b(9); }
const buzz = n => { try { if (navigator.vibrate) navigator.vibrate(n); } catch (e) {} };
function setupTouch() {
  const pad = $('pad'), btn = { jump: $('btnA'), fire: $('btnB'), dash: $('btnC') }, set = (k, v) => { if (v && !tc[k]) { tap[k] = 1; if (btn[k]) buzz(8); } tc[k] = v; };
  const handle = e => {
    const n = mk0(), pr = pad.getBoundingClientRect(), cx = pr.left + pr.width / 2, cy = pr.top + pr.height / 2, r = pr.width / 2;
    for (const t of e.touches) {
      const dx = t.clientX - cx, dy = t.clientY - cy;
      if (Math.hypot(dx, dy) < r * 1.75 && t.clientX < innerWidth / 2) { const m = Math.hypot(dx, dy); if (m > r * .2) { const a = Math.atan2(dy, dx), c = Math.cos(a), s = Math.sin(a); if (c < -.42) n.left = 1; if (c > .42) n.right = 1; if (s < -.52) n.up = 1; if (s > .58) n.down = 1; } }
      else { let best = null, bd = 1e9; for (const k in btn) { if (btn[k].hidden) continue; const q = btn[k].getBoundingClientRect(), d = Math.hypot(t.clientX - q.left - q.width / 2, t.clientY - q.top - q.height / 2) / (q.width / 2); if (d < bd) { bd = d; best = k; } } if (bd < 1.9 && t.clientX > innerWidth * .42) n[best] = 1; }
    }
    KEYS.forEach(k => set(k, n[k])); pad.dataset.dir = (n.left ? 'l' : '') + (n.right ? 'r' : '') + (n.up ? 'u' : '') + (n.down ? 'd' : ''); for (const k in btn) btn[k].classList.toggle('on', !!n[k]);
  };
  ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(ev => $('controls').addEventListener(ev, e => { e.preventDefault(); Snd.unlock(); handle(e); }, { passive: false }));
  document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('dblclick', e => e.preventDefault());
}
// ---------------- layout + adaptive resolution
const TIERS = matchMedia('(pointer: coarse)').matches ? [2.6, 2.2, 1.8, 1.5, 1.2] : [3, 2.5, 2, 1.6, 1.25]; let tier = 0, stageBox = { w: 320, h: 180 };
{ const q = +new URLSearchParams(location.search).get('q'); if (q) { TIERS.length = 0; TIERS.push(q); } }
function layout() {
  const app = $('app'), st = $('stage').style, W = app.clientWidth, H = app.clientHeight, portrait = H > W * 1.05; app.classList.toggle('portrait', portrait); app.classList.toggle('landscape', !portrait); let sw = W, sh = H;
  if (portrait) { const deck = H > 740 ? 200 : 178; sh = Math.max(W * .8, H - deck); baseW = clamp(Math.round(W / 1.72), 214, 330); baseH = Math.round(sh / (W / baseW)); if (baseH > 390) { baseH = 390; } sh = baseH * (W / baseW); $('controls').style.height = (H - sh) + 'px'; }
  else { const a = clamp(W / H, 1.4, 2.25); sw = Math.min(W, H * a); sh = Math.min(H, sw / 1.4); baseH = H < 620 ? 184 : 200; baseW = Math.round(baseH * sw / sh); $('controls').style.height = ''; }
  stageBox = { w: sw, h: sh }; st.width = sw + 'px'; st.height = sh + 'px'; const u = portrait ? W / 300 : sh / 200; for (const [k, v] of [['--u', u.toFixed(3)], ['--sw', sw + 'px'], ['--sh', sh + 'px']]) app.style.setProperty(k, v); resizeGL();
}
function resizeGL() { let dpr = Math.min(devicePixelRatio || 1, 2.5), w = stageBox.w * dpr, h = stageBox.h * dpr; const cap = 1.9e6; if (w * h > cap) { const k = Math.sqrt(cap / (w * h)); w *= k; h *= k; } const q = Math.min(TIERS[tier], h / baseH); VW = baseW; VH = baseH; R.resize(Math.round(w), Math.round(h), Math.round(baseW * q), Math.round(baseH * q)); }

// ---------------- player
function newPlayer(x, y) { return { ...newBody(x, y), inv: 0, stun: 0, charge: 0, fireCd: 0, aim: 0, ph: 0, run: 0, sq: 0, lean: 0, recoil: 0, idle: 0, hurtT: 0, acidT: 0, energy: G.maxEnergy, stepT: 0 }; }
function hurt(dmg, fromX, soft) {
  if (state !== 'play' || P.dead || (!soft && (P.inv > 0 || P.inDash))) return; P.energy -= dmg * (G.easy ? .5 : 1);
  if (!soft) { P.inv = 75; P.stun = 12; P.vx = (P.x + 5 < fromX ? -1 : 1) * 2.7; P.vy = -2.9; P.onGround = false; P.hurtT = 9; P.charge = 0; P.dashT = 0; Snd.sfx.hurt(P.x); trauma(.55); stop(5); aberr = .014; flash([1, .12, .25], .3); sparks(P.x + 5, P.y + 7, 12, COLS.red); buzz(40); if (P.energy > 0 && P.energy < 32) bark('low'); }
  if (P.energy <= 0) die();
}
function hero() { return CREW[G.who].rgb; }
function stepHero() {
  const p = P, I = { left: input.left, right: input.right, up: input.up, down: input.down, jump: input.jump, jumpP: pressed('jump'), dashP: pressed('dash') }; if (input.fire && input.down && p.onGround && !input.left && !input.right) { /* braced */ }
  const ev = stepPlayer(p, I, G.ab, tileAt), cx = p.x + 5, fy = p.y + 14, zc = ZP[zoneNow].acc;
  for (const e of ev) {
    if (e === 'jump') { Snd.sfx.jump(cx); p.sq = -.26; smoke(cx, fy, 4, [.6, .6, .7], { s: .7, vy: .2 }); }
    else if (e === 'djump') { Snd.sfx.jump2(cx); p.sq = -.3; ring(cx, fy, 20, COLS.lime, { life: 14 }); embers(cx, fy, 12, COLS.lime, { ang: Math.PI / 2, spread: .7, max: 2.4, life: 26 }); glow(cx, fy, 20, COLS.lime, 8); }
    else if (e === 'dash') { Snd.sfx.dash(cx); trauma(.3); wave(cx, p.y + 7, .5, 5); sparks(cx, p.y + 8, 14, COLS.cyan, { ang: p.dashDir > 0 ? Math.PI : 0, spread: .5, max: 5, grav: 0 }); aberr = Math.max(aberr, .006); if (tileAt(cx / TS | 0, fy / TS + .1 | 0) !== '.') smoke(cx, fy, 6, [.6, .6, .7], { vx: -p.dashDir * .8 }); }
    else if (e === 'land') { const v = (p.landV || 0) / 5.6; p.sq = .12 + v * .24; Snd.sfx.land(cx, .4 + v); smoke(cx, fy, 2 + v * 5 | 0, [.6, .58, .66], { s: .7 + v * .4 }); if (v > .9) { trauma(.18); embers(cx, fy - 1, 5, zc, { ang: -Math.PI / 2, spread: 1.4, max: 1.4 }); } }
    else if (e === 'bounce') { Snd.sfx.bounce(cx); p.sq = -.42; ring(cx, fy, 30, COLS.pink); embers(cx, fy, 16, COLS.pink, { ang: -Math.PI / 2, spread: 1, max: 3 }); const b = blocks.find(q => q.ch === 'o' && Math.abs(q.x * TS + 8 - cx) < 16 && Math.abs(q.y * TS - fy) < 14); if (b) b.k = 1; }
    else if (e === 'splash' || e === 'unsplash') { Snd.sfx.splash(cx); ripple(cx, Math.round(fy / TS) * TS, 1); embers(cx, p.y + (e === 'splash' ? 8 : 12), 18, COLS.lime, { ang: -Math.PI / 2, spread: .8, max: 3.4, grav: .11, life: 40 }); }
    else if (e === 'swim') { Snd.sfx.swim(cx); embers(cx, fy, 5, COLS.lime, { max: .8 }); }
  }
  if (p.inDash) { p.inv = Math.max(p.inv, 3); if (frame % 2 === 0) ghosts.push({ x: cx, y: fy, face: p.face, life: 12, vy: 0, ground: false, who: G.who }); embers(cx - p.dashDir * 6, p.y + rand(2, 12), 2, COLS.cyan, { max: .7, life: 22 }); }
  if (p.spike) hurt(18, cx - p.face * 4); if (p.y > MH * TS) die();
  const sp = Math.abs(p.vx); p.run = lerp(p.run, p.onGround ? clamp(sp / 1.5, 0, 1) : p.run, .3); if (p.onGround && sp > .3) { p.ph += sp * .17; const half = Math.floor(p.ph / Math.PI); if (half !== p.stepT) { p.stepT = half; Snd.sfx.step(cx, { mall: 1500, frost: 2300, hive: 420, crystal: 1700 }[zoneNow] || 750); if (Math.random() < .6) smoke(cx - p.face * 3, fy, 1, [.55, .55, .62], { s: .5 }); } }
  p.lean = lerp(p.lean, p.inDash ? .62 : p.onGround ? p.vx * .045 * p.face : clamp(p.vx * .07, -.2, .2) * p.face, .25); p.sq *= .82; p.recoil *= .78; p.idle = p.onGround && sp < .1 && !input.fire ? p.idle + 1 : 0; if (p.inv > 0) p.inv--; if (p.hurtT > 0) p.hurtT--;
  // ---- weapon
  p.aim = input.up ? -1 : input.down && (!p.onGround || !(input.left || input.right)) ? 1 : 0; if (p.fireCd > 0) p.fireCd--; const need = G.shop.esp ? 20 : 38;
  if (pressed('fire') && !p.inDash) { fire(false); p.fireCd = 10; p.charge = 0; } else if (input.fire) {
    if (G.ab.charge) { if (++p.charge > 9) p.chargeAim = p.aim; if (p.charge === need) { Snd.sfx.charge(cx); ring(cx, p.y + 6, 22, COLS.pink, { life: 12 }); } if (p.charge > 9 && frame % 2 === 0) { const a = rand(0, 6.28), d = rand(14, 24), m = muzzle(); part({ x: m[0] + Math.cos(a) * d, y: m[1] + Math.sin(a) * d, vx: -Math.cos(a) * d / 11, vy: -Math.sin(a) * d / 11, life: 11, col: COLS.pink, s: 1.3, kind: 3, str: 3, a: 1.1 }); } if (p.charge >= need && frame % 5 === 0) trauma(.09); }
    else if (p.fireCd <= 0) { fire(false); p.fireCd = 9; } }
  if (released('fire')) { if (G.ab.charge && p.charge >= need) fire(true, p.chargeAim == null ? p.aim : p.chargeAim); p.charge = 0; }
  // ---- acid
  if (p.liquid && !G.ab.suit) { p.acidT++; if (p.acidT % 5 === 0) { hurt(1 + (p.acidT / 45 | 0), 0, true); flash([.6, 1, .1], .1); Snd.sfx.sizzle(cx); smoke(cx, p.y, 1, [.5, .8, .2], { vy: -.6 }); } if (p.acidT === 1) toast('ACID! Get out!'); } else p.acidT = 0; if (p.liquid && frame % 9 === 0) part({ x: cx + rand(-4, 4), y: p.y + 4, vy: -.6, life: 40, col: [.8, 1, .4], s: rand(1, 2), kind: 2, a: .6, wob: 2 });
  // ---- crew trail
  const mv = !trail[0] || Math.hypot(trail[0].x - cx, trail[0].y - fy) > .25, n = G.order.length, airB = Array.from({ length: n }, (_, i) => trail[Math.min(trail.length - 1, 13 * (i + 1))]).some(q => q && !q.g); if (mv || airB) { trail.unshift({ x: cx, y: fy, f: p.face, ph: p.ph, run: p.run, vy: p.vy, g: p.onGround, d: p.inDash, l: p.lean }); if (trail.length > 80) trail.length = 80; }
  if (frame % 8 === 0) { const x0 = Math.max(0, cam.x / TS | 0), y0 = Math.max(0, cam.y / TS | 0); for (let y = y0; y <= y0 + VH / TS && y < MH; y++) for (let x = x0; x <= x0 + VW / TS && x < MW; x++) explored[y * MW + x] = 1; }
}
const muzzle = (aim = P.aim) => aim < 0 ? [P.x + 5 + P.face, P.y - 7] : aim > 0 ? [P.x + 5 + P.face, P.y + 15] : [P.x + 5 + P.face * 13, P.y + 3];
function fire(big, aim = P.aim) {
  P.hot = 150;
  const [x, y] = muzzle(aim), a = aim < 0 ? -Math.PI / 2 : aim > 0 ? Math.PI / 2 : P.face > 0 ? 0 : Math.PI, sp = big ? 5.4 : 6.6, sx = aim > 0 && P.onGround ? P.y + 12 : y, pw = G.shop.pep ? 1.6 : 1;
  shots.push({ x, y: sx, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: big ? 8 : 3, life: big ? 62 : 34, big, dmg: (big ? 5 : 1) * pw, col: big ? COLS.pink : COLS.mag, hit: [] }); P.recoil = big ? 1.4 : .7;
  if (big) { Snd.sfx.big(x); trauma(.42); wave(x, y, .8, 5); ring(x, y, 26, COLS.pink, { life: 12 }); sparks(x, y, 16, COLS.pink, { ang: a, spread: .6, max: 5.5, grav: 0 }); glow(x, y, 38, [1, .8, 1], 7, 1.3); stop(2); if (!aim) P.vx -= P.face * 1.9; else if (aim > 0 && !P.onGround) P.vy = Math.min(P.vy, -2.2); buzz(18); }
  else { Snd.sfx.shoot(x); glow(x, y, 13, COLS.pink, 4, 1.1); sparks(x, y, 2, COLS.mag, { ang: a, spread: .5, max: 2.6, grav: 0, life: 14 }); trauma(.05); }
}
function breakBlock(tx, ty) {
  const ch = tileAt(tx, ty), c = ch === 'X' ? [.8, .4, 1] : [.6, .5, .42], x = tx * TS + 8, y = ty * TS + 8; grid[ty][tx] = '.'; G.broken.push(tx + ',' + ty); patchWorld(tx, ty); const i = blocks.findIndex(b => b.x === tx && b.y === ty); if (i >= 0) blocks.splice(i, 1);
  debris(x, y, ch === 'X' ? 12 : 9, c, { max: 4.4, s: 1.3 }); sparks(x, y, 9, ch === 'X' ? COLS.pink : COLS.amber, { max: 4 }); glow(x, y, 26, c, 8); smoke(x, y, 3, c.map(v => v * .4)); Snd.sfx.brk(x); trauma(.32);
}
function stepShots() {
  const A = shots; let n = 0; for (const s of A) {
    s.x += s.vx; s.y += s.vy; if (s.grav) s.vy += s.grav; s.life--; if (s.zig) s.y += Math.sin(s.life * .9) * 1.3; const tx = s.x / TS | 0, ty = s.y / TS | 0, ch = tileAt(tx, ty); if (s.big && frame % 2 === 0) embers(s.x, s.y, 2, COLS.pink, { max: .8, life: 26, r: 4 }); if (s.hostile && frame % 4 === 0) embers(s.x, s.y, 1, s.col, { max: .3, life: 18, s: .7 });
    if (isSolid(ch) || ch === '|') {
      s.life = 0; const bx = s.x - s.vx, by = s.y - s.vy; if (!s.hostile && !s.crew) { if (ch === 'x') breakBlock(tx, ty); else if (ch === 'X') { if (s.big) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (tileAt(tx + i, ty + j) === 'X') breakBlock(tx + i, ty + j); } else { Snd.sfx.tink(s.x); if (!G.ab.charge) toast('Crystal won\'t crack. Need more power.'); } } else if (ch === 'D') gateHint(); else if (ch === '|' && !G.seen.curt) { G.seen.curt = 1; toast(G.ab.dash ? 'DASH straight through it' : 'Laser curtain. You\'d have to be stupid fast.'); } }
      sparks(bx, by, s.big ? 16 : 4, s.col, { ang: Math.atan2(-s.vy, -s.vx), spread: 1, max: s.big ? 5 : 2.6 }); glow(bx, by, s.big ? 34 : 12, s.col, 6); if (s.big) { ring(bx, by, 26, COLS.pink, { life: 12 }); wave(bx, by, .5, 4); trauma(.25); } if (s.rock) debris(bx, by, 5, [.6, .42, .32]); continue;
    }
    if (s.hostile) { if (Math.abs(s.x - P.x - 5) < 5 + s.r * .7 && Math.abs(s.y - P.y - 7) < 7 + s.r * .7 && !P.inDash && P.inv <= 0) { s.life = 0; hurt(s.dmg, s.x - s.vx * 4); } }
    else {
      for (const e of enemies) { if (e.dead || e.st === 'gone' || s.hit && s.hit.includes(e)) continue; if (s.x > e.x - s.r && s.x < e.x + e.w + s.r && s.y > e.y - s.r && s.y < e.y + e.h + s.r) { const r = hitEnemy(e, s.dmg, s.vx, s.vy); if (!r) continue; if (r === 'block') { s.life = 0; if (!s.crew) shots.push({ ...s, vx: -s.vx * .7, vy: rand(-2, 2), life: 14, r: 2, dmg: 0, crew: 1, hit: enemies }); break; } sparks(s.x, s.y, s.big ? 12 : 5, s.col, { ang: Math.atan2(s.vy, s.vx), spread: .9 }); if (s.big) s.hit.push(e); else { s.life = 0; break; } } }
      if (s.life > 0 && boss && s.dmg) { const r = hitBoss(s); if (shots !== A) return; if (r) { if (r === 'block' && !s.big) hostile(s.x, s.y, Math.atan2(-s.vy, -s.vx) + rand(-.4, .4), 2.4, { col: COLS.violet, r: 2.6, life: 60, dmg: 5 }); s.life = 0; glow(s.x, s.y, s.big ? 36 : 12, s.col, 6); if (s.big) ring(s.x, s.y, 28, COLS.pink, { life: 12 }); } } }
    if (s.life > 0) A[n++] = s; } A.length = n;
}
function stepLoot() {
  let n = 0; const mag = G.shop.bag ? 96 : 30; if (coinT > 0 && --coinT === 0) coinK = 0;
  for (const o of pickups) { const dx = P.x + 5 - o.x, dy = P.y + 7 - o.y, d = Math.hypot(dx, dy); if (d < mag && o.life < 1480) { o.vx += dx / d * .42; o.vy += dy / d * .42; o.vx *= .9; o.vy *= .9; } else { o.vy = Math.min(o.vy + .15, 4); o.vx *= .98; } const nx = o.x + o.vx, ny = o.y + o.vy; if (isSolid(tileAt(nx / TS | 0, o.y / TS | 0))) o.vx *= -.5; else o.x = nx; if (isSolid(tileAt(o.x / TS | 0, ny / TS | 0)) || (o.vy > 0 && tileAt(o.x / TS | 0, ny / TS | 0) === '=' && o.y % TS < 6 && d > mag)) { o.vy *= -.45; o.vx *= .7; } else o.y = ny; o.life--;
    if (d < 13) { o.life = 0; if (o.t === 'o') { P.energy = Math.min(G.maxEnergy, P.energy + 14); Snd.sfx.heal(); embers(o.x, o.y, 8, COLS.heal, { max: 1.6 }); } else { G.shiny++; coinK++; coinT = 40; Snd.sfx.coin(o.x, coinK); sparks(o.x, o.y, 4, COLS.gold, { max: 2 }); } } if (o.life > 0) pickups[n++] = o; } pickups.length = n;
  n = 0; for (const f of falls) { if (f.tele > 0) { f.tele--; if (f.tele % 3 === 0) { debris(f.x + rand(-4, 4), f.y + 4, 1, [.6, .5, .5], { max: 1 }); } } else { f.vy = Math.min(f.vy + .24, 6); f.y += f.vy; f.rot = (f.rot || 0) + .06; const hit = isSolid(tileAt(f.x / TS | 0, (f.y + 7) / TS | 0)); if (hit && f.vy > 1.4) { f.dead = 1; debris(f.x, f.y, 10, f.col.map(c => c * .7)); sparks(f.x, f.y + 4, 6, f.col); smoke(f.x, f.y, 3, [.4, .36, .4]); Snd.sfx.thud(f.x); } else if (overlap({ x: f.x - 6, y: f.y - 6, w: 12, h: 12 }, P)) { if (P.inv <= 0 && !P.inDash) { hurt(f.dmg, f.x); f.dead = 1; debris(f.x, f.y, 8, f.col); } } if (f.y > cam.y + VH + 140) f.dead = 1; } if (!f.dead) falls[n++] = f; } falls.length = n;
  for (const it of items) if (!taken(it) && Math.abs(it.x - P.x - 5) < 14 && Math.abs(it.y - P.y - 7) < 16) collect(it);
}
const taken = it => it.type === 'F' ? G.fuel[it.id] : it.type === 'H' ? G.tanks[it.id] : it.type === 'C' ? G.tapes[it.n] : G.tape;
function collect(it) {
  const c = { F: COLS.gold, H: COLS.heal, V: COLS.white, C: COLS.pink }[it.type]; Snd.sfx.item(); ring(it.x, it.y, 46, c, { life: 26 }); wave(it.x, it.y, .8, 4); embers(it.x, it.y, 34, c, { max: 3, life: 60 }); glow(it.x, it.y, 60, c, 16, 1.2); stop(6);
  if (it.type === 'F') { G.fuel[it.id] = 1; banner(...SCRIPT.fuel(Object.keys(G.fuel).length, ['richie', 'eli', 'bigt'].every(k => G.crew[k]), G.other)); }
  else if (it.type === 'H') { G.tanks[it.id] = 1; G.maxEnergy += 50; P.energy = G.maxEnergy; banner('ENERGY TANK', 'Max energy +50. Fully recharged.'); }
  else if (it.type === 'C') { G.tapes[it.n] = 1; banner(...SCRIPT.cassette(it.n, Object.keys(G.tapes).length)); }
  else { G.tape = true; say(SCRIPT.tape(G.who), () => banner(...SCRIPT.tapeGift)); } save();
}
// ---------------- triggers
function objective() { return SCRIPT.objective(); }
function triggers() {
  const px = P.x + 5, py = P.y + 7, tx = px / TS | 0, ty = py / TS | 0, z = zoneAt(tx, ty); prompt_ = '';
  if (z !== zoneNow) { zonePrev = zoneNow; zoneNow = z; zoneFade = 1; Snd.ambience(z); if (!boss && !G.escape) zoneMusic(); if (!G.seen['z_' + z]) { G.seen['z_' + z] = 1; areaCard(ZP[z].name, ZP[z].sub); } }
  if (!G.ab.dj && !G.seen.cliff && tx > 87 && tx < 92 && ty > 14 && ty < 20) { G.seen.cliff = 1; say(SCRIPT.cliff(G.who)); }
  if (G.ab.charge && !G.seen.down && P.onGround && P.under === 'X') { G.seen.down = 1; toast('Hold DOWN + FIRE, let go to blast the floor'); }
  for (const k of ['richie', 'eli', 'bigt']) if (!G.crew[k] && Math.abs(npcs[k].x - px) < 22 && Math.abs(npcs[k].y - 8 - py) < 24) return rescue(k);
  if (!G.ab.dash && Math.abs(podPos.x - px) < 24 && Math.abs(podPos.y - 8 - py) < 26) { ring(podPos.x, podPos.y - 20, 60, COLS.cyan, { life: 26 }); Snd.sfx.item(); return say(SCRIPT.seth(G.who), () => { G.ab.dash = 1; save(); syncButtons(); banner(...SCRIPT.sethGift); }); }
  if (Math.abs(shopPos.x - px) < 46 && Math.abs(shopPos.y - 8 - py) < 24) { if (!G.seen.rp) { G.seen.rp = 1; save(); return say(SCRIPT.rp(G.who), openShop); } prompt_ = 'UP · ORDER SOMETHING'; if (pressed('up') && P.onGround) return say([SCRIPT.rpBack(G.who)], openShop); }
  let nb = null; for (const b of boxes) if (Math.abs(b.x - px) < 24 && Math.abs(b.y - 8 - py) < 24) nb = b; if (nb && nb !== nearBox && P.onGround) { nearBox = nb; useBox(nb); } else if (!nb) nearBox = null; if (nb && Object.keys(G.boxes).length > 1 && !boss) prompt_ = 'MAP · FAST TRAVEL';
  if (!G.gateOpen && tx >= 145 && tx <= 149 && ty > 109 && ty < 118) gateHint();
  if (!boss && !G.escape) for (const id in AR) { const a = AR[id]; if (!G.dead[id] && px > a.X0 + 34 && px < a.X1 - 34 && py > a.Y0 + 30 && py < a.Y1 && (id !== 'cop' || G.ab.dash)) return startBoss(id); }
  if (G.escape && Math.abs(px - (shipPos.x + 30)) < 46 && py > shipPos.y - 60 && py < shipPos.y + 6) startEnding();
}
function zoneMusic() { Snd.music(G.radio != null && G.tapes[G.radio] ? TAPES[G.radio].tr : zoneNow); }
function useBox(b) { const first = !G.boxes[b.id]; G.boxes[b.id] = 1; G.checkpoint = { x: b.x - 5, y: b.y - 14 }; const heal = P.energy < G.maxEnergy; P.energy = G.maxEnergy; save(); Snd.sfx.save(); ring(b.x, b.y - 12, 40, COLS.pink, { life: 24 }); embers(b.x, b.y - 12, 16, COLS.cyan, { max: 1.8 }); toast(first ? 'KSPC BOOMBOX · saved + recharged. Bugs hate this station.' : heal ? 'Saved + recharged' : 'Saved'); enemies.forEach(e => { if (e.dead && !e.minion && !near60(e)) Object.assign(e, makeEnemy(e.type, e.sx, e.sy)); }); }
function warpTo(b) { Snd.sfx.warp(); flash([.6, .9, 1], 1); P = Object.assign(newPlayer(b.x - 5, b.y - 14), { energy: P.energy }); trail = []; shots = []; pickups = []; nearBox = b; G.checkpoint = { x: b.x - 5, y: b.y - 14 }; snapCam(); ring(b.x, b.y - 8, 70, COLS.cyan, { life: 30 }); embers(b.x, b.y - 8, 40, COLS.cyan, { max: 3.4, life: 60 }); }
function gateHint() {
  if (G.gateOpen || state !== 'play') return; const c = ['richie', 'eli', 'bigt'].filter(k => G.crew[k]).length, f = Object.keys(G.fuel).length;
  if (c === 3 && f === 3) { G.gateOpen = true; save(); return say(SCRIPT.gateOpen(G.who, G.other), () => { for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (grid[y][x] === 'D') { grid[y][x] = '.'; debris(x * TS + 8, y * TS + 8, 9, [.7, .15, .3], { max: 4 }); patchWorld(x, y); } for (let i = blocks.length - 1; i >= 0; i--) if (blocks[i].ch === 'D') blocks.splice(i, 1); Snd.sfx.door(); Snd.sfx.boom(); trauma(.9); boomFx(146 * TS + 8, 114 * TS, 1.2, COLS.red); }); }
  if (!G.seen.gate) { G.seen.gate = 1; G.seen.nag = frame; return say(SCRIPT.gateFirst(G.who, G.other)); } if (G.seen.nag && Math.abs(frame - G.seen.nag) < 260) return; G.seen.nag = frame; Snd.sfx.nope(); toast(`SEALED · crew ${c}/3 · fuel ${f}/3`);
}
function rescue(k) {
  const W = G.who, n = npcs[k]; G.crew[k] = 1; G.order.push(k); G.checkpoint = { x: n.x - 5, y: n.y - 14 }; save(); Snd.sfx.item(); embers(n.x, n.y - 10, 40, COLS.white, { max: 3 }); ring(n.x, n.y - 10, 50, CREW[k].rgb, { life: 26 }); wave(n.x, n.y - 10, .8, 4); if (k === 'richie') debris(n.x, n.y - 14, 26, [.5, 1, .35], { max: 4 });
  const give = (ab, g) => () => { G.ab[ab] = 1; if (ab === 'suit') P.energy = G.maxEnergy; save(); syncButtons(); ring(P.x + 5, P.y + 7, 70, COLS.gold, { life: 30 }); banner(...g); }; say(SCRIPT[k](W), k === 'richie' ? give('dj', SCRIPT.richieGift) : k === 'eli' ? give('charge', SCRIPT.eliGift) : give('suit', SCRIPT.bigtGift));
}
function bossDown(id) { save(); if (id === 'queen') { G.crew.other = 1; G.order.push('other'); save(); debris(capturedPos.x, capturedPos.y - 16, 30, [1, .3, .4], { max: 4 }); ring(capturedPos.x, capturedPos.y - 14, 50, COLS.red); later.push({ t: 55, fn: () => say(SCRIPT.freed(G.who), () => say(SCRIPT.critical, startEscape)) }); return; } zoneMusic(); toast(`${BOSSES[id].name} DOWN`); }
// ---------------- the escape
const escTime = () => (G.easy ? 170 : 125) * 60;
function startEscape() {
  G.escape = true; G.escapeT = escTime(); lavaY = MH * TS + 60; const op = []; for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (grid[y][x] === 'G') { grid[y][x] = '.'; op.push([x, y]); if ((x + y) % 2) debris(x * TS + 8, y * TS + 8, 4, [.5, .42, .5], { max: 3.6 }); } op.filter((_, i) => i % 5 === 0).forEach(([x, y]) => patchWorld(x, y)); buildWorldTex(); for (let i = blocks.length - 1; i >= 0; i--) if (blocks[i].ch === 'G') blocks.splice(i, 1);
  enemies.forEach(e => { e.dead = true; e.respawn = 1e9; }); Snd.music('escape'); Snd.sfx.boom(); trauma(1); flash([1, .5, .2], .6); $('timer').hidden = false; banner(...SCRIPT.escape);
}
function stepEscape() {
  if (!G.escape) return; G.escapeT--; cam.tr = Math.max(cam.tr, .2); if (frame % 110 === 0) Snd.sfx.alarm(); if (frame % 70 === 0) Snd.sfx.rumble(P.x); const s = Math.max(0, Math.ceil(G.escapeT / 60)); $('timer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('timer').classList.toggle('hot', s <= 25);
  const inShaft = P.x < 10 * TS && P.y > 19 * TS; if (inShaft || lavaY < MH * TS) { lavaY -= G.easy ? .45 : .7; lavaY = Math.min(lavaY, P.y + VH * .85); lavaY = Math.max(lavaY, 21 * TS); }
  if (P.y + 12 > lavaY && P.x < 11 * TS) { P.inv = Math.min(P.inv, 0); hurt(22, P.x); P.vy = -8; P.canDouble = true; Snd.sfx.sizzle(P.x); } if (frame % 3 === 0) part({ x: cam.x + rand(0, VW), y: cam.y - 4, vx: rand(-.4, .4), vy: rand(1, 2.6), life: 130, col: COLS.amber, s: rand(.8, 1.8), a: .9 }); if (lavaY < cam.y + VH + 30 && frame % 2 === 0) { embers(rand(2 * TS, 10 * TS), lavaY, 1, COLS.amber, { ang: -Math.PI / 2, spread: .4, max: 3, grav: .05, life: 60 }); }
  if (frame % (inShaft ? 52 : 40) === 0) { const x = inShaft ? rand(2.4 * TS, 9.6 * TS) : P.x + rand(-110, 110); falls.push({ x, y: cam.y - 14, vy: 0, tele: 0, k: 'rockFall', dmg: 10, col: COLS.amber }); } if (zoneNow === 'surface' && frame % 34 === 0) { const x = cam.x + rand(0, VW); boomFx(x, 20 * TS, rand(.5, 1.1), COLS.amber); embers(x, 20 * TS, 26, COLS.amber, { ang: -Math.PI / 2, spread: .3, max: 7, grav: .1, life: 70 }); Snd.sfx.boom(); }
  if (G.escapeT <= 0) { flash([1, 1, 1], 1); die(true); }
}
// ---------------- death
function die(planet) {
  if (P.dead) return; P.dead = true; state = 'dead'; G.deaths++; Snd.sfx.boom(); boomFx(P.x + 5, P.y + 7, 1.5, hero()); debris(P.x + 5, P.y + 7, 22, hero(), { max: 5 }); buzz(120); $('deadmsg').textContent = planet ? 'THE PLANET WON' : 'SUIT FAILURE'; $('deadsub').textContent = planet ? 'Left out of the arena, then climb. Try again.' : boss ? `${boss.B.name} says hi.` : pickOf(['Walk it off.', 'Rich says that looked like it hurt.', 'The boombox remembers you.', 'Shake it off, dude.']); setTimeout(() => showScreen('dead'), 550); setTimeout(respawn, 2100);
}
function respawn() {
  showScreen(null); shots = []; falls = []; pickups = []; beams = []; quakes = []; spikesUp = []; cam.tz = 1; cam.zoom = 1; const lost = boss && boss.id; if (boss) { setDoors(boss.ar, false); boss = null; $('bossbar').hidden = true; } enemies = enemies.filter(e => !e.minion);
  if (G.escape) { G.escapeT = escTime(); lavaY = MH * TS + 60; P = newPlayer(15 * TS, 130 * TS); P.face = -1; } else { P = G.dead.queen ? newPlayer(15 * TS, 130 * TS) : newPlayer(G.checkpoint.x, G.checkpoint.y); enemies.forEach(e => { if (e.dead) Object.assign(e, makeEnemy(e.type, e.sx, e.sy)); }); }
  trail = []; snapCam(); state = 'play'; flash([.02, .01, .05], 1); zoneNow = zoneAt((P.x + 5) / TS | 0, (P.y + 7) / TS | 0); Snd.ambience(zoneNow); if (!G.escape) zoneMusic(); if (lost) { const n = G.seen['x_' + lost] = (G.seen['x_' + lost] || 0) + 1; if (!G.easy && n % 3 === 2) toast('Rough one. Easy mode is in the pause menu.'); } save();
}
// ---------------- crew
const crewList = () => G.order.map(k => k === 'other' ? G.other : k), crewPos = i => trail[Math.min(trail.length - 1, 13 * (i + 1))];
let barkT = 700, barkNow = null;
function bark(set, force) { if ((barkT > 0 && !force) || !G.order.length || state !== 'play') return; const L = crewList(), c = (SCRIPT.barks[set] || []).filter(b => L.includes(b[0]) && barkNow !== b); if (!c.length) return; const b = pickOf(c); barkNow = b; barkT = set === 'fight' ? 900 : 1300; showBark(b[0], b[1], L.indexOf(b[0])); }
function stepCrew() {
  if (barkT > 0) barkT--; if (G.escape) { if (frame % 500 === 90) bark('shaft', true); } else if (boss) { if (frame % 700 === 350) bark('fight'); } else if (intensity < .1 && barkT <= 0 && P.idle < 600 && Math.random() < .01) bark(zoneNow);
  crewList().forEach((who, i) => { if (frame % 66 !== (i * 17) % 66) return; const q = crewPos(i); if (!q) return; let t = null, bd = 150; for (const e of enemies) { if (e.dead || e.type === 'k' || !near60(e)) continue; const d = Math.hypot(e.x - q.x, e.y - q.y); if (d < bd && losClear(q.x, q.y - 10, e.x + e.w / 2, e.y + e.h / 2)) { bd = d; t = [e.x + e.w / 2, e.y + e.h / 2]; } } if (!t && boss && !boss.dying && boss.y < boss.ar.Y1) t = [boss.x, boss.y - (boss.id === 'cop' ? 40 : 0)]; if (!t || Math.hypot(t[0] - q.x, t[1] - q.y) > 230) return; const a = Math.atan2(t[1] - q.y + 10, t[0] - q.x); q.f = Math.cos(a) > 0 ? 1 : -1; shots.push({ x: q.x + Math.cos(a) * 9, y: q.y - 11 + Math.sin(a) * 9, vx: Math.cos(a) * 4.6, vy: Math.sin(a) * 4.6, r: 2.4, life: 50, dmg: .4, col: CREW[who].rgb, crew: 1 }); glow(q.x + Math.cos(a) * 9, q.y - 11 + Math.sin(a) * 9, 8, CREW[who].rgb, 4); });
}
// ---------------- one tick
let hitSkip = 0; const later = []; // delayed story beats, counted in play frames so pausing can never skip one
function update() {
  pollPad(); if (hitstop > 0 && state === 'play') { hitstop--; return; } if (slowmo && state === 'play' && (hitSkip ^= 1)) return;
  frame++; T = frame / 60; Object.assign(prev, input); for (const k of KEYS) { input[k] = kb[k] || tc[k] || gp[k] || tap[k] ? 1 : 0; if (tap[k] && prev[k]) prev[k] = 0; tap[k] = 0; }
  if (state === 'play') { G.time++; slowmo = 0; stepHero(); if (state === 'play') { stepEnemies(); stepShots(); stepLoot(); stepHazards(); stepSpikesUp(); stepBoss(); stepCrew(); stepEscape(); if (state === 'play') triggers(); if (state === 'play' && later.length && --later[0].t <= 0) later.shift().fn(); } }
  if (state === 'play' || state === 'dead') { stepCam(); ambient(zoneNow); } if (state === 'dialog' && P && !scene) stepCam(); stepFx(); for (const b of blocks) if (b.k) b.k *= .9; if (zoneFade > 0) zoneFade = Math.max(0, zoneFade - .025); alarm += ((G && G.escape ? 1 : 0) - alarm) * .03;
  if (state === 'dialog') tickDialog(); if (toastT > 0 && --toastT === 0) $('toast').classList.remove('show'); if (state === 'dialog' || state === 'banner') { if (pressed('jump') || pressed('fire')) advance(); } if (P && !scene) syncHUD();
}
// ---------------- draw the world
const GLOWS = { frond: [[0, -18], 40, [.25, 1, .8], .55], bulb: [[0, -14], 44, [1, .5, .85], .8], shroomA: [[0, -11], 58, [.2, .85, 1], .95], shroomB: [[0, -18], 78, [.25, .6, 1], 1], shroomC: [[0, -6], 40, [.3, 1, .9], .8], shroomD: [[0, -13], 58, [.75, 1, .25], .85], worm: [[0, 29], 52, [.4, .95, 1], .9], vine: [[0, 42], 32, [.7, 1, .4], .55], drip: [[0, 14], 32, [.7, 1, .2], .6], pod: [[0, -6], 44, [.75, 1, .25], .7], crysA: [[0, -14], 70, [1, .45, .95], .95], crysB: [[0, -8], 54, [.5, .45, 1], .85], crysC: [[0, -16], 76, [1, .4, .85], .95], crysD: [[0, 12], 56, [.75, .45, 1], .8], iceA: [[0, -10], 50, [.5, .85, 1], .6], iceB: [[0, -8], 42, [.5, .85, 1], .55], sign: [[0, -18], 66, [1, .35, .8], .95], lamp: [[0, 18], 110, [1, .82, .58], 1.15, 1], cable: [[3, 25], 32, [1, .55, .2], .6], egg: [[0, -7], 44, [1, .45, .2], .8], eggB: [[0, -6], 50, [1, .4, .2], .75], sac: [[0, 16], 54, [1, .5, .25], .85], tendril: [[0, 20], 34, [1, .35, .25], .45], planter: [[0, -4], 30, [1, .3, .7], .4], fern: [[0, -9], 20, [.4, 1, .8], .3] };
const inView = (x, y, m = 40) => x > cam.x - m && x < cam.x + VW + m && y > cam.y - m && y < cam.y + VH + m;
function drawWorld() {
  const cx = cam.x + cam.kx, cy = cam.y + cam.ky; R.begin(cx, cy); const S = (n, x, y, o = {}) => R.sprite(SPR[n], x, y, o);
  // ---- scenery
  for (const d of decor) { if (!inView(d.x, d.y, 60)) continue; const s = Math.sin(T * 1.3 + d.p) * .05 + Math.sin(T * .47 + d.x * .02) * .04, near = clamp(1 - Math.abs(P.x + 5 - d.x) / 16, 0, 1) * (Math.abs(P.y + 7 - d.y) < 30 ? 1 : 0), soft = /frond|fern|vine|worm|tendril|cable|bulb|lamp|sac/.test(d.k); S(d.k, d.x, d.y, { sx: d.s * d.f, sy: d.s, skew: soft ? (d.ceil ? -1 : 1) * (s * 1.4 + near * clamp(P.vx, -2, 2) * .16) : 0 }); const g = GLOWS[d.k]; if (g) R.light(d.x + g[0][0] * d.s, d.y + g[0][1] * d.s, g[1] * (.85 + d.s * .3), g[2], g[3] * (.88 + .12 * Math.sin(T * 1.7 + d.p)), g[4]); }
  for (const p of plats) { if (!inView(p.x + p.n * 8, p.y, p.n * 9 + 20)) continue; const k = { mall: 'platMetal', frost: 'platIce', hive: 'platFlesh' }[p.z] || 'platRock'; for (let i = 0; i < p.n; i++) S(k, p.x + i * TS, p.y, { sx: 1.02 }); if (p.z === 'mall') R.light(p.x + p.n * 8, p.y + 4, 40 + p.n * 6, [1, .3, .75], .5); }
  for (const s of spikes) if (inView(s.x, s.y)) { S('spike', s.x + 8, s.y + TS, {}); if (s.r > .5) R.light(s.x + 8, s.y + 6, 26, COLS.red, .4); }
  for (const b of blocks) {
    const x = b.x * TS + 8, y = b.y * TS + 8; if (!inView(x, y)) continue; if (b.ch === 'X') { const tw = Math.max(0, Math.sin(T * 1.8 + b.x * 1.7 + b.y * 2.3)); S('blockX', x, y, { em: .8 + tw * .8 }); if ((b.x + b.y) % 2 === 0) R.light(x, y, 40, [.8, .35, 1], .55 + tw * .3); if (tw > .985) part({ x: x + rand(-5, 5), y: y + rand(-5, 5), life: 16, s: 6, kind: 5, col: COLS.white, a: .9 }); }
    else if (b.ch === 'x') S('blockx', x, y); else if (b.ch === 'G') S('blockG', x, y); else if (b.ch === 'o') { const k = b.k || 0; S('bounce', x, y - 8 + k * 5, { sx: 1 + k * .3, sy: 1 - k * .45 }); R.light(x, y - 10, 54, COLS.pink, .8 + k); } else if (b.ch === 'D') { const q = .5 + .5 * Math.sin(T * 2.6 + b.y); S('blockD', x, y, { sx: 1 + q * .05, em: .5 + q }); R.light(x, y, 44, COLS.red, .5 + q * .5); }
    else if (b.ch === '|') { const q = .75 + .25 * Math.sin(T * 30 + b.y * 2); R.part(x, y, 3.2, 8, 0, 1, .2, .65, .5 * q, 6, 0); R.part(x, y, 1.1, 8, 0, 1.4, .9, 1.2, 1 * q, 6, 0); R.part(x + Math.sin(T * 9 + b.y) * 2, y, .7, 8, 0, 1, .5, .9, .6, 6, 0); R.light(x, y, 52, COLS.mag, .55 * q); }
  }
  const x0 = cam.x / TS | 0, y0 = cam.y / TS | 0; for (let y = y0; y <= y0 + VH / TS + 1; y++) for (let x = x0; x <= x0 + VW / TS + 1; x++) { const c = tileAt(x, y); if (c === '<' || c === '>') { S('conv', x * TS, y * TS); const d = c === '>' ? 1 : -1, ph = ((T * 1.6 * d) % 1 + 1) % 1; R.part(x * TS + ph * TS, y * TS + 1.6, 2, .7, 0, 1, .7, .25, .9, 6, 0); } }
  // ---- props
  if (inView(shipPos.x + 30, shipPos.y - 20, 90)) { S('ship', shipPos.x + 34, shipPos.y + 1); R.light(shipPos.x + 58, shipPos.y - 40, 90, [.4, .85, 1], .9); R.light(shipPos.x + 34, shipPos.y - 6, 100, [1, .85, .9], .7); if (G.escape) { R.light(shipPos.x - 24, shipPos.y - 20, 90, COLS.cyan, 1.4); if (frame % 2 === 0) embers(shipPos.x - 20, shipPos.y - 20, 2, COLS.cyan, { ang: Math.PI, spread: .2, max: 4 }); } }
  if (inView(wreckPos.x, wreckPos.y, 80)) { S('wreck', wreckPos.x, wreckPos.y + 2); R.light(wreckPos.x + 6, wreckPos.y - 16, 70, COLS.amber, .8 + Math.random() * .3); if (state === 'play' && frame % 7 === 0) smoke(wreckPos.x + 6, wreckPos.y - 22, 1, [.13, .11, .15], { s: 1.7, vy: -.7, vx: .2, life: 110, a: .5 }); if (frame % 16 === 0) embers(wreckPos.x + 6, wreckPos.y - 18, 1, COLS.amber, { ang: -1.57, max: 1.4 }); }
  for (const b of boxes) if (inView(b.x, b.y, 60)) { const on = G.boxes[b.id], q = Math.pow(Math.max(0, 1 - Snd.beat() * 2.4), 2) * (on ? 1 : .3); S('boombox', b.x, b.y + 1, { sx: 1 + q * .05, sy: 1 - q * .04, em: on ? 1 + q * .9 : .35 }); R.light(b.x, b.y - 14, 80, on ? COLS.pink : [.5, .5, .7], on ? .8 + q * .7 : .35, 1); if (on && frame % 46 === 0) part({ x: b.x + rand(-9, 9), y: b.y - 22, vx: rand(-.2, .2), vy: -.45, life: 80, s: 3, kind: 5, col: pickOf([COLS.pink, COLS.cyan]), a: .9, wob: rand(1, 9) }); }
  if (inView(shopPos.x, shopPos.y, 100)) { S('pizzaTruck', shopPos.x, shopPos.y + 1); R.light(shopPos.x - 7, shopPos.y - 28, 90, [1, .7, .4], 1.3, 1); R.light(shopPos.x - 7, shopPos.y - 52, 60, COLS.gold, .8); drawHero('rp', shopPos.x + 52, shopPos.y, { face: P.x > shopPos.x + 52 ? 1 : -1, gun: false, seed: 3, k: 1.05, arms: G.seen.rp ? null : 'up' }); if (frame % 22 === 0) smoke(shopPos.x - 30, shopPos.y - 46, 1, [.7, .7, .75], { vy: -.5, s: .8, a: .18 }); }
  if (inView(podPos.x, podPos.y, 70)) { S('supply', podPos.x, podPos.y + 1); const q = Math.max(0, Math.sin(T * 4)); R.light(podPos.x, podPos.y - 44, 90, G.ab.dash ? COLS.cyan : COLS.red, .3 + q); if (!G.ab.dash) R.part(podPos.x, podPos.y - 140, 100, 3 + q * 3, Math.PI / 2, .3, .7, 1, .25 + q * .15, 3, 0); }
  for (const it of items) { if (taken(it) || !inView(it.x, it.y)) continue; const y = it.y + Math.sin(T * 2.6 + it.x) * 2.6, q = .85 + .15 * Math.sin(T * 5), K = { F: ['fuel', COLS.gold], H: ['tank', COLS.heal], V: ['tape', [.8, .8, 1]], C: ['cass', COLS.pink] }[it.type]; R.part(it.x, y, 22 * q, 22 * q, 0, K[1][0], K[1][1], K[1][2], .3, 0, 0); S(K[0], it.x, y, { rot: Math.sin(T * 1.7 + it.y) * .12, sx: it.type === 'C' ? Math.cos(T * 1.4) : 1 }); R.light(it.x, y, 84, K[1], 1.1 * q, 1); if (frame % 14 === 0) embers(it.x + rand(-7, 7), y + 6, 1, K[1], { ang: -1.57, max: .8, life: 50 }); }
  for (const o of pickups) { if (!inView(o.x, o.y) || (o.life < 120 && frame % 8 < 4)) continue; S(o.t === 'o' ? 'orb' : 'shiny', o.x, o.y, { sx: o.t === 'o' ? 1 : Math.cos(T * 6 + o.x) }); const c = o.t === 'o' ? COLS.heal : COLS.gold; R.part(o.x, o.y, 6, 6, 0, c[0], c[1], c[2], .5, 0, 0); R.light(o.x, o.y, 24, c, .5); }
  drawStranded(); for (const e of enemies) if (!e.dead && inView(e.x, e.y, 60)) drawEnemy(e); drawBossDoors(); drawBoss(); for (const f of falls) { S(f.k, f.x + (f.tele > 0 ? rand(-1, 1) : 0), f.y, { rot: f.rot || 0, sx: .9, sy: .9 }); R.light(f.x, f.y, 34, f.col, .7); }
  // ---- crew + player
  const L = crewList(); for (let i = L.length - 1; i >= 0; i--) { const q = crewPos(i); if (!q) continue; drawHero(L[i], q.x, q.y, { face: q.f, ph: q.ph, run: q.g ? (P.idle > 3 ? 0 : q.run) : 0, vy: q.vy, ground: q.g, dash: q.d, lean: q.l, gun: intensity > .25 || !!boss, seed: i * 2 }); R.light(q.x, q.y - 10, 46, CREW[L[i]].rgb, .45); }
  for (const g of ghosts) drawHero(g.who, g.x, g.y, { face: g.face, ground: false, dash: 1, lean: .62, a: g.life / 12 * .5, flash: .6, tint: [.3, .8, 1], em: 0 });
  if (!P.dead) { const blink = P.inv > 0 && P.inv < 66 && !P.inDash && frame % 6 < 2, x = P.x + 5, y = P.y + 14, ch = P.charge > 9 ? clamp((P.charge - 9) / ((G.shop.esp ? 20 : 38) - 9), 0, 1) : 0; if (!blink) drawHero(G.who, x, y, { face: P.face, ph: P.ph, run: P.run, vy: P.vy, ground: P.onGround, aim: P.charge > 9 && P.chargeAim != null ? P.chargeAim : P.aim, dash: P.inDash, lean: P.lean, sq: P.sq, recoil: P.recoil, flash: P.hurtT > 0 ? .8 : ch >= 1 && frame % 6 < 2 ? .35 : 0, nod: P.idle > 240 ? Math.sin(Snd.beat() * 6.28) * .12 : 0 }); R.light(x + P.face * 10, y - 12, 158, [1, .93, .82], 1.15, 1); R.light(x, y - 8, 60, [.8, .85, 1], .5);
    if (ch > 0) { const m = muzzle(P.chargeAim == null ? P.aim : P.chargeAim), r = 3 + ch * 6 + Math.sin(T * 40) * ch; R.part(m[0], m[1], r * 2.4, r * 2.4, 0, 1, .35, .85, .7 * ch, 0, 0); R.part(m[0], m[1], r * .7, r * .7, 0, 1.4, 1.1, 1.3, 1.1, 1, 0); R.part(m[0], m[1], r * 2.8, r * 2.8, T * 3, 1, .7, 1, ch * .7, 5, 0); R.light(m[0], m[1], 50 + ch * 90, COLS.pink, .6 + ch * 1.2, 1); } }
  // ---- shots
  for (const s of shots) { if (!inView(s.x, s.y)) continue; const a = Math.atan2(s.vy, s.vx), c = s.col; if (s.big) { const q = 1 + Math.sin(T * 50) * .1; R.part(s.x, s.y, 24 * q, 24 * q, 0, c[0], c[1], c[2], .75, 0, 0); R.part(s.x - Math.cos(a) * 14, s.y - Math.sin(a) * 14, 26, 9, a, c[0], c[1], c[2], .9, 3, 0); R.part(s.x, s.y, 6.5, 6.5, 0, 1.5, 1.2, 1.5, 1.3, 1, 0); R.part(s.x, s.y, 20, 20, T * 9, 1, .8, 1, .8, 5, 0); R.light(s.x, s.y, 170, c, 2, 1); } else if (s.hostile) { const q = 1 + Math.sin(T * 24 + s.x) * .14; R.part(s.x, s.y, s.r * 3.4 * q, s.r * 3.4 * q, 0, c[0], c[1], c[2], .7, 0, 0); if (s.bolt || s.zig || s.shard) R.part(s.x, s.y, s.r * 4, s.r * 1.1, a, c[0] + .3, c[1] + .3, c[2] + .3, 1.3, 3, 0); if (s.rock) S('rockFall', s.x, s.y, { rot: T * 6, sx: .6, sy: .6 }); else R.part(s.x, s.y, s.r * .75, s.r * .75, 0, 1.3, 1.25, 1.1, 1.2, 1, 0); R.light(s.x, s.y, 66, c, 1.1, s.r > 4); } else { const k = s.crew ? .7 : 1; R.part(s.x - Math.cos(a) * 5, s.y - Math.sin(a) * 5, 13 * k, 3.4 * k, a, c[0], c[1], c[2], 1, 3, 0); R.part(s.x, s.y, 4.4 * k, 1.5 * k, a, 1.5, 1.3, 1.5, 1.3, 3, 0); R.part(s.x, s.y, 9 * k, 9 * k, 0, c[0], c[1], c[2], .5, 0, 0); if (!s.crew) R.light(s.x, s.y, 76, c, .95, 1); else R.light(s.x, s.y, 36, c, .6); } }
  drawHazards(); drawParts();
  for (const f of fgArt) { const x = f.x + (f.x - cam.x - VW / 2) * .5, y = f.y + (f.y - cam.y - VH / 2) * .25; if (x < cam.x - 120 || x > cam.x + VW + 120 || y < cam.y - 130 || y > cam.y + VH + 130) continue; if (Math.hypot(x - P.x, y - P.y) < 70) continue; const s = SPR[f.k]; R.silhouette(s, x, y, f.s, f.f, [.012, .008, .02], .82, 2.6); }
  const ps = pools.filter(p => p.x1 > cam.x - 4 && p.x0 < cam.x + VW + 4 && p.y1 > cam.y && p.y0 < cam.y + VH + 8); if (G.escape && lavaY < cam.y + VH + 20) { ps.unshift({ x0: 0, x1: 10 * TS + 4, y0: lavaY, y1: lavaY + 900, col: [1.5, .5, .1] }); for (let i = 0; i < 4; i++) R.light(32 + i * 36, lavaY - 4, 130, [1, .45, .1], 1.6, 1); R.part(80, lavaY + 4, 90, 26, 0, 1, .4, .08, .5, 0, 0); } for (const p of ps) if (p.open) for (let x = Math.max(p.x0, Math.floor((cam.x - 40) / 48) * 48); x < Math.min(p.x1, cam.x + VW + 40); x += 48) R.light(x + 24, p.y0 - 2, 74, COLS.lime, .75 + .15 * Math.sin(T * 2 + x));
  const lowE = P.energy < 30 && !P.dead ? .1 + .09 * Math.sin(T * 7) : 0, z = ZP[zoneNow];
  R.end({ t: T, z0: ZI[zonePrev || zoneNow], z1: ZI[zoneNow], zf: zoneFade, alarm, dark: 1, pools: ps, waves, rip: rips, flash: flashA > 0 ? [...flashC, Math.min(1, flashA)] : lowE ? [.8, .02, .08, lowE] : [0, 0, 0, 0], ab: aberr + alarm * .0012, haze: alarm * (zoneNow === 'shaft' ? 1.3 : .5), sat: P.dead ? .35 : 1.1, grade: z.grade.map((v, i) => v * [1 + alarm * .12, 1 - alarm * .06, 1 - alarm * .1][i]) });
}
function drawStranded() {
  const r = npcs.richie, e = npcs.eli, t = npcs.bigt, f = n => (P.x > n.x ? 1 : -1);
  if (!G.crew.richie && inView(r.x, r.y, 60)) { drawHero('richie', r.x, r.y - 9 + Math.sin(T * 2) * .8, { face: f(r), ground: false, vy: Math.sin(T * 9) * 4, gun: false, arms: 'up', seed: 1 }); R.sprite(SPR.goo, r.x, r.y + 1, { sx: 1 + Math.sin(T * 2.4) * .04, sy: 1 - Math.sin(T * 2.4) * .04 }); R.light(r.x, r.y - 18, 90, [.55, 1, .35], 1, 1); npcSay(r, 'HELP, DUDE!', 0); }
  if (!G.crew.eli && inView(e.x, e.y, 60)) { drawHero('eli', e.x, e.y, { face: Math.sin(T * 1.1) > 0 ? 1 : -1, gun: false, katana: true, seed: 2 }); R.light(e.x, e.y - 14, 86, CREW.eli.rgb, .9, 1); if (frame % 40 === 0) sparks(e.x + rand(-12, 12), e.y - 14, 5, COLS.cyan); npcSay(e, 'HI-YAH.', 1); }
  if (!G.crew.bigt && inView(t.x, t.y, 60)) { drawHero('bigt', t.x, t.y, { face: f(t), gun: false, seed: 3, k: 1.08 }); R.sprite(SPR.flask, t.x + 15, t.y, {}); R.light(t.x + 14, t.y - 8, 60, COLS.lime, .9); R.light(t.x, t.y - 14, 80, CREW.bigt.rgb, .8, 1); if (frame % 12 === 0) part({ x: t.x + 15, y: t.y - 12, vy: -.5, vx: rand(-.2, .2), life: 50, col: COLS.lime, s: 1.6, kind: 2, a: .8 }); npcSay(t, 'BROWN TOWN!', 2); }
  if (!G.crew.other && inView(capturedPos.x, capturedPos.y, 60)) { const c = capturedPos; drawHero(G.other, c.x, c.y - 9, { face: 1, ground: false, vy: Math.sin(T * 7) * 3, gun: false, arms: 'up' }); R.sprite(SPR.gooRed, c.x, c.y + 1, { sx: 1 + Math.sin(T * 2) * .04 }); R.light(c.x, c.y - 18, 90, COLS.red, .9, 1); }
}
