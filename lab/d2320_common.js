// d2320～d2328（Q10 混元评测入口）公共：反证机制（同 d2292）。
// 用环境变量 <ENV>=<k> 重跑本文件（child）：对 fs.readFileSync 打补丁，读到目标文件时把锚点换成坏的，必须有断言变红；磁盘上的文件始终不动。
// 本文件只读不写；不连线上、不调真模型。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..');
function mk(envName, MUTS, selfFile, tag) {
  const MUT = process.env[envName] || '';
  if (MUT) {
    const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
    const rd = fs.readFileSync;
    fs.readFileSync = function (f, ...rest) {
      const t = rd.call(this, f, ...rest);
      if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
      if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
      return t.split(m[1]).join(m[2]);
    };
  }
  const R = { MUT, root, bad: 0 };
  R.ok = (c, msg) => { console.log((c ? '  ✅ ' : '  ❌ ') + msg); if (!c) R.bad++; };
  R.read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
  // 正例跑完后调：反证 child 里直接按结果退出；正例有红就不跑反证；全绿再逐个反证
  R.finish = () => {
    if (MUT) { console.log(R.bad ? '\n有失败 ' + R.bad : '\n全部通过'); process.exit(R.bad ? 1 : 0); }
    if (R.bad) { console.log('\n正例有失败 ' + R.bad + '，不跑反证'); process.exit(1); }
    console.log('\n--- 反证（撤掉各自的修复，必须有断言变红）---');
    const names = Object.keys(MUTS); let red = 0;
    for (const k of names) {
      const r = cp.spawnSync(process.execPath, [selfFile], { env: Object.assign({}, process.env, { [envName]: k }), cwd: root, encoding: 'utf8' });
      const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
      if (isRed) red++;
      console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + k + (isRed ? ' → 变红：' + (r.stdout.split('\n').filter(l => /❌/.test(l)).map(l => l.replace(/^\s*❌\s*/, '')).join('；')) : ' → 没变红（status ' + r.status + '）'));
    }
    console.log((red === names.length ? '✅' : '❌') + ' ' + tag + ' 反证 ' + red + '/' + names.length + ' 全红');
    process.exit(red === names.length ? 0 : 1);
  };
  return R;
}
module.exports = { mk, root };
