// ---------- PHYSICS: pure movement code, shared by the game and the map verifier (tools/verify.js) ----------
const TS = 16;
const SOLID = '#XxDGBi<>o';
const isSolid = ch => SOLID.includes(ch);
const PH = {
  g: 0.3, gHang: 0.17, fall: 5.6, run: 1.95, acc: 0.42, airAcc: 0.32, dec: 0.5,
  jump: -5.55, djump: -5.25, cut: -2, bounce: -8.6, coyote: 7, buffer: 8,
  dash: 5.6, dashT: 11, dashCd: 26,
};
function newBody(x, y) {
  return { x, y, w: 10, h: 14, vx: 0, vy: 0, face: 1, onGround: false, coyote: 0, jumpBuf: 0, canDouble: false,
    liquid: false, dropping: 0, dashT: 0, dashCd: 0, airDash: true, jumpHeld: false, spike: false, under: '.' };
}
// axis-separated tile collision. o.oneway: land on '='. o.phase: pass through '|' curtains.
function moveBody(b, tile, o = {}) {
  const sol = ch => SOLID.includes(ch) || (ch === '|' && !o.phase);
  b.x += b.vx; b.hitX = 0;
  const y0 = Math.floor(b.y / TS), y1 = Math.floor((b.y + b.h - 0.01) / TS);
  if (b.vx > 0) {
    const tx = Math.floor((b.x + b.w - 0.01) / TS);
    for (let ty = y0; ty <= y1; ty++) if (sol(tile(tx, ty))) {
      // pop over a lip that is only a few pixels too high
      if (o.lip && ty === y1 && b.y + b.h - ty * TS <= 4 && y0 < y1 && !sol(tile(tx, ty - 1)) && b.vy >= -1) { b.y = ty * TS - b.h; break; }
      b.x = tx * TS - b.w; b.vx = 0; b.hitX = 1; break;
    }
  } else if (b.vx < 0) {
    const tx = Math.floor(b.x / TS);
    for (let ty = y0; ty <= y1; ty++) if (sol(tile(tx, ty))) {
      if (o.lip && ty === y1 && b.y + b.h - ty * TS <= 4 && y0 < y1 && !sol(tile(tx, ty - 1)) && b.vy >= -1) { b.y = ty * TS - b.h; break; }
      b.x = (tx + 1) * TS; b.vx = 0; b.hitX = -1; break;
    }
  }
  const prevBottom = b.y + b.h;
  b.y += b.vy; b.onGround = false; b.hitCeil = false;
  const x0 = Math.floor(b.x / TS), x1 = Math.floor((b.x + b.w - 0.01) / TS);
  if (b.vy > 0) {
    const ty = Math.floor((b.y + b.h - 0.01) / TS);
    for (let tx = x0; tx <= x1; tx++) {
      const ch = tile(tx, ty);
      if (sol(ch) || (o.oneway && ch === '=' && prevBottom <= ty * TS + 0.5 && !b.dropping)) { b.y = ty * TS - b.h; b.landV = b.vy; b.vy = 0; b.onGround = true; b.under = ch; if (ch === 'o') break; }
    }
  } else if (b.vy < 0) {
    const ty = Math.floor(b.y / TS);
    let hit = false; for (let tx = x0; tx <= x1; tx++) if (sol(tile(tx, ty))) hit = true;
    if (hit) {
      // corner correction: slide around a corner you only clipped
      if (o.lip) for (const dx of [-5, 5]) {
        const a = Math.floor((b.x + dx) / TS), c = Math.floor((b.x + dx + b.w - 0.01) / TS);
        if (!sol(tile(a, ty)) && !sol(tile(c, ty)) && !sol(tile(a, ty + 1)) && !sol(tile(c, ty + 1))) { b.x += dx; return; }
      }
      b.y = (ty + 1) * TS; b.vy = 0; b.hitCeil = true;
    }
  }
}
// One 60 Hz player step. I = {left,right,up,down,jump,jumpP,dashP}. ab = {dj,dash,suit}. Returns event names.
function stepPlayer(p, I, ab, tile) {
  const ev = [];
  const liquid = tile(Math.floor((p.x + 5) / TS), Math.floor((p.y + 9) / TS)) === '~';
  if (liquid !== p.liquid) { ev.push(liquid ? 'splash' : 'unsplash'); p.liquid = liquid; if (liquid) p.vy *= 0.4; }
  const mx = (I.right ? 1 : 0) - (I.left ? 1 : 0);
  if (mx && p.dashT <= 0) p.face = mx;
  if (p.dashCd > 0) p.dashCd--;
  if (p.stun > 0) p.stun--;
  // dash
  if (ab.dash && I.dashP && p.dashT <= 0 && p.dashCd <= 0 && (p.onGround || p.airDash || liquid)) {
    p.dashT = PH.dashT; p.dashCd = PH.dashCd + PH.dashT; p.dashDir = mx || p.face; p.face = p.dashDir; if (!p.onGround) p.airDash = false; ev.push('dash');
  }
  if (I.jumpP) p.jumpBuf = PH.buffer; else p.jumpBuf--;
  if (p.dropping > 0) p.dropping--;
  if (p.dashT > 0) {
    p.dashT--; p.vx = p.dashDir * PH.dash * (liquid ? 0.7 : 1); p.vy = 0;
    const was = p.onGround; moveBody(p, tile, { oneway: true, phase: true, lip: true }); if (was) p.onGround = true;
    if (p.hitX) p.dashT = 0;
    if (p.dashT === 0) { // never end a dash inside a curtain
      const cx = [p.x, p.x + p.w - 0.01].map(v => Math.floor(v / TS)), cy = [p.y, p.y + p.h - 0.01].map(v => Math.floor(v / TS));
      if (cx.some(x => cy.some(y => tile(x, y) === '|'))) p.dashT = 1; else p.vx = p.dashDir * PH.run * 1.15;
    }
    if (p.jumpBuf > 0 && (p.onGround || (ab.dj && p.canDouble)) && !p.dashT) {} else { p.inDash = true; return ev; }
  }
  p.inDash = false;
  const u = p.under, ice = p.onGround && u === 'i';
  const top = liquid ? 1.25 : ice ? 2.35 : PH.run;
  let acc = p.onGround ? (mx ? PH.acc : PH.dec) : PH.airAcc;
  if (ice) acc = mx ? 0.075 : 0.03;
  if (!(p.stun > 0)) p.vx += Math.max(-acc, Math.min(acc, mx * top - p.vx));
  if (p.onGround) { p.coyote = PH.coyote; p.canDouble = true; p.airDash = true; } else p.coyote--;
  const hang = Math.abs(p.vy) < 0.9 && I.jump && !p.onGround;
  p.vy += liquid ? 0.1 : hang ? PH.gHang : PH.g; p.vy = Math.min(p.vy, liquid ? 1.4 : PH.fall);
  if (p.jumpBuf > 0) {
    if (liquid) { // strokes underwater, a real leap at the surface
      const surf = tile(Math.floor((p.x + 5) / TS), Math.floor((p.y - 3) / TS)) !== '~';
      p.vy = surf ? -4.9 : -2.9; p.jumpBuf = 0; p.canDouble = true; p.airDash = true; ev.push('swim'); }
    else if (p.coyote > 0) {
      if (I.down && p.under === '=' && p.onGround) { p.dropping = 10; p.jumpBuf = 0; p.coyote = 0; ev.push('drop'); }
      else { p.vy = PH.jump; p.coyote = 0; p.jumpBuf = 0; p.jumpHeld = true; ev.push('jump'); }
    } else if (ab.dj && p.canDouble) { p.vy = PH.djump; p.canDouble = false; p.jumpBuf = 0; p.jumpHeld = true; ev.push('djump'); }
  }
  if (!I.jump && p.jumpHeld && p.vy < PH.cut) { p.vy = PH.cut; p.jumpHeld = false; }
  if (p.vy >= 0) p.jumpHeld = false;
  const air = !p.onGround, conv = p.onGround ? (u === '>' ? 0.95 : u === '<' ? -0.95 : 0) : 0;
  p.vx += conv; moveBody(p, tile, { oneway: true, lip: true }); if (!p.hitX) p.vx -= conv;
  if (p.onGround && p.under === 'o') { p.vy = PH.bounce; p.onGround = false; p.canDouble = true; p.airDash = true; p.jumpHeld = false; ev.push('bounce'); }
  else if (p.onGround && air) ev.push('land');
  // spikes: hazard tiles only hurt near their base
  p.spike = false;
  for (const fx of [p.x + 2, p.x + p.w - 2]) for (const fy of [p.y + 2, p.y + p.h - 1]) if (tile(Math.floor(fx / TS), Math.floor(fy / TS)) === '^' && (fy % TS > 5)) p.spike = true;
  return ev;
}
if (typeof module !== 'undefined') module.exports = { TS, PH, SOLID, isSolid, newBody, moveBody, stepPlayer };
