// 用法：node lab/e5b_batch.js [P号,...]  按 render_out/e5b_map.json 对 _data 下 JSON 展开→截图（自起 Chrome）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const D = path.join(__dirname, 'render_out');
const map = JSON.parse(fs.readFileSync(path.join(D, 'e5b_map.json'), 'utf8'));
const only = process.argv[2] ? process.argv[2].split(',').map(String) : null;
fs.mkdirSync('/tmp/e5b/w', { recursive: true });
const done = new Set();
for (const p of Object.keys(map)) {
  if (only && !only.includes(p)) continue;
  map[p].forEach((c, i) => {
    const [role, page, v] = c.split(':');
    const key = role + '__' + page + '__' + v;
    const src = fs.existsSync(path.join(D, '_case', key + '.json')) ? path.join(D, '_case', key + '.json') : path.join(D, '_data', key + '.json');
    if (!fs.existsSync(src)) { console.log('缺数据', p, key); return; }
    const out = '/tmp/e5b/w/' + key;
    if (!done.has(key)) {
      const r = cp.spawnSync('node', [path.join(__dirname, 'e5b_expand.js'), src, out + '.html'], { encoding: 'utf8' });
      if (r.status) { console.log('展开失败', key, (r.stderr || '').slice(0, 300)); return; }
      cp.spawnSync(path.join(__dirname, 'e5b_shot.sh'), [out + '.html', out + '.png']);
      done.add(key);
    }
  });
}
console.log('ok', done.size);
