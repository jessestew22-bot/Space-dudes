// node tools/build.js : inlines src/ and the generated map into index.html (GitHub Pages) and dist/space-dudes.html (page fragment)
const fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const { rows, ents, arenas } = require('./map.js');
const FILES = ['phys.js', 'audio.js', 'gl.js', 'world.js', 'sprites.js', 'sprites2.js', 'script.js', 'fx.js', 'enemies.js', 'bosses.js', 'game.js', 'scenes.js', 'ui.js'].filter(f => fs.existsSync(path.join(root, 'src', f)));
const js = `'use strict';\nconst MAP = ${JSON.stringify({ rows, ents, arenas })};\n` + FILES.map(rd).join('\n');
const html = rd('index.src.html').replace('/*__JS__*/', () => js), cut = html.indexOf('</style>') + 8;
fs.mkdirSync(path.join(root, 'dist'), { recursive: true }); fs.writeFileSync(path.join(root, 'dist/space-dudes.html'), html);
fs.writeFileSync(path.join(root, 'index.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<link rel="manifest" href="web/manifest.webmanifest">
<link rel="icon" type="image/png" href="web/icon-192.png">
<link rel="apple-touch-icon" href="web/apple-touch-icon.png">
<meta name="apple-mobile-web-app-title" content="Space Dudes">
${html.slice(0, cut)}
</head>
<body>${html.slice(cut)}</body>
</html>
`);
console.log('built', (html.length / 1024 | 0) + ' KB');
