// d511：V1-2 盈亏消费者改走先进先出——AI core.bizWindow、kpi.fifoWin（报告 / 服务端 uc.fifo / 日报共用）的手算对账＋反例
// 只读、本地桩；不碰看板（monthKpi / periodKpi 照旧口径，本演练顺带确认它们没被换掉）。
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };
const near = (a, b, e) => Math.abs(Number(a) - Number(b)) <= (e === undefined ? 0.01 : e);

const core = require(path.join(ROOT, 'cloudfunctions/ai/core.js'));
const KPI = require(path.join(ROOT, 'miniprogram/utils/kpi.js'));
const FF = require(path.join(ROOT, 'shared/fifo.js'));
const { lineCost } = require(path.join(ROOT, 'miniprogram/utils/price.js'));

const P = [
  { date: '2026-08-13', spread: 103, category: '螺纹钢', diameter: 14, mill: 3125 },   // 3022
  { date: '2026-08-28', spread: 103, category: '螺纹钢', diameter: 14, mill: 3215 },   // 3112
  { date: '2026-08-13', spread: 103, category: '螺纹钢', diameter: 20, mill: 2945 },
];
// 2026-10-11 夹具补单号 code（=_id）：终审 P1-X2 起先进先出遇无单号即判来源有误（利润待核），不再退回旧口径；期望数和判定条件不动。
const IN1 = { _id: 'i1', code: 'i1', mode: 'in', date: '2026-08-13', settleStatus: 'settled', items: [{ spec: 'Φ14×9000', weight: 100 }] };
const IN2 = { _id: 'i2', code: 'i2', mode: 'in', date: '2026-08-28', settleStatus: 'settled', items: [{ spec: 'Φ14×9000', weight: 100 }] };
const OUT1 = { _id: 'o1', code: 'o1', mode: 'out', wxStatus: 'done', date: '2026-09-02', unit: 'A', mgr: '张', party: '甲',
  items: [{ spec: 'Φ14×9000', weight: 150, salePrice: 3200, saleAmount: 480000 }] };
const OUT2 = { _id: 'o2', code: 'o2', mode: 'out', wxStatus: 'done', date: '2026-09-03', unit: 'B', mgr: '李', party: '乙',   // Φ20 从没进过 → 待核
  items: [{ spec: 'Φ20×9000', weight: 10, salePrice: 3000, saleAmount: 30000 }] };
const ALL = [IN1, IN2, OUT1, OUT2];
const FIFO_COST = 100 * 3022 + 50 * 3112;   // 457,800
const AVG_COST = 150 * (3022 + 3112) / 2;    // 460,050（旧口径，反例用）

console.log('① kpi.js 四份镜像一字不差');
const k0 = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/kpi.js'), 'utf8');
['cloudfunctions/ai/kpi.js', 'cloudfunctions/api/kpi.js', 'cloudfunctions/dailyExportMail/kpi.js'].forEach(f =>
  ok(fs.readFileSync(path.join(ROOT, f), 'utf8') === k0, f + ' 与 miniprogram/utils/kpi.js 一致'));

console.log('② AI bizWindow：出库成本按先进先出，不是均价');
const r = core.bizWindow(ALL, P, '2026-09-01', '2026-09-30');
ok(near(r.outCost, FIFO_COST), '出库成本 = 100×3022 + 50×3112 = ' + FIFO_COST + '（实得 ' + r.outCost + '）');
ok(!near(r.outCost, AVG_COST), '反例：不等于旧均价口径 ' + AVG_COST);
ok(near(r.sale, 510000), '销售额含待核行 = 510,000（实得 ' + r.sale + '）');
ok(near(r.gSale, 480000), '毛利口径收入剔待核 = 480,000（实得 ' + r.gSale + '）');
ok(near(r.noAvgW, 10) && near(r.pendSale, 30000), '待核 10 吨、收入 30,000 同组移出（实得 ' + r.noAvgW + ' 吨 / ' + r.pendSale + '）');
ok(near(r.gross, 480000 - FIFO_COST), '毛利 = 480,000 − ' + FIFO_COST + ' = ' + (480000 - FIFO_COST));
ok(near(r.rate, (480000 - FIFO_COST) / 480000 * 100, 1e-6), '毛利率分母 = gSale（不含待核收入）');

console.log('③ 单位范围：只看本单位的单，层仍按全公司一本账');
const scoped = [OUT1];
const ru = core.bizWindow(scoped, P, '2026-09-01', '2026-09-30', o => o.unit === 'A', ALL);
ok(near(ru.outCost, FIFO_COST) && near(ru.gross, 480000 - FIFO_COST), 'A 单位：成本 ' + ru.outCost + '、毛利 ' + ru.gross + '（与全公司层一致）');
ok(near(ru.noAvgW, 0), 'A 单位看不到 B 的待核吨');
const rn = core.bizWindow(scoped, P, '2026-09-01', '2026-09-30', o => o.unit === 'A');
ok(near(rn.outCost, 0) && near(rn.noAvgW, 150) && near(rn.gSale, 0) && rn.rate === null,
  '反例：不给全公司单就没层 → 150 吨全进待核、毛利率 null（不出「成本 0、毛利率 100%」）');

console.log('④ kpi.fifoWin：pred 筛单、mgrOf 分组，元 / 吨换算');
const FR = FF.fifoBuild(ALL, (it, o) => lineCost(it, o.date, P));
const f = KPI.fifoWin(FR, '2026-09-01', '2026-09-30', { mgrOf: o => o.mgr });
ok(near(f.cogs, FIFO_COST) && near(f.okSale, 480000) && near(f.okW, 150), '全量：成本 ' + f.cogs + '、ok 收入 ' + f.okSale + '、ok 吨 ' + f.okW);
ok(near(f.pendW, 10) && near(f.pendSale, 30000) && near(f.pendSpec[Object.keys(f.pendSpec)[0]], 10), '待核 10 吨按规格记');
ok(near(f.mgr['张'].cogs, FIFO_COST) && near(f.mgr['李'].cogs, 0) && near(f.mgr['李'].pendSale, 30000), '经理分组：张 成本 ' + f.mgr['张'].cogs + '，李 只有待核收入');
const fb = KPI.fifoWin(FR, '2026-09-01', '2026-09-30', { pred: o => o.unit === 'B' });
ok(near(fb.cogs, 0) && near(fb.okSale, 0) && near(fb.pendW, 10), 'pred 只留 B：成本 0、待核 10 吨');
const f0 = KPI.fifoWin(FR, '2026-09-03', '2026-09-03');
ok(near(f0.cogs, 0) && near(f0.pendW, 10), '窗口只按出库业务日：9-03 只有 OUT2');

// 2026-10-09 夜用户定「统一 FIFO」：看板 periodKpi 改接同一份 fifoWin（布局不动），本节由「仍是均价」改为「与 FIFO 同数」
console.log('⑤ 看板 periodKpi 与 FIFO 同数（10-09 用户定统一 FIFO）');
const pk = KPI.periodKpi(ALL, P, '2026-09-01', '2026-09-30');
ok(near(pk.outCost, FIFO_COST) && !near(pk.outCost, AVG_COST), 'periodKpi 出库成本 = 先进先出 ' + FIFO_COST + '，不是旧均价 ' + AVG_COST + '（实得 ' + pk.outCost + '）');

console.log(bad ? '\n❌=' + bad : '\n全部通过 ❌=0');
process.exitCode = bad ? 1 : 0;
