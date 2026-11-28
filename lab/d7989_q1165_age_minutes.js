// -*- coding: utf-8 -*-
// d7989 问1165：详情页状态行「已多久」不满 1 小时写分钟，不再一律「已 1 小时」。
// 跑真 _applyState（照 d958 的抽法），workMsBetween 桩成给定毫秒。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
let fails = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fails++; console.log('  ✗ ' + m); } };
const dj = fs.readFileSync(path.join(MP, 'pages/detail/index.js'), 'utf8');
function ageOf(src, ms) {
  const i = src.indexOf('  _applyState(d, meU) {'), j = src.indexOf('\n  },', i);
  const fn = new Function('require', 'stamp', 'return {' + src.slice(i, j + 4) + '}')((p) => {
    if (/stview/.test(p)) return require(path.join(MP, 'utils/stview.js'));
    if (/holiday/.test(p)) return { workMsBetween: () => ms };
    if (/permtable/.test(p)) return { actionsFor: () => [] };
    throw new Error(p);
  }, x => x);
  const pg = { data: { logs: [] }, setData(o) { Object.assign(this.data, o); } };
  fn._applyState.call(pg, { st: { code: 'pending_approval', label: '待审批', done: false, enteredAt: '2026-11-17T00:00:00Z', hist: [] } }, null);
  return pg.data.stRow.age;
}
const M = 60000;
const cases = [[6 * M, '已 6 分钟'], [59 * M, '已 59 分钟'], [61 * M, '已 1 小时'], [30000, '已 1 分钟'], [60 * M, '已 1 小时'], [5 * 3600000, '已 5 小时'], [86400000, '已 1 个工作日'], [3 * 86400000, '已 3 个工作日']];
cases.forEach(([ms, want]) => ok(ageOf(dj, ms) === want, ms + 'ms → ' + want + '（实得 ' + ageOf(dj, ms) + '）'));
// 反证：改回旧式 Math.max(1, floor(ms/3600000)) + ' 小时'，6 分钟会写成「已 1 小时」，判据必红
const old = dj.replace(/\(ms < 3600000 \? Math\.max\(1, Math\.floor\(ms \/ 60000\)\) \+ ' 分钟' : Math\.floor\(ms \/ 3600000\) \+ ' 小时'\)/, "Math.max(1, Math.floor(ms / 3600000)) + ' 小时'");
ok(old !== dj, '反证：旧式替换生效');
ok(ageOf(old, 6 * M) !== '已 6 分钟', '反证：退回旧式，6 分钟不再是「已 6 分钟」（判据会红）');
// 琥珀阈值 late 不动
ok(/late: !st\.done && ms > 86400000/.test(dj), '琥珀阈值 late 仍是 ms > 86400000');
console.log(fails ? '\n❌ d7989 有 ' + fails + ' 处失败' : '\n✅ d7989 全过');
process.exit(fails ? 1 : 0);
