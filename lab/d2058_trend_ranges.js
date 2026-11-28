// d2058 · 2026-10-16 N1：remind_trend 的 creditUsedPct、marginDropPt 取值范围与 remind_order／remind_stock 一致
//   remind_stock：creditUsedPct 1～100、marginDropPt 0.1～50；remind_order：marginDrop min 0.1 max 50
//   m1 配置页允许的低值（额度 10%、毛利下滑 30 个点）remind_trend 照读，不再被当成越界丢掉
//   m2 范围外（0、101、60）仍被挡
//   m3 反证：D2058_REVERT=1 换回旧范围（50～100、0.1～20），m1 必须红
const fs = require('fs');
if (process.env.D2058_REVERT === '1') {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/ai\/remind_trend\.js$/.test(String(f))) return t;
    if (t.indexOf("['creditUsedPct', 1, 100, 1]") < 0) { console.log('撤修锚点没找到'); process.exit(3); }
    return t.replace("['creditUsedPct', 1, 100, 1]", "['creditUsedPct', 50, 100, 1]").replace("['marginDropPoints', 0.1, 50, 1]", "['marginDropPoints', 0.1, 20, 1]");
  };
}
const trd = require('../cloudfunctions/ai/remind_trend.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const t1 = trd.resolveTh({ creditUsedPct: 10, marginDropPt: 30 });
ok(t1.creditUsedPct === 10 && t1.marginDropPoints === 30, 'm1 10%／30 个点照读：' + t1.creditUsedPct + '／' + t1.marginDropPoints);
const t2 = trd.resolveTh({ creditUsedPct: 0, marginDropPt: 60 }), t3 = trd.resolveTh({ creditUsedPct: 101 });
ok(t2.creditUsedPct === 85 && t2.marginDropPoints === 1 && t3.creditUsedPct === 85, 'm2 范围外退回默认：' + t2.creditUsedPct + '／' + t2.marginDropPoints + '／' + t3.creditUsedPct);
console.log(bad ? '\n有失败 ' + bad : '\n全部通过');
process.exit(bad ? 1 : 0);
