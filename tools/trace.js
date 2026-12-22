// node tools/trace.js x y '{"dj":1}' x0 y0 x1 y1 : ASCII of what is reachable from tile (x,y) with those powers
process.argv[1] = ''; const [, , x, y, ab, x0, y0, x1, y1] = process.argv;
const src = require('fs').readFileSync(__dirname + '/verify.js', 'utf8').split("const at = t =>")[0].replace("'../src/phys.js'", JSON.stringify(__dirname + '/../src/phys.js')).replace("'./map.js'", JSON.stringify(__dirname + '/map.js'));
const { explore, map } = new Function('require', src + '; return { explore, map };')(require);
const r = explore([[+x, +y]], JSON.parse(ab), {});
for (let j = +y0; j <= +y1; j++) { let s = String(j).padStart(3) + ' '; for (let i = +x0; i <= +x1; i++) { const c = map.rows[j][i]; s += r.cells.has(i + ',' + j) ? (c === '.' ? '+' : c) : c === '.' ? ' ' : c; } console.log(s); }
