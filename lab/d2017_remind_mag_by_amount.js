// d2017 · 2026-10-16 排序权重：G10～G14、G22～G29 不再 mag=0，按卡片上已显示的金额排（分），与 G15～G20 同台比大小
// 1 remind_order 各卡 mag：G10＝每吨差额×吨数，G11＝降价×吨数，G12＝价差，G13＝运费总额，G14＝少收金额
// 2 趋势卡 mag：G23 累计毛利绝对值、G24 近 90 天毛利绝对值、G26 未开票金额、G29 掉的利润；只有吨数／百分比的 G25 为 0
// 3 remind_scan.produce：三线都超额时按金额取前 3；大额 G10 排在 G15 之前；mag 全 0 时（反证）G10 掉到后面
// REVERT=mag：把 produce 里的 mag 读取改回 0，必须有红。
'use strict';
const fs = require('fs'), path = require('path');
const F = require('./aitrade/fixtures');
const { mk } = require('./d1800_base');
const G = require('./g56_fixture');
const { ok, done } = mk();
const S = F.S, KEY = 'lab-only-sign-key-0123456789abcdef', MIN = 60000, APPID = 'wxLAB0000000000';
const root = path.join(__dirname, '..');
const RMD = require(path.join(root, 'cloudfunctions/ai/remind_order.js'));
const RT = require(path.join(root, 'cloudfunctions/ai/remind_trend.js'));
process.env.NOTICE_APPID = APPID;
function loadScan(rev) {
  const p = path.join(F.FN_DIR, 'remind_scan.js');
  if (!rev) return require(p);
  let src = fs.readFileSync(p, 'utf8');
  const a = "mag: Number.isFinite(x.mag) ? x.mag : 0, id: String(x.id";
  if (src.indexOf(a) < 0) throw new Error('反证没改到代码');
  src = src.split(a).join("mag: 0, id: String(x.id");
  const tmp = path.join(F.FN_DIR, '__rev2017_remind_scan.js'); fs.writeFileSync(tmp, src);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
}
(async () => {
  // —— 1 remind_order ——
  const cfg = RMD.cfgOf ? RMD.cfgOf(null) : null;
  const c10 = RMD.g10({ status: 'ok', fifoGrossFen: 100 * 50 * 10 }, { status: 'ok', wholeFen: 60 * 50 * 100 / 100 * 100 }, 50, { lowProfit: 100, off: {} }, {});
  ok(c10 && c10.mag === Math.round((100 - 10) * 50 * 100), '1 G10 mag＝(门槛 100 − 较低的每吨毛利 10)×50 吨×100＝' + (c10 && c10.mag));
  const f14 = RMD.scaleFacts(30, 28, 910, { scaleLoss: 1, off: {} }), c14 = RMD.g14(f14, 'X');
  ok(c14 && c14.mag === 2 * 910 * 100, '1 G14 mag＝少收金额分（' + (c14 && c14.mag) + '）');
  const c14n = RMD.g14(RMD.scaleFacts(30, 28, 0, { scaleLoss: 1, off: {} }), 'X');
  ok(c14n && c14n.mag === 0, '1 G14 金额暂不可用 mag 0');
  // —— 2 趋势卡 ——
  const g23 = RT.g23({ status: 'ok', rows: [{ name: '甲', trades: 4, grossFen: -1234500, qtyMilli: 80000 }] }, { lossMinTrades: 3, lossLowPerTonFen: 0 });
  ok(g23.card && g23.card.mag === 1234500, '2 G23 mag＝|累计毛利|分（' + (g23.card && g23.card.mag) + '）');
  const g24 = RT.g24([{ name: '乙', n: 5, typical: 5, last: '2026-08-01', lastCode: 'C1' }], { status: 'ok', rows: [{ name: '乙', grossFen: 700000 }] }, '2026-10-16', { staleMinOrders: 3, staleDays: 30, staleFactor: 2 });
  ok(g24.cards.length === 1 && g24.cards[0].mag === 700000, '2 G24 mag＝近 90 天毛利绝对值（' + (g24.cards[0] && g24.cards[0].mag) + '）');
  const g25 = RT.g25([{ name: '丙', state: 'ok', prepaidFen: 1000000, occupiedFen: 900000 }], { creditUsedPct: 85 });
  ok(g25.cards.length === 1 && !(g25.cards[0].mag > 0), '2 G25 卡上只有额度和百分比，mag 不凭空给（' + g25.cards[0].mag + '）');
  // —— 3 produce ——
  const P20 = G.P20, P16 = G.P16;
  const TM = id => ({ id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
  const ALL = ['U-B0', 'U-A1'];
  const READY = { externalEnabled: true, appid: APPID, templates: { important: TM('TM-lab-imp'), ordinary: TM('TM-lab-ord') }, allowUserIds: ALL, environment: 'test' };
  const seed = () => {
    F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ notify: READY, quietHoursBJ: null });
    S.orders = [G.IN('L1', '2026-08-15', P20, 40, 900), G.IN('L2', '2026-10-05', P20, 60, 1000), G.OUT('O1', '2026-09-01', P20, 5, 4500)];
    S.prices = [G.PR(20, 910), G.PR(16, 940)];
    S.plans = [{ _id: 'PQ', schemeCode: 'FA-PQ', status: 'pending', salesOpenid: 'oT-S2', createTime: new Date('2026-10-10T02:00:00Z'), rows: [{ spec: P16, weight: 50, quotePrice: 940 }] }];
    F.setClock(Date.parse('2026-10-11T16:00:00Z') + 9 * 60 * MIN);
  };
  const NOW = Date.parse('2026-10-11T16:00:00Z') + 9 * 60 * MIN;
  const scanApi = async u => ({ items: [
    { id: 'g10', key: 'bigG10', kind: 'lowProfit', title: '大额利润过低', cells: [{ l: '合计', n: '99', cls: '' }], mag: 5000000000 },
    { id: 'g14', key: 'smallG14', kind: 'scale', title: '小额磅差', cells: [{ l: '合计', n: '1', cls: '' }], mag: 100 }] });
  const trend = { collect: async () => ({ items: S.users.filter(u => u._id === 'U-B0').map(u => ({ userId: u._id, role: 'boss', key: 'G23|甲', mag: 9000000, id: 'G23', content: 'c-g23' })) }) };
  const run = async rev => {
    seed();
    const sc = loadScan(rev);
    await sc.produce({ cfg: S.ai_trade_config.find(x => x._id === 'CONFIG'), appid: APPID, now: NOW, users: async () => S.users.filter(u => u.status === 'active'), scanApi, trend });
    return (S.ai_trade_outbox || []).filter(o => o.remind === true && o.userId === 'U-B0').map(o => o.remindKey);
  };
  const keys = await run(false);
  ok(keys.length === 3 && keys.some(k => k === 'api|bigG10') && keys.some(k => /^G23\|/.test(k)), '3 三线都有货：前 3 含大额 G10 与 G23（' + keys.join(' ; ') + '）');
  const base = (await (async () => { seed(); return require(path.join(F.FN_DIR, 'remind_scan.js')).plan({ orders: S.orders, plans: S.plans, prices: S.prices, users: S.users.filter(u => u.status === 'active') }, NOW).filter(x => x.userId === 'U-B0'); })());
  ok(base.length === 3, '3 G15～G20 线本身就有 3 条候选（' + base.length + '），比金额才挤得掉');
  ok(base.every(x => x.mag < 5000000000) && !keys.includes('api|smallG14'), '3 大额 G10 排在 G15～G20 之前，小额 G14 被挤出（' + keys.join(' ; ') + '）');
  const keys0 = await run(true);
  ok(!keys0.includes('api|bigG10'), '3 反证：mag 读回 0，大额 G10 被挤出前 3（' + keys0.join(' ; ') + '）——此行为绿代表反证确实改坏了行为');
  done();
})().catch(e => { console.error(e); process.exit(1); });
