// d305 · 2026-09-25 本机代码：审核 5bb 第 58 条（Codex 第 6 条）——reqEnd 按这次写过的每张单逐个核，不按集合命中数
// ① 同一集合两张单、只盖上一张 → 结果未明（不报办成）；② 两个请求并发写同一张单 → 两个都回成功（原来单字段 lastReqId 互相盖，先写完的误报结果未明）；
// ③ reqTrail / doneReqs 不下发
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const RID = s => 'r' + require('crypto').createHash('sha1').update(String(s)).digest('hex').slice(0, 32);
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 1, pieces: 1, price: 3500, salePrice: 3500, quotePrice: 3500 }];
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('boss', 'boss', { orgUnit: '公司领导' }), U('keeper', 'keeper'), U('keeper2', 'keeper'), U('admin', 'admin'), U('sA', 'sales', { orgUnit: '公司领导' }), U('w', 'wenxi'), U('w2', 'wenxi')];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.reqResults = [];
  S.orders.push({ _id: 'IN0', code: 'RK-0', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 500, pieces: 250 }], totalWeight: 500, logs: [] });
  S.prices = [{ _id: 'PR', date: '2026-09-24', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.__eatTrail = null; S.__crashAfterWrite = null;
}
const T = (no, drv) => ({ truckNo: no, driver: drv, driverPhone: '13811112222', rows: ROWS });
const PLAN2 = id => ({ _id: id, _openid: 'o-sA', byRole: 'sales', salesOpenid: 'o-sA', salesManager: 'sA', orgUnit: '公司领导', customerName: A, schemeCode: 'SH-' + id, status: 'pending',
  projectName: '项目', address: '闻喜', trucks: [T('晋A12345', '老王'), T('晋A54321', '老李')], rows: ROWS, totalWeight: 2, date: '2026-09-24', createTime: new Date(), logs: [] });
const rec = k => S.reqResults.find(x => x._id === k) || {};
const has = (d, k) => !!d && Array.isArray(d.doneReqs) && d.doneReqs.indexOf(k) >= 0;

(async () => {
  console.log('\n【d305】58 完成标记按单逐张核');

  console.log('\n① 同一集合两张单、只盖上一张 → 结果未明');
  seed(); S.plans = [PLAN2('P1')];
  const K1 = RID('58-two');
  S.__eatTrail = { col: 'orders', skip: 1, then: { skip: 1 } };   // 批出两张出库单，第二张的 reqTrail 没写上（2026-09-27 79：批准后先给两张单写 noticeAt，第二张那一笔也吃掉，不然它把编号补上了）
  as('o-boss'); let r = await api.main({ action: 'reviewPlan', id: 'P1', planId: 'P1', pass: true, reqId: K1 });
  const outs = S.orders.filter(o => o.planId === 'P1');
  ok(outs.length === 2 && outs.filter(o => Array.isArray(o.reqTrail) && o.reqTrail.indexOf(K1) >= 0).length === 1, '（前提）两张出库单只有一张带上本次编号');
  ok(!r.ok && r.unknown && rec(K1).done !== true && !outs.some(o => has(o, K1)), '★ 58-1 同集合两张只盖上一张：结果未明，不落完成点、一张都不打完成标记（' + (r.msg || 'ok') + '）');
  as('o-boss'); r = await api.main({ action: 'reviewPlan', id: 'P1', planId: 'P1', pass: true, reqId: K1 });
  ok(!r.ok && r.unknown && S.orders.filter(o => o.planId === 'P1').length === 2, '58-2 同编号再来：仍结果未明，不重办（仍两张）');
  seed(); S.plans = [PLAN2('P2')];
  const K2 = RID('58-two-ok');
  as('o-boss'); r = await api.main({ action: 'reviewPlan', id: 'P2', planId: 'P2', pass: true, reqId: K2 });
  const outs2 = S.orders.filter(o => o.planId === 'P2');
  ok(r.ok && rec(K2).done === true && outs2.length === 2 && outs2.every(o => has(o, K2)) && has(S.plans[0], K2), '58-3 护栏：两张都盖上 → 办成，计划和两张出库单都打完成标记');

  console.log('\n② 两个请求并发写同一张单 → 两个都回成功');
  // 同一张出库单两辆车，两个闻喜库账号同时传（同 d151 ③）：两次都写这一张 orders，原来先写完的 lastReqId 被后一个盖掉 → 误报结果未明
  seed();
  S.orders = [{ _id: 'o2c', code: 'SJTH-202609-050', mode: 'out', voided: false, date: '2026-09-22', party: '客户甲公司',
    truck: '晋B12345、晋B67890', exported: true, wenxiBills: [], warehouseBills: [],
    items: [{ spec: 'Φ16×9000', weight: 20, pieces: 10, truck: '晋B12345' }, { spec: 'Φ16×9000', weight: 20, pieces: 10, truck: '晋B67890' }] }];
  const KA = RID('58-a'), KB = RID('58-b');
  const run = (who, ev) => { as(who); return api.main(ev); };
  const [ra, rb] = await Promise.all([
    run('o-w', { action: 'uploadWenxiBill', id: 'o2c', truck: '晋B12345', bill: ['bA-bill'], stamp: ['bA-st'], head: ['bA-h'], tail: ['bA-t'], pieces: [{ spec: 'Φ16×9000', pieces: 10 }], reqId: KA }),
    run('o-w2', { action: 'uploadWenxiBill', id: 'o2c', truck: '晋B67890', bill: ['bB-bill'], stamp: ['bB-st'], head: ['bB-h'], tail: ['bB-t'], pieces: [{ spec: 'Φ16×9000', pieces: 10 }], reqId: KB })]);
  const o2 = S.orders[0];
  ok(ra.ok && rb.ok && has(o2, KA) && has(o2, KB) && rec(KA).done === true && rec(KB).done === true, '★ 58-4 两个请求并发写同一张出库单：两个都回成功、都落完成点，单上两个完成标记都在（' + [ra, rb].map(x => x.ok ? 'ok' : (x.unknown ? '结果未明' : x.msg)).join(' / ') + '）');
  seed(); S.plans = [PLAN2('P4')];
  as('o-boss'); await api.main({ action: 'reviewPlan', id: 'P4', planId: 'P4', pass: true });
  const O4 = S.orders.find(o => o.planId === 'P4' && o.mode === 'out');

  console.log('\n③ reqTrail / doneReqs 不下发');
  const outsAll = [await run('o-keeper', { action: 'qOrderDoc', id: O4._id }), await run('o-boss', { action: 'qPlanDoc', id: 'P4' }), await run('o-keeper', { action: 'qOrders' })];
  ok(outsAll.every(x => x.ok !== false) && !outsAll.some(x => /reqTrail|doneReqs/.test(JSON.stringify(x.data || {}))), '★ 58-6 详情、列表都不带 reqTrail、doneReqs');

  // 2026-09-25 审核 5bd 58b / 5bf 58c
  console.log('\n④ 58b 批量改：带本次编号的张数要 ≥ 批量命中数；58c 出错不露内部信息');
  const seedUsr = () => { seed(); S.users.push(U('old', 'sales', { name: '王二', status: 'retired', phone: '13900000071', orgUnit: '公司领导' }), U('new', 'sales', { name: '王二', status: 'pending', phone: '13900000071', orgUnit: '公司领导' }));
    S.orders = ['O1', 'O2', 'O3'].map(id => ({ _id: id, code: 'SJTH-' + id, mode: 'out', date: '2026-09-20', voided: false, salesOpenid: 'o-old', items: [], logs: [] })); };
  seedUsr(); S.__trailPartial = { col: 'orders', keep: 1 };
  const KU = RID('58b-bulk');
  as('o-admin'); r = await api.main({ action: 'reviewUser', id: 'u-new', pass: true, reqId: KU });
  S.__trailPartial = null;
  ok(S.orders.every(o => o.salesOpenid === 'o-new') && S.orders.filter(o => (o.reqTrail || []).indexOf(KU) >= 0).length === 1, '（前提）批量迁了 3 张，只有 1 张写上本次编号');
  ok(!r.ok && r.unknown && rec(KU).done !== true, '★ 58b-1 批量改 3 张只盖上 1 张：结果未明（原来「至少一张」就放过）（' + (r.msg || 'ok') + '）');
  ok(r.msg === '还没确认是否提交上' && !/SJTH|O1|O2|O3|\[F11\]|r[0-9a-f]{32}/.test(JSON.stringify(r)), '★ 58c-④ 结果未明的回话只一句「还没确认是否提交上」，不带内部单 id、编号（' + JSON.stringify(r).slice(0, 120) + '）');
  seedUsr();
  const KU2 = RID('58b-bulk-ok');
  as('o-admin'); r = await api.main({ action: 'reviewUser', id: 'u-new', pass: true, reqId: KU2 });
  ok(r.ok && rec(KU2).done === true && S.orders.every(o => has(o, KU2)), '58b-2 护栏：3 张都盖上 → 办成、3 张都有完成标记');

  console.log('\n⑤ 58c 缺编号闸在权限闸之前；旧前端开关开着回「请更新」；两处出口不下发编号字段');
  seed(); S.users.push(U('g', 'guest', { company: '山西测试甲钢铁有限公司', companyKey: '山西测试甲钢铁有限公司', companyRole: 'owner' }));
  S.customer_stock_jobs = [{ _id: 'CSB', code: 'KC-B', direction: 'out', status: 'keeper_export', customerOpenid: 'o-other', companyKey: '别家公司', company: '别家公司', rows: [], logs: [] }];
  as('o-g'); const n1 = await api.main({ action: 'cancelCustStock', id: 'nope', reason: '撤', reqId: undefined });
  as('o-g'); const n2 = await api.main({ action: 'cancelCustStock', id: 'CSB', reason: '撤', reqId: undefined });
  ok(!n1.ok && n1.msg === n2.msg && n1.msg === '这次提交缺编号，请重新提交', '★ 58c-① 裸发：不存在的单和别家的单回同一句（缺编号闸在权限闸之前，试不出单号在不在）（' + n1.msg + ' / ' + n2.msg + '）');
  S.switches = [{ _id: 'newGate', open: true }];
  as('o-g'); const n3 = await api.main({ action: 'cancelCustStock', id: 'CSB', reason: '撤', _fv: undefined });
  S.switches = [{ _id: 'newGate', open: false }];
  as('o-g'); const n4 = await api.main({ action: 'cancelCustStock', id: 'CSB', reason: '撤', _fv: undefined });
  // 2026-09-27 审核 5ev 第 82 条②：cancelCustStock 线上旧版没有入口（规格-82 表二），进 OLD_NO_ENTRY——开关关着旧前端也回「请更新」，不再往下办
  ok(n3.msg === '请更新小程序后再试' && n4.msg === '请更新小程序后再试', '★ 58c-③ / 82 新门槛开关开着、旧前端调钱库存类动作：回「请更新小程序后再试」；线上旧版没入口的开关关着也回「请更新」（' + n3.msg + ' / ' + n4.msg + '）');
  seed(); Object.assign(S.users.find(u => u._openid === 'o-boss'), { reqId: 'rA', lastReqId: 'rB', doneReqId: 'rC', reqTrail: ['rD'], doneReqs: ['rE'] });
  S.prices = [{ _id: 'PR', date: '2026-09-24', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }], reqId: 'rA', lastReqId: 'rB', reqTrail: ['rD'], doneReqs: ['rE'] }];
  const ex = [];
  for (const act of ['me', 'qPrices', 'qBoot']) { as('o-boss'); ex.push(await api.main({ action: act })); }
  ok(ex.every(x => x.ok !== false) && !ex.some(x => /"(reqId|lastReqId|doneReqId|reqTrail|doneReqs)"/.test(JSON.stringify(x.data || {}))), '★ 58c-② me / qPrices / qBoot 不带 reqId、lastReqId、doneReqId、reqTrail、doneReqs');

  // 2026-09-25 审核 5bl 58d（更正 58c ③）：现场事实类旧前端照旧放行；审批类旧前端仍回「请更新」
  console.log('\n⑥ 58d 现场事实类旧前端照旧放行');
  seed(); S.switches = [{ _id: 'newGate', open: true }];
  S.orders = [{ _id: 'o2c', code: 'SJTH-202609-051', mode: 'out', voided: false, date: '2026-09-22', party: '客户甲公司', truck: '晋B12345', exported: true, wenxiBills: [], warehouseBills: [],
    items: [{ spec: 'Φ16×9000', weight: 20, pieces: 10, truck: '晋B12345' }] }];
  const f1 = await run('o-w', { action: 'uploadWenxiBill', id: 'o2c', truck: '晋B12345', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: 'Φ16×9000', pieces: 10 }], _fv: undefined });
  ok(f1.ok && (S.orders[0].wenxiBills || []).length > 0, '★ 58d-1 开关开着、旧版闻喜库上传：照常办成（现场事实，事后只能记）（' + (f1.msg || 'ok') + '）');
  seed(); S.switches = [{ _id: 'newGate', open: true }]; S.plans = [PLAN2('P9')];
  as('o-boss'); const f2 = await api.main({ action: 'reviewPlan', id: 'P9', planId: 'P9', pass: true, _fv: undefined });
  ok(!f2.ok && f2.msg === '请更新小程序后再试' && S.plans[0].status === 'pending', '★ 58d-2 开关开着、旧前端审批：仍回「请更新小程序后再试」、库不动（' + f2.msg + '）');
  const SRC = require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  const FACT = ((/\nconst REQ_FACT = \[([^\]]*)\]/.exec(SRC) || [])[1] || '').match(/'(\w+)'/g).map(x => x.slice(1, -1));
  // 2026-09-25 审核 5bo 58e ③：REQ_FACT 正好等于审核定的名单，不能多也不能少（pauseOnSite 拿掉、noteCustMismatch 加入）
  // 2026-09-26 审核 5du ⑥ / 5dw 第 78 条：addOrder 移出（旧前端入库改为只收凭证留待核），名单剩七个
  const WANT = ['uploadWenxiBill', 'uploadWarehouseBill', 'keeperConfirmBill', 'confirmCustStock', 'reportDiff', 'verifyOrder', 'noteCustMismatch'];
  ok(FACT.slice().sort().join() === WANT.slice().sort().join(), '★ 58d-3 / 58e-③ / 78 现场事实豁免表正好是审核定的七个（' + FACT.join('、') + '）');

  console.log('\n⑦ 58e 旧前端：核实到货、补写说明、入库登记放行；出库 / 直发登记仍回「请更新」；单不存在同「无权限或不存在」');
  const UP = '请更新小程序后再试';
  seed(); S.switches = [{ _id: 'newGate', open: true }]; global.__photo = 'cloud://verify/in1.jpg';
  S.orders.push({ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-24', voided: false, items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 10, pieces: 5 }], totalWeight: 10, logs: [] });
  const v1 = await run('o-keeper', { action: 'verifyOrder', id: 'in1', photo: 'cloud://verify/in1.jpg', _fv: undefined });
  ok(v1.msg !== UP && v1.ok, '★ 58e-1 开关开着、旧前端核实到货：放行办成（' + (v1.msg || 'ok') + '）');
  S.customer_stock_jobs = [{ _id: 'cm1', code: 'KC-CM', direction: 'out', status: 'completed', ledgered: true, mismatch: true, mismatchText: 'Φ16×9000 申请 9 件 → 现场 7 件', customerOpenid: 'o-g', companyKey: 'A', company: 'A', rows: [], logs: [] }];
  const v2 = await run('o-keeper', { action: 'noteCustMismatch', id: 'cm1', note: '客户少装 2 件，已电话确认', _fv: undefined });
  ok(v2.msg !== UP && v2.ok, '★ 58e-2 开关开着、旧前端补写说明（不动数不动账）：放行办成（' + (v2.msg || 'ok') + '）');
  const v3 = await run('o-keeper', { action: 'addOrder', _fv: undefined, order: { mode: 'in', date: '2026-09-24', party: '建龙', truck: '晋A00001', items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 10, pieces: 5 }] } });
  const n0 = S.orders.length;
  const v4 = await run('o-sA', { action: 'addOrder', _fv: undefined, order: { mode: 'direct', date: '2026-09-24', party: '客户甲', items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 12, pieces: 6, salePrice: 3000 }] } });
  const v5 = await run('o-sA', { action: 'addOrder', _fv: undefined, order: { mode: 'out', date: '2026-09-24', party: '客户甲', truck: '晋A00002', items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 12, pieces: 6, salePrice: 3000 }] } });
  ok(v3.msg !== UP && v4.msg === UP && v5.msg === UP && S.orders.length === n0, '★ 58e-⑤ 旧前端入库登记放行；直发、出库登记仍回「请更新」、不建单（' + [v3.msg || 'ok', v4.msg, v5.msg].join(' / ') + '）');
  S.switches = [];
  const e1 = await run('o-w', { action: 'uploadWenxiBill', id: 'nope-order', truck: '晋B1', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [] });
  const e2 = await run('o-keeper', { action: 'uploadWarehouseBill', id: 'nope-order', files: ['cloud://x/a.jpg'], billNo: 'SJTH-NOPE', shipDate: '2026-09-24', truck: '晋B1', rows: [{ spec: 'Φ16×9000', weight: 10, pieces: 5 }] });
  ok(!e1.ok && !e2.ok && e1.msg === '无权限或不存在' && e2.msg === '无权限或不存在' && !/document|exist/i.test(JSON.stringify([e1, e2])), '★ 58e-⑥ 闻喜库上传、库房出库单上传给不存在的单号：同「无权限或不存在」，不回数据库原话（' + e1.msg + ' / ' + e2.msg + '）');

  // 2026-09-25 审核 5br 58f
  console.log('\n⑧ 58f 状态历史不带编号；不存在的单在权限闸回同一句；动作内的意外带编号时回结果未明');
  seed(); S.plans = [PLAN2('P8')];
  const K8 = RID('58f-hist');
  as('o-boss'); await api.main({ action: 'reviewPlan', id: 'P8', planId: 'P8', pass: true, reqId: K8 });
  const outs8 = [await run('o-sA', { action: 'myPlans' }), await run('o-keeper', { action: 'qOrders' }), await run('o-keeper', { action: 'qStock' }), await run('o-keeper', { action: 'qBoot' })];
  ok(S.plans[0].stHist.some(h => h.reqId === K8) && outs8.every(x => x.ok !== false) && !outs8.some(x => JSON.stringify(x.data || {}).indexOf(K8) >= 0 || /"nextRole"/.test(JSON.stringify((x.data || {}).stHist || ''))), '★ 58f-① 库里状态历史记着编号（找当时状态用），myPlans / qOrders / qStock / qBoot 下发都不带');
  seed(); S.users.push(U('g', 'guest', { company: '山西测试甲钢铁有限公司', companyKey: '山西测试甲钢铁有限公司', companyRole: 'owner' }));
  S.customer_stock_jobs = [{ _id: 'CSB', code: 'KC-B', direction: 'out', status: 'keeper_export', customerOpenid: 'o-other', companyKey: '别家公司', company: '别家公司', rows: [], logs: [] }];
  const g1 = await run('o-g', { action: 'cancelCustStock', id: 'nope', reason: '撤', reqId: 'bad' });
  const g2 = await run('o-g', { action: 'cancelCustStock', id: 'CSB', reason: '撤', reqId: 'bad' });
  ok(g1.msg === g2.msg && g1.msg === '无权限或不存在', '★ 58f-② 客户带坏编号碰不存在的单、别家的单：同一句（' + g1.msg + ' / ' + g2.msg + '）');
  // 2026-09-26 审核 5ce / 5cn 58h：业务经理补断言；库管、物采、公司领导碰不存在的单也在权限闸回同一句（原来交给动作，「提交编号不对」能分出单号在不在）
  seed(); S.users.push(U('p', 'purchase'));
  S.plans = [Object.assign(PLAN2('PX'), { _openid: 'o-other', salesOpenid: 'o-other', salesManager: '别人' })];
  const s1 = await run('o-sA', { action: 'cancelMyPlan', id: 'nope', reqId: 'bad', _fv: 2 });
  const s2 = await run('o-sA', { action: 'cancelMyPlan', id: 'PX', reqId: 'bad', _fv: 2 });
  ok(s1.msg === s2.msg && s1.msg === '无权限或不存在', '★ 58h-① 业务经理带坏编号碰不存在的计划、别人的计划：同一句（' + s1.msg + ' / ' + s2.msg + '）');
  const miss = [];
  for (const who of ['o-keeper', 'o-p', 'o-boss']) {
    for (const a of ['cancelMyPlan', 'resubmitPlan', 'issuePickup', 'cancelRequest']) {
      const x = await run(who, { action: a, id: 'zzzznone0001', reqId: 'bad', _fv: 2 });
      if (x.msg !== '无权限或不存在') miss.push(who + ' ' + a + '：' + x.msg);
    }
  }
  ok(!miss.length, '★ 58h-② 库管、物采、公司领导带坏编号碰不存在的单：一律「无权限或不存在」' + (miss.length ? '｜' + miss.join('｜') : ''));
  seed(); S.plans = [PLAN2('PT')];
  S.__throwOn = { plans: 'database request timeout' };
  const tg = await run('o-sA', { action: 'cancelMyPlan', id: 'PT', reqId: RID('58h-tg') });
  S.__throwOn = null;
  ok(!tg.ok && tg.unknown && tg.msg !== '无权限或不存在' && S.plans[0].status === 'pending', '★ 58h-③ 权限闸读单超时：不说成「无权限或不存在」，带编号回结果未明（' + tg.msg + '）');
  S.__throwOn = { plans: 'database request timeout' };
  const tg2 = await run('o-sA', { action: 'cancelMyPlan', id: 'PT' });
  S.__throwOn = null;
  ok(!tg2.ok && !tg2.unknown && tg2.msg !== '无权限或不存在' && /超时/.test(tg2.msg), '58h-③b 不带编号：照实报超时（' + tg2.msg + '）');
  seed(); S.plans = [PLAN2('P9')];
  as('o-boss'); await api.main({ action: 'reviewPlan', id: 'P9', planId: 'P9', pass: true });
  const O9 = S.orders.find(o => o.planId === 'P9' && o.mode === 'out');
  const K9 = RID('58f-timeout');
  S.__throwOn = { orders: 'database request timeout' };
  const t1 = await run('o-sA', { action: 'settleSale', id: O9._id, price: 3600, reqId: K9 });
  S.__throwOn = null;
  const t2 = await run('o-sA', { action: 'settleSale', id: O9._id, price: 3600, reqId: K9 });
  ok(!t1.ok && t1.unknown && rec(K9).code === 'error' && t1.msg === '还没确认是否提交上', '★ 58f-③ 带编号的销售结算读超时：结果未明、reqResults 记 error（原来记 rejected，换号重交可能重复记账）（' + t1.msg + ' / ' + rec(K9).code + '）');
  ok(!t2.ok && t2.unknown, '58f-③b 同编号再来：仍结果未明（不回放一个「明确拒绝」）');
  // 2026-09-26 审核 5ce 58h：申请单在事务开始前才消失——前面几道读都看得到它，只有事务里那一读接住不存在，反证才有效
  seed(); S.orders.push({ _id: 'O4', code: 'SJTH-4', mode: 'out', date: '2026-09-20', voided: false, sealed: true, orgUnit: '公司领导', items: ROWS, logs: [] });
  S.requests = [{ _id: 'RQ4', type: 'unseal', orderId: 'O4', status: 'pending', orgUnit: '公司领导', _openid: 'o-keeper', byName: 'keeper', signers: [], signed: [], reason: '改', createTime: new Date() }];
  const sdb = require('wx-server-sdk').database(), ortx = sdb.runTransaction;
  let vanished = false;
  sdb.runTransaction = function (fn) { if (!vanished) { vanished = true; S.requests = S.requests.filter(x => x._id !== 'RQ4'); } return ortx.call(this, fn); };
  const n9 = await run('o-admin', { action: 'reviewRequest', id: 'RQ4', pass: true });
  sdb.runTransaction = ortx;
  ok(vanished && !n9.ok && n9.msg === '无权限或不存在' && !/document|exist/i.test(n9.msg), '58f-④ 申请单在事务开始前消失：「无权限或不存在」，不回数据库原话（' + n9.msg + '）');

  // 2026-09-26 审核 5ce / 5cn 58h：多车建单、取号的 catch 走 innerFail
  console.log('\n⑨ 58h 多车建单 / 取号超时 → 结果未明、记 error；客户出提货单超时 → 结果未明、计划仍 locked');
  for (const k of [0, 1]) {
    seed(); S.plans = [PLAN2('PM')];
    as('o-boss'); await api.main({ action: 'reviewPlan', id: 'PM', pass: true, reqId: RID('dry' + k) });
    const code = S.orders.filter(o => o.planId === 'PM')[k].code;
    seed(); S.plans = [PLAN2('PM')]; S.__failAdd = { orders: code };
    const KM = RID('58h-multi' + k);
    const m1 = await run('o-boss', { action: 'reviewPlan', id: 'PM', pass: true, reqId: KM });
    S.__failAdd = null;
    ok(!m1.ok && m1.unknown && rec(KM).code === 'error' && S.plans[0].status === 'pending' && !S.orders.some(o => o.planId === 'PM' && !o.voided), '★ 58h-④ 多车第 ' + (k + 1) + ' 车建单超时：结果未明、记 error、整批回滚（' + m1.msg + ' / ' + rec(KM).code + '）');
  }
  seed(); S.plans = [PLAN2('PC')]; S.plans[0].truckNo = '晋A12345'; delete S.plans[0].trucks;   // 单车：走单车那处取号 catch（多车取号在逐车循环里，归上面那处）
  S.__throwOn = { counters: 'database request timeout' };
  const KC = RID('58h-code');
  const c1 = await run('o-boss', { action: 'reviewPlan', id: 'PC', pass: true, reqId: KC });
  S.__throwOn = null;
  ok(!c1.ok && c1.unknown && rec(KC).code === 'error' && S.plans[0].status === 'pending', '★ 58h-⑤ 单车取号读超时：结果未明、记 error、计划放回待审批（' + c1.msg + ' / ' + rec(KC).code + '）');
  seed(); S.users.push(U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }));
  S.plans = [Object.assign(PLAN2('LP'), { _openid: 'o-g', byRole: 'guest', company: A, companyKey: A, status: 'locked', lockMode: true, planDate: '2026-09-20', reviewBy: 'boss',
    trucks: [Object.assign(T('晋A33333', '老张'), { driverIdNo: '000000000000000000' })] })];
  as('o-g'); await api.main({ action: 'issuePickup', id: 'LP', reqId: RID('lp-dry') });
  const lpCode = (S.orders.find(o => o.planId === 'LP') || {}).code;
  seed(); S.users.push(U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }));
  S.plans = [Object.assign(PLAN2('LP'), { _openid: 'o-g', byRole: 'guest', company: A, companyKey: A, status: 'locked', lockMode: true, planDate: '2026-09-20', reviewBy: 'boss',
    trucks: [Object.assign(T('晋A33333', '老张'), { driverIdNo: '000000000000000000' })] })];
  S.__failAdd = { orders: lpCode };
  const KL = RID('58h-lp');
  const l1 = await run('o-g', { action: 'issuePickup', id: 'LP', reqId: KL });
  S.__failAdd = null;
  const lp = S.plans[0];
  ok(!!lpCode && !l1.ok && l1.unknown && lp.status === 'locked' && lp.lockMode === true && lp.issuing !== true && lp.reviewBy === 'boss' && !S.orders.some(o => o.planId === 'LP' && !o.voided), '★ 58h-⑥ 客户出提货单建单超时：结果未明，计划仍 locked、批准人留痕在（' + l1.msg + ' / ' + lp.status + '）');
  const l2 = await run('o-g', { action: 'issuePickup', id: 'LP', reqId: RID('58h-lp2') });
  ok(l2.ok && S.orders.filter(o => o.planId === 'LP' && !o.voided).length === 1, '58h-⑥b 恢复后换号再出：成功，只出一张');

  console.log(bad ? '\n❌ d305 有 ' + bad + ' 处不对' : '\n✅ d305 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
