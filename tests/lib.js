// shared headless harness. S(name) screenshots go to .shots/
const path = require('path'), fs = require('fs'), root = path.resolve(__dirname, '..');
const { chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'));
fs.mkdirSync(root + '/.shots', { recursive: true });
exports.root = root;
exports.open = async (vp = { width: 844, height: 390 }, hash = '', q = 2, touch = true) => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const c = await b.newContext({ viewport: vp, hasTouch: touch, isMobile: touch, deviceScaleFactor: 2 }), p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 700))); p.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) errs.push(m.text().slice(0, 700)); });
  await p.route(/fonts\.g/, r => r.abort()); await p.goto(`file://${root}/index.html?q=${q}${hash}`); await p.waitForFunction(() => typeof manual !== 'undefined' && state === (location.hash.length > 1 ? state : 'boot'), null, { timeout: 60000 });
  await p.evaluate(() => { manual.on = true; window.run = (n, keys = []) => { for (let i = 0; i < n; i++) { for (const k of KEYS) kb[k] = 0; for (const k of typeof keys === 'function' ? keys(i) : keys) kb[k] = 1; tick(); } for (const k of KEYS) kb[k] = 0; }; window.skip = () => { let n = 0; while ((state === 'dialog' || state === 'banner') && n++ < 90) { if (dialog) { dialog.t = 99; dialog.ch = dialog.text.length; } bannerT = 0; advance(); } }; window.at = (x, y) => { P.x = x * 16; P.y = (y + 1) * 16 - 14; P.vx = P.vy = 0; trail = []; snapCam(); }; window.clean = () => { document.querySelectorAll('#toast,#areacard,#objective').forEach(e => e.classList.remove('show')); }; });
  const S = async n => { await p.evaluate(() => render()); await p.screenshot({ path: `${root}/.shots/${n}.png` }); };
  return { b, c, p, errs, S, ev: (f, a) => p.evaluate(f, a) };
};
