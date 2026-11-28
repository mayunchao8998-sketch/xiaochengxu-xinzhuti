// 用法：node lab/e5c_render.js [前缀,...]   把 render_out/_c5/<id>.json 展开成 HTML 并用自起 Chrome 截图到 /tmp/wce5b_mine/w5c/<id>.png
const fs = require('fs'), path = require('path'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand');
const IN = path.join(__dirname, 'render_out', '_c5'), W = '/tmp/wce5b_mine/w5c'; fs.mkdirSync(W, { recursive: true });
const only = process.argv[2] ? process.argv[2].split(',') : null;
const args = [];
for (const f of fs.readdirSync(IN).filter(f => f.endsWith('.json'))) {
  const id = f.slice(0, -5); if (only && !only.some(o => id === o || id.startsWith(o + '-'))) continue;
  const j = JSON.parse(fs.readFileSync(path.join(IN, f), 'utf8'));
  globalThis.__COMPOV = j.cov || null;
  try { fs.writeFileSync(path.join(W, id + '.html'), pageHtml(j.page, j.data, !!j.len) + (j.cov ? '<style>*{animation-delay:-9s!important;animation-duration:.01s!important}</style>' : '')); args.push(path.join(W, id + '.html'), path.join(W, id + '.png')); } catch (e) { console.log('展开失败', id, e.message); }
}
if (args.length) cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...args], { stdio: 'inherit' });
console.log('shot', args.length / 2);
