// Renders the home-screen icons from the game's own art: node tools/icons.js
const fs = require('fs'), { open, root } = require('../tests/lib.js');
(async () => { const t = await open(undefined, '', 1);
  for (const [name, n] of [['icon-512', 512], ['icon-192', 192], ['apple-touch-icon', 180]]) {
    const url = await t.ev(n => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.scale(n / 64, n / 64);
      const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, '#12063a'); g.addColorStop(.55, '#7a1f9a'); g.addColorStop(1, '#ff5fb0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(255,245,255,${.4 + (i * 37 % 60) / 100})`; x.beginPath(); x.arc(i * 23.7 % 64, i * 11.3 % 40, .3 + i % 3 * .16, 0, 7); x.fill(); }
      const p = x.createRadialGradient(47, 11, 1, 49, 14, 12); p.addColorStop(0, '#ffe0a8'); p.addColorStop(.6, '#e07a4a'); p.addColorStop(1, '#5a1840'); x.fillStyle = p; x.beginPath(); x.arc(50, 14, 9, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,225,190,.8)'; x.lineWidth = 1.6; x.beginPath(); x.ellipse(50, 14, 15, 3.6, -.35, .15, Math.PI - .15); x.stroke();
      x.save(); x.translate(5, 11); x.scale(1.13, 1.13); drawPort(x, 'jesse', { mood: 'smirk' }); x.restore(); return c.toDataURL('image/png'); }, n);
    fs.writeFileSync(`${root}/web/${name}.png`, Buffer.from(url.split(',')[1], 'base64')); }
  console.log('icons', t.errs.length ? t.errs : 'ok'); await t.b.close(); })();
