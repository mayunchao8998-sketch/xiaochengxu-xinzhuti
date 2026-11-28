// d7012 问953-B4 getMargin 按业务经理分组：谁毛利率最低／谁没开单；业务经理只看自己；分公司领导不分组；带筛选不给没开单名单。
// 反证：撤掉 groupBy=sales、撤掉业务经理只看本人（own）、撤掉名册反选、撤掉分公司领导闸，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  grp: ['cloudfunctions/ai/tools2.js', "(by === 'sales' ? mgOf(o) : oc)", "oc"],
  grp2: ['cloudfunctions/ai/tools2.js', "(by === 'sales' ? sel.m : sel.oc)", "sel.oc"],
  own: ['cloudfunctions/ai/tools2.js', "if (me.role === 'sales' && !own(me, o)) return;\n    if (!SQm.keep", "if (false) return;\n    if (!SQm.keep"],
  idle: ['cloudfunctions/ai/tools2.js', "x && x.role === 'sales' && x.name && !g[x.name]", "x && x.role === 'sales' && x.name && true"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js');
const T2 = require('../cloudfunctions/ai/tools2.js');
const S = 'Φ20×9000';
const orders = [
  { _id: 'i1', mode: 'in', code: 'RK-1', date: '2026-10-01', items: [{ spec: S, weight: 100, settled: true, costPrice: 3000, costAmount: 300000 }] },
  { _id: 'o1', mode: 'out', wxStatus: 'done', code: 'CK-1', date: '2026-10-05', customerName: '甲客', salesManager: '张三', salesOpenid: 'u1', items: [{ spec: S, weight: 50, saleAmount: 200000 }] },
  { _id: 'o2', mode: 'out', wxStatus: 'done', code: 'CK-2', date: '2026-10-06', customerName: '乙客', salesManager: '李四', salesOpenid: 'u2', items: [{ spec: S, weight: 20, saleAmount: 60000 }] },
  { _id: 'o3', mode: 'out', wxStatus: 'done', code: 'CK-3', date: '2026-10-07', customerName: '丙客', salesManager: '', items: [{ spec: S, weight: 5, saleAmount: 20000 }] }
];
const staff = [{ name: '张三', role: 'sales', ids: ['u1'] }, { name: '李四', role: 'sales', ids: ['u2'] }, { name: '王五', role: 'sales', ids: ['u3'] }, { name: '赵六', role: 'keeper', ids: ['u4'] }];
const env = { orders: async () => orders, ownOrders: async () => orders, prices: async () => [], plans: async () => [], staff: async () => staff };
(async () => {
  const q = (me, a) => T2.ANSWER.margin(me, Object.assign({ start: '2026-10-01', end: '2026-10-31', groupBy: 'sales' }, a || {}), '2026-11-12', env);
  const boss = { role: 'boss', name: '领', orgUnit: '公司领导' };
  const r = await q(boss);
  const gs = (r.data && r.data.groups) || [];
  const by = {}; gs.forEach(x => { by[x.key] = x; });
  L.ok(by['张三'] && by['张三'].tons === 50 && by['张三'].gross === 50000, '1 张三 50 吨、毛利 50000（FIFO 成本 3000）：' + JSON.stringify(by['张三']));
  L.ok(by['李四'] && by['李四'].tons === 20 && by['李四'].gross === 0, '2 李四 20 吨、毛利 0');
  L.ok(by['未记业务经理'] && by['未记业务经理'].tons === 5, '3 没记业务经理的单归「未记业务经理」，不丢不编名');
  L.ok(Math.abs(gs.reduce((a, x) => a + x.tons, 0) - r.data.tons) < 1e-6 && Math.abs(gs.reduce((a, x) => a + x.gross, 0) - r.data.gross) < 1e-6, '4 各人合计＝总计（吨和毛利都对得上）');
  L.ok(JSON.stringify(r.data.idleSales) === JSON.stringify(['王五']) && /没有卖出的业务经理：王五/.test(r.text), '5 名册反选：这段时间没卖出的业务经理＝王五（库管赵六不算）：' + JSON.stringify(r.data.idleSales));
  const rs = await q(boss, { spec: S });
  L.ok(rs.data.idleSales === undefined && !/没有卖出的业务经理/.test(rs.text), '6 带规格筛选时不给「没开单」名单（范围不同不能反选）');
  // 业务经理：只看自己
  const s1 = await q({ role: 'sales', name: '张三', _openid: 'u1' });
  const k1 = ((s1.data && s1.data.groups) || []).map(x => x.key);
  L.ok(k1.join() === '张三' && s1.data.tons === 50 && s1.data.idleSales === undefined && !/李四|王五/.test(s1.text + JSON.stringify(s1.table)), '7 业务经理张三只看到自己：一组、50 吨，不见李四和没开单名单：' + k1.join());
  const s3 = await q({ role: 'sales', name: '王五', _openid: 'u3' });
  L.ok(!s3.data || (s3.data.tons === 0 || !(s3.data.groups || []).length), '8 没有成交的业务经理：什么都看不到别人的（' + String(s3.text).slice(0, 30) + '）');
  // 分公司领导：不分组、不给名单
  const u = await q({ role: 'boss', name: '分', orgUnit: '某分公司' });
  L.ok(!(u.data && u.data.groups) && !/王五|李四|张三/.test(u.text + JSON.stringify(u.table || [])), '9 分公司领导按人分组：仍只给本单位合计，不暴露人名');
  // 其余分组不变
  const sp = await q(boss, { groupBy: 'spec' });
  L.ok(sp.data.groups.length === 1 && sp.data.groups[0].key === S && sp.data.idleSales === undefined, '10 按规格仍照旧');
  const bad = await q(boss, { groupBy: '__proto__' });
  L.ok(/业务经理/.test(bad.text) && !bad.data, '11 不认的 groupBy 仍提示，提示里带业务经理');
  const zh = await q(boss, { groupBy: '业务经理' });
  L.ok(zh.data && zh.data.groups.length === 3, '12 中文「业务经理」也认');
  const KW = require('../cloudfunctions/ai/toolsel.js').KW, tool = A.TOOLS.getMargin;
  L.ok(tool.parameters.properties.groupBy.enum.indexOf('sales') >= 0 && /业务经理/.test(tool.description) && ['谁的毛利率最低', '这周谁没开单', '哪个业务经理毛利最高'].every(x => KW.getMargin.test(x)), '13 工具描述和参数枚举带 sales，选工具词表认得问法');
  orders.push({ _id: 'd1', mode: 'direct', code: 'ZF-1', date: '2026-10-08', customerName: '丁客', salesManager: '王五', salesOpenid: 'u3', items: [{ spec: S, weight: 10, saleAmount: 40000, costPrice: 3500 }] });
  const dr = await q(boss);
  const d5 = ((dr.data && dr.data.groups) || []).filter(x => x.key === '王五')[0];
  L.ok(d5 && d5.tons === 10 && d5.sale === 40000, '14 直发单也按业务经理归组：王五 10 吨 40000：' + JSON.stringify(d5));
  L.ok(JSON.stringify(dr.data.idleSales) === '[]', '15 王五有直发后，没开单名单为空');
  L.done(__filename, { grp: 1, grp2: 1, own: 1, idle: 1 });
})();
