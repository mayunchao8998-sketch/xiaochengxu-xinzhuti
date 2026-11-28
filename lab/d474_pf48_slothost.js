// d474 · 2026-09-29 代码：preflight【四十八】白名单加 utils/slothost.js（审核 09-29 退回 1）
//   slothost onShow 自愈：本机岗位变了（切视角、换账号）用 reLaunch 重开本格（页签页只能 reLaunch 重建），同 d259 mine 切视角的理由。
//   白名单只加这一个文件，其余照旧。
// 反证（整仓复制到临时目录，本仓文件不动）：P1 白名单撤掉 utils/slothost.js → 四十八项必须红、且点名 utils/slothost.js。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ENT = "|pages/detail/index\\.js|utils/slothost\\.js)$')";

function pf(root) {
  const r = cp.spawnSync('python3', ['../lab/preflight.py'], { cwd: path.join(root, 'miniprogram'), encoding: 'utf8', maxBuffer: 1 << 27 });
  const out = (r.stdout || '') + (r.stderr || '');
  const i = out.indexOf('【四十八】'), j = out.indexOf('\n【', i + 1);
  return i < 0 ? '' : out.slice(i, j < 0 ? undefined : j);
}
function copy() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd474-'));
  const r = cp.spawnSync('rsync', ['-a', '--exclude', '.git', '--exclude', 'node_modules', ROOT + '/', tmp + '/']);
  if (r.status !== 0) throw new Error('rsync 失败');
  return tmp;
}

console.log('\n【d474】preflight 四十八项：reLaunch 白名单含 utils/slothost.js');
const src = fs.readFileSync(path.join(__dirname, 'preflight.py'), 'utf8');
const line = src.split('\n').find(l => l.indexOf('_RL_OK = ') === 0) || '';
ok(line.indexOf(ENT) >= 0, '白名单里有 utils/slothost.js');
ok(/slothost：[^\n]*onShow 自愈[^\n]*reLaunch/.test(line), '白名单行写了原因（onShow 自愈、reLaunch 重开本格）');
const sh = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/slothost.js'), 'utf8');
ok(/wx\.reLaunch\s*\(|go\(\s*'reLaunch'/.test(sh.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1')), 'slothost.js 代码里确实用 reLaunch（白名单不是空挂）');

let tmp = copy();
try {
  const sec = pf(tmp);
  ok(/✓ reLaunch 只在白名单文件/.test(sec), '原样跑：四十八项 reLaunch 一条 ✓');
  const fp = path.join(tmp, 'lab/preflight.py');
  const s = fs.readFileSync(fp, 'utf8');
  if (s.split(ENT).length !== 2) throw new Error('P1 没找到');
  fs.writeFileSync(fp, s.replace(ENT, () => "|pages/detail/index\\.js)$')"));
  const sec2 = pf(tmp);
  ok(/✗ 这些文件用了 reLaunch/.test(sec2) && sec2.indexOf('utils/slothost.js') >= 0, 'P1 白名单撤掉 slothost → 四十八项红、点名 utils/slothost.js');
  const other = (sec2.split('✗ 这些文件用了 reLaunch')[1] || '').split('\n').slice(1).map(x => x.trim()).filter(x => x && !/^[✓✗]/.test(x));
  ok(other.length === 1 && other[0] === 'utils/slothost.js', 'P1 只点名这一个文件（点名：' + other.join('、') + '）');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

console.log(bad ? `\n❌ d474 有 ${bad} 处不对` : '\n✅ d474 全部通过');
process.exit(bad ? 1 : 0);
