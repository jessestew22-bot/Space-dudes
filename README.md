# SPACE DUDES

Metroid-style platform shooter from Ian's pitch. One HTML file. All art, music and sound is original and generated in code (WebGL 2 + Web Audio). Touch, keyboard and gamepad.

**Play:** https://jessestew22-bot.github.io/Space-dudes/ (iPhone: Share → Add to Home Screen for full screen)

7 zones · 4 bosses · 11 bugs · 4 powers · RP's pizza truck shop · boombox fast travel · 7 radio tapes · a magma escape

- Build: `node tools/build.js` (map from `tools/map.js` + `src/*` → `index.html` for GitHub Pages and `dist/space-dudes.html` as a page fragment). Icons: `node tools/icons.js`
- Tests:
  - `node tools/verify.js` solves the map: beatable, every gate holds, no softlocks
  - `node tests/walk.js [jesse|ian]` plays the real game start to credits
  - `node tests/bossbot.js <worm|prism|cop|queen>` checks boss difficulty with an average bot
  - `node tests/layout.js` dialogue never covers buttons, 4 phone layouts
  - `node tests/idle.js` nothing bites you at the ship or any boombox
  - `node tests/smoke.js` real taps, saves, death, shop, warp, sound
- Debug: `#jesse`, `#ian` (skip menus), `#ending`, `?q=1.5` (lock render scale)
