// -*- coding: utf-8 -*-
// 第 62 轮撤修反证公共件（d2604～d2606 共用）：MUT 子进程里把 postfix.js 里的锚点串换掉，正例必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const PF0 = 'cloudfunctions/ai/postfix.js';
module.exports = function drill(file, tag, MUTS, positives, target) {
  const PF = target || PF0;   // 第 64 轮：可指定被撤修的文件（默认 postfix.js）
  const MUT = process.env[tag + '_MUT'] || '';
  if (MUT) {
    const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
    const rd = fs.readFileSync;
    fs.readFileSync = function (f, ...rest) {
      const t = rd.call(this, f, ...rest);
      if (typeof t !== 'string' || !String(f).endsWith(PF)) return t;
      if (t.indexOf(m[0]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
      return t.split(m[0]).join(m[1]);
    };
  }
  const PFX = require(path.join(__dirname, '..', PF));
  let bad = 0;
  const ok = (c, m) => { console.log((c ? '  \u2705 ' : '  \u274c ') + m); if (!c) bad++; };
  positives(PFX, ok);
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const q = cp.spawnSync(process.execPath, [file], { env: Object.assign({}, process.env, { [tag + '_MUT']: kk }), cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 120000 });
    const isRed = q.status === 1 && /\u274c/.test(q.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  \u2705 ' : '  \u274c ') + '反证 ' + kk + (isRed ? ' \u2192 变红' : '（没变红）' + (q.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '\u2705' : '\u274c') + ' ' + path.basename(file).split('_')[0] + ' 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
};
