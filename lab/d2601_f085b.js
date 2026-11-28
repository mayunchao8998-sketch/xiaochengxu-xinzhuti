// 问085 做偏项落地总演练：依次跑四路分演练（aiask / AI 子页 / N 系列 / G 系列与骨架），任一失败即红。
// 各分演练内每条断言均带撤修反证。
const cp = require('child_process'), path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = '1';
let bad = 0;
for (const f of ['d2601_p1_aiask', 'd2601_p2_aisub', 'd2601_p3_nser', 'd2601_p4_gser']) {
  const r = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', path.join(__dirname, f + '.js')], { encoding: 'utf8' });
  const last = (r.stdout || '').trim().split('\n').pop();
  console.log(f + '：' + last);
  if (r.status !== 0) bad++;
}
console.log(bad ? '❌ d2601 有 ' + bad + ' 路失败' : '✅ d2601 四路全过');
process.exit(bad ? 1 : 0);
