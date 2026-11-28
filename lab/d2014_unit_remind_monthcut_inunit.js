// d2014 · 2026-10-16 审查补口 E／F
//   E 分公司领导的 G16 实时在库（ai remindFor）：月初头 7 天只看到上月末——先截日期，再按单位筛
//   F remind_stock.unitOrders 同 data.inUnit：入库单一律归公司领导，不进单位池；单位没写的归「公司领导」
// 撤修反证：E 不截日期；F 入库单带着单位标记也进池
process.env.FIXED_NOW = '2026-10-03T02:00:00Z';   // 北京 10-03 10:00：月初头 7 天
require('./clock_fixed');
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
const O = (id, mode, date, unit) => ({ _id: id, code: id, mode, date, orgUnit: unit, voided: false, items: [] });
async function seenDates(replace) {
  const seen = [];
  const R = require('../cloudfunctions/ai/remind_stock.js');
  const orig = R.liveSpecs; R.liveSpecs = (os) => { (os || []).forEach(o => seen.push(o._id)); return null; };
  try {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [U('bE', 'boss', { orgUnit: '贸易分公司' })];
    S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
    S.orders = [O('o-0930', 'out', '2026-09-30', '贸易分公司'), O('o-1001', 'out', '2026-10-01', '贸易分公司'), O('o-1002', 'out', '2026-10-02', '贸易分公司'), O('o-other', 'out', '2026-09-29', '物资贸易总部')];
    S.plans = []; S.prices = [];
    const ai = load('cloudfunctions/ai/index.js', replace ? { replace } : undefined);
    as('o-bE'); await ai.main({ action: 'qRemind' });
  } finally { R.liveSpecs = orig; }
  return seen.sort();
}
(async () => {
  console.log('\n【d2014】分公司领导提醒：月初截日期 / 入库单归公司领导');
  const a = await seenDates();
  ok(a.join() === 'o-0930', 'E 10-03（头 7 天）：进池的单只有上月末前、本单位的 o-0930；实得 ' + a.join('、'));
  const R = require('../cloudfunctions/ai/remind_stock.js');
  const pool = R.unitOrders([O('i1', 'in', '2026-09-01', '贸易分公司'), O('i2', 'in', '2026-09-01', undefined), O('x1', 'out', '2026-09-02', '贸易分公司'), O('x2', 'direct', '2026-09-02', undefined), O('x3', 'out', '2026-09-02', '物资贸易总部')], '贸易分公司');
  ok(pool.map(o => o._id).join() === 'x1', 'F 贸易分公司的池：只有出库 x1；入库 i1（带了单位）也不进池；实得 ' + pool.map(o => o._id).join('、'));
  const pool2 = R.unitOrders([O('i1', 'in', '2026-09-01', '公司领导'), O('x2', 'direct', '2026-09-02', undefined), O('x4', 'out', '2026-09-02', '公司领导')], '公司领导');
  ok(pool2.map(o => o._id).join() === 'x2,x4', 'F 单位没写的归「公司领导」：x2、x4 进，入库 i1 不进；实得 ' + pool2.map(o => o._id).join('、'));
  console.log('\n── 撤修反证（应当出现 ❌）──');
  const lines = [], lg = console.log; console.log = x => lines.push(x);
  const b = await seenDates([{ from: 'const cut = ((await data.orders()) || []).filter(o => t1 === today() || String((o && o.date) || \'\') <= t1);', to: 'const cut = (await data.orders()) || [];' }]);
  console.log = lg;
  ok(b.join() !== 'o-0930', '反证 E 不截日期：进池 ' + b.join('、') + '（应与上面不同，含 o-1001、o-1002）');
  const back = load('cloudfunctions/ai/remind_stock.js', { replace: [{ from: "o && o.mode !== 'in' && String(", to: 'o && String(' }] });
  const p3 = back.unitOrders([O('i1', 'in', '2026-09-01', '贸易分公司'), O('x1', 'out', '2026-09-02', '贸易分公司')], '贸易分公司');
  ok(p3.map(o => o._id).join() !== 'x1', '反证 F 撤回后入库 i1 混进池：' + p3.map(o => o._id).join('、'));
  console.log(bad ? 'd2014：' + bad + ' 红' : 'd2014：全绿'); process.exit(bad ? 1 : 0);
})();
