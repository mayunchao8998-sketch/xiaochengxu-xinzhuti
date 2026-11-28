// d2483 · 2026-10-18 问058-9／11／14／15／16／17
//   9  直发单（事后单只能记）：领导角色（boss）本人录判亏直发单不拦（boss 调不到 addOrder／settleSale，用桩放开入口直调该分支）；运维（admin）不是领导，和业务经理一样挂待确认，照常落已结算、写 lossConfirm(kind=direct,via=self,bookFen)＋日志；业务经理的单仍待确认；待确认 direct 不能退回
//   11 算不出时领导本人照出（运维同业务经理挂待确认）：放行，写 lossConfirm(unavailable,via=self)＋日志「账面盈亏算不出，领导本人照出」
//   14 撤销销售结算：dateChange 待确认随之撤回（队列无此单、写日志），重结算低价照常判亏送审
//   15 运维订正（fixOrderRows forceSettled）改已结算单日期：同走改日期重判
//   16 钩子 __d2481hook 只在 LAB_HOOKS=1 时生效
//   17 队列确认时原待确认是「亏」、现在算不出：不放行，拒绝并把待确认换成算不出型
// 撤修再红：D2483_REVERT=r9|rA|r11|r14|r15|r16|r17|rB 在内存里换回修前写法，对应组必须红；反向用例仍绿。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const REVERT = process.env.D2483_REVERT || '';
const RV = {
  r9: { from: "lossGate(me, e, { noBlock: true }, data", to: "lossGate(me, e, null, data" },
  rA: { from: "function selfLeader(me) { return me && me.role === 'boss' && isTopLeader(me) ? me : null; }", to: "function selfLeader(me) { return isTopLeader(me) ? me : null; }" },
  r11: { from: "if (!(ctx && ctx.leader)) return { confirm: { by: leader0.name", to: "if (false) return { confirm: { by: leader0.name" },
  r14: { from: "if (!p || p.kind !== 'dateChange') return", to: "if (true) return" },
  r15: { from: "const rj = await dateRejudge(me, o, upd.date, items);", to: "const rj = { upd: {}, logs: [] };" },
  r16: { from: "process.env.LAB_HOOKS === '1' && ", to: "" },
  // 问499 前置表是第二道（同一条判断），撤修要两道一起撤才露出来
  rB: [{ from: "if (!isActive(me) || !selfLeader(me)) return fail(NOPE_MSG);", to: "if (!isActive(me) || !isTopLeader(me)) return fail(NOPE_MSG);" },
       { from: "confirmLossSettle: [function (m) { return !!selfLeader(m); }, NOPE_MSG, NOPE_MSG]", to: "confirmLossSettle: [function (m) { return !!isTopLeader(m); }, NOPE_MSG, NOPE_MSG]" }],
  r17: { from: "if (ctx && ctx.leader && !ctx.unavail) {   // 问058-17", to: "if (false) {   // 问058-17" }
};
const api = load('cloudfunctions/api/index.js', RV[REVERT] ? { replace: [].concat(RV[REVERT]) } : undefined);
// 桩：放开 boss 进 addOrder／settleSale 的入口（真实入口只有业务岗和运维），直调 lossGate 的领导本人分支
const apiB = load('cloudfunctions/api/index.js', { replace: [
  { from: "if (!canWrite(me)) return fail('只有业务岗可以登记单据');", to: '' },
  { from: "if (mode !== 'in' && !isSales(me)) return fail('出库单与直发单由业务经理登记');", to: '' },
  { from: "if (!isSales(me)) return fail('销售结算价由业务经理回填');", to: '' },
  // 问499 前置权限表（reqPreAuthMsg）先于动作拒掉领导：桩把这几行一并放开，才走得到动作里的直发分支
  { from: "if (!canWrite(m)) return '只有业务岗可以登记单据';", to: '' },
  { from: "return isSales(m) ? '' : '出库单与直发单由业务经理登记';", to: "return '';" },
  { from: "settleSale: [isSales, '销售结算价由业务经理回填', A_OFF]", to: "settleSale: [function () { return true; }, '', A_OFF]" },
  { from: "settleSaleBatch: [isSales, '销售结算价由业务经理回填', A_OFF]", to: "settleSaleBatch: [function () { return true; }, '', A_OFF]" }].concat(RV[REVERT] ? RV[REVERT] : []) });
const SPEC = 'Φ20×12000';
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
let rq = 0;
const callB = async (w, a) => { as(w); return apiB.main(Object.assign({ reqId: 'g2480-req-' + String(++rq).padStart(6, '0') }, a)); };
const call = async (w, a) => { as(w); return api.main(Object.assign({ reqId: 'g2480-req-' + String(++rq).padStart(6, '0') }, a)); };
const U = [{ _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }];
const PRICES = [{ _id: 'P', date: '2026-09-01', spread: 103, items: [{ diameter: 20, category: '螺纹钢', mill: 3300 }] }];
const IN = (id, date, w, pr) => ({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const OUT = x => Object.assign({ _id: 'L', code: 'CK-L', mode: 'out', wxStatus: 'done', date: ago(2), voided: false, salesOpenid: 'o-s', salesManager: '业务甲', party: '客户甲', orgUnit: '贸易分公司', channel: 'external', payStatus: 'paid', mode2: '',
  totalWeight: 10, totalPieces: 4, totalSale: 11000, items: [{ spec: SPEC, weight: 10, pieces: 4, salePrice: 1100, saleAmount: 11000, lineId: 'l1' }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', settleStatus: 'none', logs: [], createTime: new Date() }, x || {});
const seed = (o, prices) => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.users = JSON.parse(JSON.stringify(U)); S.orders = o; S.plans = []; S.prices = prices === undefined ? [] : JSON.parse(JSON.stringify(prices)); S.requests = []; S.counters = []; S.oplogs = []; S.config = [{ _id: 'subscribe' }]; };
const od = id => S.orders.find(o => o._id === id);
const lastOrder = () => S.orders[S.orders.length - 1];
const logHas = (o, re) => (o.logs || []).some(l => re.test(JSON.stringify(l)));
const BASE = () => [IN('A', ago(30), 40, 1000)];
const addDirect = (who, price) => (who === 'o-b' ? callB : call)(who, { action: 'addOrder', order: Object.assign(who === 'o-a' ? { salesUid: 's' } : {}, { mode: 'direct', date: TODAY, party: '客户甲', address: '太原', items: [{ spec: SPEC, cat: '螺纹钢', weight: 10, pieces: 4, salePrice: price }] }) });
(async () => {
  let r, d;
  console.log('【d2483】直发单领导本人录／算不出照出／撤销结算／运维订正／钩子' + (REVERT ? '（撤修 ' + REVERT + '）' : ''));

  console.log('\n══ 问058-9 直发单领导／运维本人录判亏单不拦 ══');
  seed(BASE(), PRICES);
  r = await addDirect('o-b', 1000); d = lastOrder();
  ok('r9.1', r.ok && d && d.mode === 'direct' && d.saleSettleStatus === 'settled' && !d.lossPending && !(r.data && r.data.lossPending), '领导本人录判亏直发单：不拦，照常落已结算，不送待确认');
  ok('r9.2', d && d.lossConfirm && d.lossConfirm.kind === 'direct' && d.lossConfirm.via === 'self' && typeof d.lossConfirm.bookFen === 'number' && d.lossConfirm.bookFen < 0, '写 lossConfirm：kind=direct、via=self、记下账面盈亏');
  ok('r9.3', d && logHas(d, /领导本人录直发单/) && logHas(d, /账面亏/), '写日志「领导本人录直发单，账面亏 X 元」');
  seed(BASE(), PRICES);
  r = await addDirect('o-s', 1000); d = lastOrder();
  ok('r9.4', r.ok && r.data.lossPending === true && d.lossPending && d.lossPending.kind === 'direct' && d.saleSettleStatus !== 'settled' && !d.lossConfirm, '【反向】业务经理录同一张判亏直发单：仍送领导确认，不落已结算');
  seed(BASE(), PRICES);
  r = await addDirect('o-b', 4000); d = lastOrder();
  ok('r9.5', r.ok && d.saleSettleStatus === 'settled' && !d.lossConfirm && !logHas(d, /领导本人录直发单/), '【反向】领导录盈利直发单：不写确认记、不写日志');
  seed(BASE(), PRICES);
  r = await addDirect('o-a', 1000); d = lastOrder();
  ok('r9.8', r.ok && r.data.lossPending === true && d.lossPending && d.lossPending.kind === 'direct' && d.saleSettleStatus !== 'settled' && !d.lossConfirm, '运维（不是领导）录判亏直发单：仍可落库记账，但挂待确认、返回 lossPending，不能自己放行');
  seed(BASE(), PRICES);
  r = await addDirect('o-s', 1000); d = lastOrder();
  r = await call('o-b', { action: 'confirmLossSettle', id: d._id, back: true });
  ok('r9.6', !r.ok && /只能确认，不能退回/.test(String(r.msg || r.message || r.error || '')) && !!od(d._id).lossPending, '直发单待确认不能退回：报「直发单已发货，只能确认，不能退回」，待确认还在');
  r = await call('o-b', { action: 'confirmLossSettle', id: d._id, confirmLossFen: od(d._id).lossPending.bookFen });
  ok('r9.7', r.ok && od(d._id).saleSettleStatus === 'settled', '【反向】直发单领导确认照常放行');

  console.log('\n══ 问058-11 算不出，领导／运维本人照出 ══');
  seed(BASE(), []);
  r = await addDirect('o-b', 4000); d = lastOrder();
  ok('r11.1', r.ok && d.saleSettleStatus === 'settled' && d.lossConfirm && d.lossConfirm.unavailable === true && d.lossConfirm.via === 'self', '领导录直发单、账面盈亏算不出：放行，写 lossConfirm(unavailable，via=self)');
  ok('r11.2', logHas(d, /账面盈亏算不出，领导本人照出/), '写日志「账面盈亏算不出，领导本人照出」');
  seed(BASE().concat([OUT()]).concat([IN('Y', 'bad', 1, 1)]));
  r = await callB('o-b', { action: 'settleSale', id: 'L', price: 1100 });
  ok('r11.3', r.ok && od('L').saleSettleStatus === 'settled' && od('L').lossConfirm && od('L').lossConfirm.unavailable === true && od('L').lossConfirm.via === 'self' && logHas(od('L'), /领导本人照出/), '领导走 settleSale、本规格有坏单算不出：放行，同样写确认记和日志');
  seed(BASE().concat([OUT()]).concat([IN('Y', 'bad', 1, 1)]));
  r = await call('o-s', { action: 'settleSale', id: 'L', price: 1100 });
  ok('r11.4', od('L').lossPending && od('L').lossPending.unavail === true && !od('L').lossConfirm && od('L').saleSettleStatus !== 'settled', '【反向】业务经理同一单算不出：仍送领导确认');
  seed(BASE(), []);
  r = await addDirect('o-a', 4000); d = lastOrder();
  ok('r11.6', r.ok && d.lossPending && d.lossPending.unavail === true && d.saleSettleStatus !== 'settled' && !d.lossConfirm, '运维录直发单、算不出：不能自己照出，挂待确认（算不出型）');
  seed(BASE().concat([OUT()]).concat([IN('Y', 'bad', 1, 1)]));
  r = await call('o-a', { action: 'settleSale', id: 'L', price: 1100 });
  ok('r11.7', od('L').lossPending && od('L').lossPending.unavail === true && od('L').saleSettleStatus !== 'settled' && !od('L').lossConfirm, '运维走 settleSale、算不出：同样挂待确认，不自己照出');
  seed(BASE().concat([OUT()]));
  r = await callB('o-b', { action: 'settleSale', id: 'L', price: 1100 });
  ok('r11.5', r.ok && od('L').saleSettleStatus === 'settled' && !od('L').lossConfirm, '【反向】健康库盈利单领导结算：不写确认记');

  console.log('\n══ 问058-14／15 改日期待确认的撤销结算与运维订正 ══');
  const dbase = () => seed([IN('A', ago(60), 10, 1000), IN('B', ago(50), 10, 5000), OUT({ _id: 'M', code: 'CK-M', date: ago(20) }), OUT({ date: ago(30) })]);
  const settled = async () => { dbase(); await call('o-s', { action: 'settleSale', id: 'L', price: 1100 }); return JSON.parse(JSON.stringify(od('L'))); };
  const qIds = async () => { as('o-b'); const q = await api.main({ action: 'qLossPending' }); return q.ok ? q.data.map(z => z.id) : []; };
  // 14：先用运维订正造一个 dateChange 待确认（走问058-15 的路径），再撤销结算
  let a = await settled();
  r = await call('o-a', { action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [{ code: 'CK-L', forceSettled: true, why: '演练', head: { date: ago(10) } }] });
  const b = od('L');
  ok('r15.1', r.ok && b.date === ago(10) && b.saleSettleStatus === 'settled' && b.saleSettleNo === a.saleSettleNo, '运维订正已结算单日期：日期改了，结算状态与结算号不动');
  ok('r15.2', !!b.lossPending && b.lossPending.kind === 'dateChange' && b.lossPending.bookFen < 0 && logHas(b, /改日期后重判为亏损，待领导确认/), '同走改日期重判：打 dateChange 待确认（账面亏），写日志');
  ok('r15.3', (await qIds()).indexOf('L') >= 0, '进领导待确认队列');
  a = await settled();
  Object.assign(od('L'), { lossConfirm: { by: '旧', at: new Date(), code: 'CK-L', bookFen: -1 } });
  r = await call('o-a', { action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [{ code: 'CK-L', forceSettled: true, why: '演练', head: { date: ago(10) } }] });
  ok('r15.4', !od('L').lossConfirm && logHas(od('L'), /旧亏损确认作废留痕/), '运维订正日期：旧 lossConfirm 移进日志、清掉');
  a = await settled();
  r = await call('o-a', { action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [{ code: 'CK-L', forceSettled: true, why: '演练', head: { note: '改备注' } }] });
  ok('r15.5', !od('L').lossPending, '【反向】运维订正不碰日期：不重判、不挂待确认');
  a = await settled();
  r = await call('o-a', { action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [{ code: 'CK-L', forceSettled: true, why: '演练', head: { date: ago(35) } }] });
  ok('r15.6', !od('L').lossPending && logHas(od('L'), /重判不亏/), '【反向】订正到另一个仍盈利的日期：重判不亏，不挂待确认');
  // 14
  a = await settled();
  await call('o-a', { action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [{ code: 'CK-L', forceSettled: true, why: '演练', head: { date: ago(10) } }] });
  r = await call('o-b', { action: 'unsettleSale', id: 'L' });
  const u = od('L');
  ok('r14.1', r.ok && u.saleSettleStatus === 'none' && !u.lossPending, '撤销销售结算：dateChange 待确认一并清掉');
  ok('r14.2', (await qIds()).indexOf('L') < 0 && logHas(u, /撤销结算，改日期待确认随之撤回/), '领导队列里没有此单；写日志「撤销结算，改日期待确认随之撤回」');
  r = await call('o-s', { action: 'settleSale', id: 'L', price: 1100 });
  ok('r14.3', od('L').lossPending && od('L').lossPending.kind !== 'dateChange' && od('L').saleSettleStatus !== 'settled', '重结算照常过闸：新日期吃 B(5000)，1100 判亏送审');
  a = await settled();
  r = await call('o-b', { action: 'unsettleSale', id: 'L' });
  ok('r14.4', r.ok && od('L').saleSettleStatus === 'none' && !logHas(od('L'), /改日期待确认随之撤回/), '【反向】没有 dateChange 待确认的单撤销结算：照旧，不写撤回日志');

  console.log('\n══ 问058-16 钩子只在演练环境变量下生效 ══');
  let hit = 0; global.__d2481hook = async () => { hit++; };
  const envOld = process.env.LAB_HOOKS;
  a = await settled();
  await call('o-a', { action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [{ code: 'CK-L', forceSettled: true, why: '演练', head: { date: ago(10) } }] });
  const fen = (od('L').lossPending || {}).bookFen;   // 撤修时待确认可能不存在：取值不崩，由后面的断言判红
  delete process.env.LAB_HOOKS;
  hit = 0; r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: fen });
  ok('r16.1', r.ok && hit === 0, '没设 LAB_HOOKS：钩子不被读，确认照常成功');
  a = await settled();
  await call('o-a', { action: 'fixOrderRows', key: 'FIX-ROWS-GO', patches: [{ code: 'CK-L', forceSettled: true, why: '演练', head: { date: ago(10) } }] });
  process.env.LAB_HOOKS = '1'; hit = 0;
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: od('L').lossPending.bookFen });
  ok('r16.2', r.ok && hit === 1, '【反向】LAB_HOOKS=1：钩子照常被调用一次');
  delete global.__d2481hook; if (envOld === undefined) delete process.env.LAB_HOOKS; else process.env.LAB_HOOKS = envOld;

  console.log('\n══ 问058-17 队列确认时原「亏」现「算不出」 ══');
  seed(BASE().concat([OUT()]));
  await call('o-s', { action: 'settleSale', id: 'L', price: 500 });
  const f0 = (od('L').lossPending || {}).bookFen;   // 同上
  S.orders.push(IN('Y', 'bad', 1, 1));   // 之后本规格出现坏单，FIFO 算不出
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: f0 });
  ok('r17.1', !r.ok && /账面盈亏变了，请刷新后重新确认/.test(String(r.msg || r.message || r.error || '')) && od('L').saleSettleStatus !== 'settled' && !od('L').lossConfirm, '原待确认「亏」、确认时变「算不出」：拒绝并报「账面盈亏变了，请刷新后重新确认」，没放行');
  ok('r17.2', od('L').lossPending && od('L').lossPending.unavail === true && od('L').lossPending.bookFen === null, '待确认换成算不出型（unavail，bookFen 为空）');
  ok('r17.2b', logHas(od('L'), /亏损单送领导确认/) && od('L').lossPending.kind !== undefined, '换成算不出型的同时写了日志（与拒绝同一事务）');
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L' });
  ok('r17.3', r.ok && od('L').saleSettleStatus === 'settled' && od('L').lossConfirm && od('L').lossConfirm.unavailable === true, '刷新后按算不出型确认：不带数，放行并写确认记');
  seed(BASE().concat([OUT()]));
  await call('o-s', { action: 'settleSale', id: 'L', price: 500 });
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L', confirmLossFen: od('L').lossPending.bookFen });
  ok('r17.4', r.ok && od('L').saleSettleStatus === 'settled' && od('L').lossConfirm && od('L').lossConfirm.bookFen < 0, '【反向】算得出且账面盈亏没变：照常确认放行');

  console.log('\n══ 问058 裁定 放行只给领导角色（boss 且顶层），运维不能放行、能看队列 ══');
  seed(BASE(), PRICES);
  r = await addDirect('o-s', 1000); d = lastOrder();
  const fenB = od(d._id).lossPending.bookFen;
  r = await call('o-a', { action: 'confirmLossSettle', id: d._id, confirmLossFen: fenB });
  ok('rB.1', !r.ok && od(d._id).saleSettleStatus !== 'settled' && !!od(d._id).lossPending && !od(d._id).lossConfirm, '运维（admin）放行：必拒，单仍待确认、未结算、无确认记');
  r = await call('o-a', { action: 'confirmLossSettle', id: d._id, back: true });
  ok('rB.2', !r.ok && !!od(d._id).lossPending, '运维退回也拒：待确认还在');
  r = await call('o-a', { action: 'qLossPending' });
  ok('rB.3', r.ok && Array.isArray(r.data) && r.data.some(x => x.id === d._id), '【反向】运维看待确认队列不变：仍能看到该单');
  r = await call('o-b', { action: 'confirmLossSettle', id: d._id, confirmLossFen: fenB });
  ok('rB.4', r.ok && od(d._id).saleSettleStatus === 'settled' && od(d._id).lossConfirm && od(d._id).lossConfirm.byRole === 'boss', '【反向】顶层领导（boss）放行通过：落已结算，确认记为 boss');

  console.log(bad ? '\nd2483 ❌ ' + bad + ' 项不过' : '\nd2483 ✅ 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('  ❌ FAIL 脚本中途抛错，按红处理：' + String(e && e.message || e)); process.exit(1); });
