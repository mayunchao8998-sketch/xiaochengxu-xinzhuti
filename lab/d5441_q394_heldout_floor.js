// -*- coding: utf-8 -*-
// d5441 · 问394 表二 5：「留出基线不降」静态项（不跑真模型）
//   对照 git 里的参照基线（与 main 的分叉点；取不到就用 HEAD）：每卷题数不变、桩分不降、真调分不降（参照有就必须有）、硬目标不降、卷不许少；
//   再跑 heldout_gate 静态检查（sha、独立性）。反证：把任一卷分数改低／删掉真调分／删卷／调低目标，都必须判红。
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const BASE_F = path.join(__dirname, 'aieval', 'heldout_baseline.json');
function floorCheck(cur, ref) {
  const red = [];
  if (!(cur.target >= ref.target)) red.push('硬目标 ' + cur.target + ' 低于参照 ' + ref.target);
  ['papers', 'papers350'].forEach(sec => {
    Object.keys(ref[sec] || {}).forEach(n => {
      const a = (cur[sec] || {})[n], b = ref[sec][n];
      if (!a) { red.push(sec + '/' + n + '：卷被删'); return; }
      if (a.total !== b.total) red.push(n + '：题数 ' + a.total + ' 与参照 ' + b.total + ' 不符');
      if (a.pass < b.pass) red.push(n + '：桩分 ' + a.pass + ' 低于参照 ' + b.pass);
      if (b.real) { if (!a.real) red.push(n + '：真调分被删'); else if (a.real.pass < b.real.pass) red.push(n + '：真调分 ' + a.real.pass + ' 低于参照 ' + b.real.pass); }
    });
  });
  return red;
}
module.exports = { floorCheck };
if (require.main === module) {
  let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '通过 ' : '失败 ') + m); if (!c) bad++; };
  const cur = JSON.parse(fs.readFileSync(BASE_F, 'utf8'));
  const sh = a => { try { return cp.execFileSync('git', a, { cwd: __dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { return ''; } };
  const ref0 = sh(['merge-base', 'HEAD', 'main']) || 'HEAD';
  const txt = sh(['show', ref0 + ':lab/aieval/heldout_baseline.json']);
  const ref = txt ? JSON.parse(txt) : cur;   // 取不到参照（浅克隆）时退化为自身，反证照样跑
  ok(floorCheck(cur, ref).length === 0, '1 留出基线不低于参照（' + ref0.slice(0, 8) + '）：' + floorCheck(cur, ref).join('；'));
  const gs = cp.spawnSync('node', [path.join(__dirname, 'aieval', 'heldout_gate.js')], { encoding: 'utf8' });
  ok(gs.status === 0, '2 heldout_gate 静态检查过（sha、独立性）：' + (gs.stdout || '').trim().split('\n').pop());
  const cl = o => JSON.parse(JSON.stringify(o));
  const withReal = cl(cur); Object.keys(withReal.papers350).forEach(n => { withReal.papers350[n].real = { pass: withReal.papers350[n].total, total: withReal.papers350[n].total, at: 'x' }; });
  let m = cl(cur); m.papers['盈利'].pass -= 1; ok(floorCheck(m, cur).length === 1, '3a 反证：盈利卷桩分降 1 判红');
  m = cl(cur); m.papers350['批量留出'].pass -= 1; ok(floorCheck(m, cur).length === 1, '3b 反证：批量留出降 1 判红');
  m = cl(withReal); m.papers350['单轮留出'].real.pass -= 1; ok(floorCheck(m, withReal).length === 1, '3c 反证：真调分降 1 判红');
  m = cl(withReal); delete m.papers350['多轮留出'].real; ok(floorCheck(m, withReal).length === 1, '3d 反证：删掉真调分判红');
  m = cl(cur); delete m.papers350['批量留出']; ok(floorCheck(m, cur).length === 1, '3e 反证：删卷判红');
  m = cl(cur); m.target = 17; ok(floorCheck(m, cur).length === 1, '3f 反证：硬目标调低判红');
  m = cl(cur); m.papers350['单轮留出'].total -= 1; ok(floorCheck(m, cur).length === 1, '3g 反证：题数改小判红');
  ok(floorCheck(withReal, cur).length === 0, '4 升分、新增真调分不红');
  console.log('共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad);
  console.log('留出基线不降：' + (bad ? '❌ ' + bad + ' 项' : '✅ 全过'));
  process.exit(bad ? 1 : 0);
}
