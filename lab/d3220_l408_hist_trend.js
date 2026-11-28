// d3220 · 问088 L408 历史趋势：近两年各规格月度出货（出库加直发，作废不算，更正单按负吨并入）＋预付款流入
// 反证：撤掉任一处（岗位闸、意图岗位表、作废过滤、直发并入、24 个月封顶、预付无源标注），对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  gate: ['cloudfunctions/ai/histtrend.js', "const ROLES = ['boss', 'admin', 'sales'];", "const ROLES = ['boss', 'admin', 'sales', 'keeper', 'guest'];"],
  intent: ['cloudfunctions/ai/assistant.js', "histTrend:     { roles: ['boss', 'admin', 'sales'] },", "histTrend:     { roles: ['boss', 'admin', 'sales', 'keeper', 'guest'] },"],
  voided: ['cloudfunctions/ai/insight.js', "o.voided !== true && !o.stockOwner && (o.mode", "!o.stockOwner && (o.mode"],
  direct: ['cloudfunctions/ai/insight.js', "(o.mode === 'out' || o.mode === 'direct')", "(o.mode === 'out')"],
  cap: ['cloudfunctions/ai/histtrend.js', "const MAX_MONTHS = 24;", "const MAX_MONTHS = 240;"],
  nosrc: ['cloudfunctions/ai/histtrend.js', "else if (!isS) row['预付流入（万元）'] = ppNote;", "else if (!isS) row['预付流入（万元）'] = '0.000';"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js'), D = require('../cloudfunctions/ai/data.js'), TG = require('../cloudfunctions/ai/toolguard.js');
const S = 'Φ25×9m';
const orders = [
  { _id: 'o1', mode: 'out', date: '2026-09-10', items: [{ spec: S, weight: 10 }] },
  { _id: 'o2', mode: 'direct', date: '2026-09-12', items: [{ spec: S, weight: 5 }] },
  { _id: 'o3', mode: 'out', date: '2026-09-15', voided: true, items: [{ spec: S, weight: 99 }] },
  { _id: 'o4', mode: 'out', date: '2026-09-20', correctsCode: 'X', items: [{ spec: S, weight: -2 }] },
  { _id: 'o5', mode: 'in', date: '2026-09-02', items: [{ spec: S, weight: 80 }] },
  { _id: 'o6', mode: 'out', date: '2026-09-22', stockOwner: '某寄存方', items: [{ spec: S, weight: 40 }] },
  { _id: 'o7', mode: 'out', date: '2026-10-05', items: [{ spec: S, weight: 7 }] },
  { _id: 'o8', mode: 'out', date: '2023-01-05', items: [{ spec: S, weight: 3 }] }
];
const env = { orders: async () => orders, prices: async () => [], plans: async () => [] };
const day = '2026-10-19';
(async () => {
  D.config = async () => ({ fundBatches: [{ id: 'f1', date: '2026-09-05', amount: 500000 }, { id: 'f2', date: '2026-10-02', amount: 300000 }] });
  const run = (me, args) => A.answer(me, 'histTrend', args || {}, day, env);
  const boss = { role: 'boss', name: '领', orgUnit: '公司领导' };
  const r = await run(boss, { from: '2026-09-01' });
  const row = (m, sp) => (r.table || []).filter(x => x['月份'] === m && x['规格'] === sp)[0] || {};
  L.ok(row('2026-09', '全部规格')['出货（吨）'] === '13.000', '1 九月出货＝10＋直发 5－更正 2＝13.000 吨（作废、入库、寄存都不算）：' + row('2026-09', '全部规格')['出货（吨）']);
  L.ok((r.table || []).filter(x => x['月份'] === '2026-10' && x['规格'] !== '全部规格').map(x => x['出货（吨）']).join() === '7.000', '2 十月分规格 7.000 吨');
  L.ok(row('2026-09', '全部规格')['预付流入（万元）'] === '50.000' && row('2026-10', '全部规格')['预付流入（万元）'] === '30.000', '3 预付流入按月、万元三位：50.000／30.000');
  L.ok(/不含预测/.test(r.text) && !/应收/.test(r.text), '4 只陈述事实、不预测、无「应收」');
  const ro = await run(boss, { from: '2020-01-01' });
  L.ok(ro.data && ro.data.months === 24 && ro.data.from === '2024-11', '5 起日太早：封顶 24 个月（' + (ro.data && ro.data.months) + '，' + (ro.data && ro.data.from) + '）');
  L.ok(!(ro.table || []).some(x => x['月份'] === '2023-01'), '6 24 个月之外的月份不出');
  D.config = async () => ({ fundBatches: [] });
  const rn = await run(boss, { from: '2026-09-01' });
  L.ok(rn.table.filter(x => x['规格'] === '全部规格').every(x => x['预付流入（万元）'] === '暂无数据源') && /暂无数据源/.test(rn.text), '7 没找到预付来源：整列标「暂无数据源」，不写 0');
  const rd = await run({ role: 'boss', orgUnit: '某分公司' }, {});
  L.ok(rd.refused === true || !(rd.table && rd.table.length), '8 分公司领导（非全口径）拒');
  const rt = await run({ role: 'boss', orgUnit: '贸易分公司', bookAll: true }, { from: '2026-09-01' });
  L.ok(rt.table && rt.table.length > 0, '9 贸易分公司领导同公司领导可看');
  for (const [role, nm] of [['guest', '客户'], ['keeper', '库管']]) {
    const x = await run({ role, name: 't', company: '某公司' }, { from: '2026-09-01' });
    L.ok(!(x.table && x.table.length) && !/出货/.test(x.text || ''), '10 ' + nm + ' 调一次：拒（' + String(x.text || '').slice(0, 24) + '）');
  }
  { const x = await run({ role: 'sales', name: 't', company: '某公司', _openid: 'oX' }, { from: '2026-09-01' }); L.ok(!!(x.data) && x.data.tons === 0 && !(x.table || []).some(y => y['规格'] !== '全部规格') && !(x.table || []).some(y => '预付流入（万元）' in y), '10c 业务经理（问737 只算本人名下）：别人名下的出货一吨不出、不给预付流入（' + String(x.text || '').slice(0, 24) + '）'); }
  // 问1081-14（审核退回项 2）：问737 之后业务经理走新路径（不再被拒），按本人名下算——精确期望：o1（九月 10 吨）归 oX、o7（十月 7 吨）归 oY，其余无业务员
  { const own = orders.map(o => o._id === 'o1' ? Object.assign({}, o, { salesOpenid: 'oX' }) : o._id === 'o7' ? Object.assign({}, o, { salesOpenid: 'oY' }) : o);
    const envS = { orders: async () => own, prices: async () => [], plans: async () => [] };
    const asS = (oid) => A.answer({ role: 'sales', name: 't', company: '某公司', _openid: oid }, 'histTrend', { from: '2026-09-01' }, day, envS);
    const xr = await asS('oX'), yr = await asS('oY');
    const cell = (r, m) => ((r.table || []).filter(z => z['月份'] === m && z['规格'] === '全部规格')[0] || {})['出货（吨）'];
    L.ok(cell(xr, '2026-09') === '10.000' && cell(xr, '2026-10') === '0.000' && xr.data.tons === 10, '10d 业务经理 oX 只见本人名下：九月 10.000、十月 0.000、合计 10 吨（实得 ' + cell(xr, '2026-09') + '／' + cell(xr, '2026-10') + '／' + xr.data.tons + '）');
    L.ok(cell(yr, '2026-09') === '0.000' && cell(yr, '2026-10') === '7.000' && yr.data.tons === 7, '10e 业务经理 oY 只见本人名下：九月 0.000、十月 7.000、合计 7 吨（实得 ' + cell(yr, '2026-09') + '／' + cell(yr, '2026-10') + '／' + yr.data.tons + '）'); }
  L.ok(/histTrend:\s+\{ roles: \['boss', 'admin', 'sales'\] \}/.test(L.src('cloudfunctions/ai/assistant.js')), '10b 意图岗位表只列 boss、admin、sales（问737 业务经理开，与工具内闸双层）');
  const cat = A.TOOLS && A.TOOLS.getShipTrend;
  { const KW = require('../cloudfunctions/ai/toolsel.js').KW; L.ok(cat && !/别名[:：]/.test(cat.description) && ['历史趋势', '月度出货'].every(q => KW.getShipTrend.test(q)) && cat.parameters.properties.from && cat.parameters.properties.to && cat.parameters.properties.spec && !cat.parameters.properties.limit && !cat.parameters.properties.offset, '11 工具表登记，别名走路由关键词（问088 L155：说明里不堆别名），不带分页参数（a27a610ec 3b-a 删 limit、offset）'); }
  L.ok(TG.canonName('stock_trend') === 'getShipTrend', '12 toolguard 别名');
  L.done(__filename, { gate: 1, intent: 1, voided: 1, direct: 1, cap: 1, nosrc: 1 });
})();
