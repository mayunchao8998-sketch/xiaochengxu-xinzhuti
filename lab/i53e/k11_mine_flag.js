// k11 53d ①：服务端回的 mine——认本人、搬家 oldOpenid、换绑退役；不认作废、别人、别单位；库里伪造的 mine 字段会不会原样透给前端
const H = require('./_h');
const { S, ok, call, oid, J, U, base, ADM, BOSS, BB, KP, SA, GA, GB } = H;
const OLD = oid('oldSA'), RET = oid('retSA'), REV = oid('revSA'), SB = oid('salesB'), SC = oid('salesC');
const ord = (id, code, so, extra) => Object.assign({ _id: id, code: code, mode: 'out', orgUnit: '仓储物流分公司', date: '2026-09-20', customerName: '甲钢铁有限公司', companyKey: '甲钢铁', salesOpenid: so, salesManager: '业务甲', _openid: KP, totalWeight: 10, items: [{ spec: 'Φ20×12000', weight: 10, price: 4100 }], status: 'completed', createTime: new Date(), rev: 1 }, extra || {});
(async () => {
  base([{ _id: 'sb', _openid: SB, name: '业务乙', role: 'sales', orgUnit: '仓储物流分公司', status: 'active', phone: '13000000014' },
        { _id: 'sc', _openid: SC, name: '业务丙', role: 'sales', orgUnit: '闻喜分公司', status: 'active', phone: '13000000015' }]);
  Object.assign(U('sa'), { orgUnit: '仓储物流分公司', oldOpenid: OLD, retiredOpenids: [RET], revokedOpenids: [{ oid: REV, from: 'wrong' }, REV + 'x'] });
  S.orders = [ord('o1', 'CK0M01', SA), ord('o2', 'CK0M02', OLD), ord('o3', 'CK0M03', RET), ord('o4', 'CK0M04', REV), ord('o5', 'CK0M05', SB, { mine: true, salesManager: '业务乙' }), ord('o6', 'CK0M06', SC, { orgUnit: '闻喜分公司', mine: true, salesManager: '业务丙' })];
  const want = { o1: true, o2: true, o3: true, o4: false, o5: false };
  const qo = await call(SA, { action: 'qOrders' });
  const rowsQ = (qo.data || []); const mq = {}; rowsQ.forEach(o => mq[o._id] = o.mine);
  console.log('    qOrders mine：' + J(mq));
  ok(Object.keys(want).every(k => !(k in mq) || mq[k] === want[k]), 'qOrders：本人/搬家/退役 true，作废/别人 false（库里伪造的 mine:true 被盖掉）');
  const fl = await call(SA, { action: 'qFlow', start: '2026-09-01', end: '2026-09-30', page: 0 });
  const mf = {}; ((fl.data && (fl.data.rows || fl.data.list || fl.data)) || []).forEach && ((fl.data.rows || fl.data.list || fl.data) || []).forEach(o => mf[o._id] = o.mine);
  console.log('    qFlow mine：' + J(mf));
  ok(Object.keys(mf).every(k => !(k in want) || mf[k] === want[k]), 'qFlow：同上');
  for (const id of Object.keys(want)) {
    const d = await call(SA, { action: 'qOrderDoc', id: id });
    ok(!d.ok || d.data.order.mine === want[id], 'qOrderDoc ' + id + ' mine=' + (d.ok ? d.data.order.mine : d.msg) + '（应 ' + want[id] + '）');
  }
  // 列表页另一个来源 qLedger：库里伪造的 mine 会不会原样透给业务经理（前端 canMarkInv 先看 mine）
  const lg = await call(SA, { action: 'qLedger', start: '2026-09-01', end: '2026-09-30' });
  const lgs = J(lg.data);
  const forged = /"_id":"o5"[^}]*"mine":true|"mine":true[^}]*"_id":"o5"/.test(lgs) || (Array.isArray(lg.data) && lg.data.some(o => o._id === 'o5' && o.mine === true));
  ok(!forged, 'qLedger 不把库里伪造的 mine:true 原样透出', 'qLedger 回的 o5 带 mine:true');
  // 别的岗位看到库里伪造的 mine？
  for (const [n, who] of [['领导', BOSS], ['分公司领导', BB], ['库管', KP], ['业务丙（别单位）', SC]]) {
    const r = await call(who, { action: 'qOrderDoc', id: 'o5' }), r2 = await call(who, { action: 'qOrders' });
    const hasMine = (r.ok && 'mine' in r.data.order && r.data.order.mine === true) || (r2.ok && (r2.data || []).some(o => o._id === 'o5' && o.mine === true));
    console.log('    ' + n + ' 看 o5：qOrderDoc=' + (r.ok ? 'mine=' + r.data.order.mine : r.msg) + '；qOrders 含 o5 mine=' + J(((r2.data || []).find(o => o._id === 'o5') || {}).mine));
    if (n === '业务丙（别单位）') ok(!hasMine, '别单位业务经理拿不到 o5 的 mine:true');
  }
  // 客户（公司甲）看自己公司的单：回包里有没有 mine / openid / 内部姓名
  const g = await call(GA, { action: 'qOrderDoc', id: 'o5' });
  console.log('    客户甲 qOrderDoc o5：' + (g.ok ? '键 ' + Object.keys(g.data.order || g.data).join(',') : g.msg));
  ok(!g.ok || !/mine|salesOpenid|_openid|业务乙/.test(J(g.data)), '客户回包无 mine / openid / 内部姓名', J(g.data).slice(0, 200));
  // 业务经理自己能不能把 mine 写进库：addOrder / updateOrder 带 mine:true
  const a = await call(SA, { action: 'addOrder', mode: 'out', date: '2026-09-26', customerName: '甲钢铁有限公司', truck: '晋A12345', driver: '张三', driverPhone: '13800000000', items: [{ spec: 'Φ20×12000', weight: 1, price: 4100 }], mine: true, salesOpenid: SB });
  const nd = S.orders.find(o => !/^o\d$/.test(o._id));
  console.log('    addOrder 带 mine / salesOpenid：' + (a.ok ? 'ok 存下 mine=' + (nd && nd.mine) + ' salesOpenid=' + (nd && (nd.salesOpenid === SB ? '别人' : nd.salesOpenid === SA ? '本人' : nd.salesOpenid)) : a.msg));
  ok(!nd || nd.mine === undefined, 'addOrder 不存客户端带来的 mine');
  H.end('k11');
})().catch(e => { console.error(e); process.exit(2); });
