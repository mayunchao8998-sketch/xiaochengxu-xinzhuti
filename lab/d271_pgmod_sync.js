// d271 · C2 生成物没漂（2026-09-24 口径审核：runall 里加 pgmod --check，免得只跑演练漏掉生成物漂移）
// pages/X/logic.js、components/pg-*、两个工具页是 lab/pgmod.py 从原页生成的；改了原页没重跑生成器，槽里挂的就是旧逻辑
const { spawnSync } = require('child_process'), path = require('path');
const r = spawnSync('python3', [path.join(__dirname, 'pgmod.py'), '--check'], { encoding: 'utf8' });
if (r.status === 0) { console.log('  ✅ 生成物和原页一致'); console.log('\n✅ d271 全部通过'); process.exit(0); }
console.log('  ❌ 这些生成物和原页对不上（改了原页后没重跑 python3 lab/pgmod.py）：' + String(r.stdout || r.stderr).split(/\s+/).filter(Boolean).join('、'));
console.log('\n❌ d271 有 1 处不对'); process.exit(1);
