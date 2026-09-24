// 包一层 render2.js：让 docchain 画出来（render2 把它 SKIP 了）。不改 render2.js 本身。
const fs = require('fs'), path = require('path'), Module = require('module');
const RT = '/Users/machao/Desktop/小程序-新主体/docs/ui-preview/rt';
const f = path.join(RT, 'render2.js');
let src = fs.readFileSync(f, 'utf8');
src = src.replace(", 'docchain'];", '];');
src = src.replace("'ai-status': { state: 'checking'", "'docchain': { steps: [], hint: '' },\n  'ai-status': { state: 'checking'");
src = src.replace("if (t === 'ai-status') p.label", "if (t === 'docchain') { const L = p.steps || [], n = L.length; let cur = 0; p.nodes = n < 2 ? [] : L.map((s, i) => { if (s.s === 'done' || s.s === 'now') cur = i; return { k: s.k, t: s.t || '', s: s.s || '', x: +(i / (n - 1) * 100).toFixed(2) }; }); p.doneW = n < 2 ? 0 : +(cur / (n - 1) * 100).toFixed(2); }\n  if (t === 'ai-status') p.label");
if (!/'docchain': \{ steps/.test(src) || /'docchain'\];/.test(src)) throw new Error('patch failed');
const m = new Module(f, module); m.filename = f; m.paths = Module._nodeModulePaths(RT);
process.chdir(RT);
m._compile(src, f);
