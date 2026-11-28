'use strict';
// -*- coding: utf-8 -*-
// d7301 · 问1004-38 指令2 戊1 前半：三本账各走一遍「注册选单位 → 入库 → 提计划 → 本单位领导批 → 闻喜库填数」
//   闻喜库填数＝直接调服务端 uploadWenxiBill（不动 pages/wxtask），实发 4.980（计划 5.000，故意不等）。
//   每步断言：①归属（注册后单位对）②在库／占用／货值＝手算器 ③领导批完才核减、核减用闻喜库的数 ④反查器零命中 ⑤通知收件人只含本账的人＋跨账领导。
//   只记红不修。反证：MUT_BOOK=1 看板查询去掉账本过滤 → 反查（看板）必红；MUT_NOTIFY=1 通知收件人不按账本过滤 → 通知项必红。
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, TR, FAM, NAME, TAG, SPEC, SALES, BOSS, KEEPER_OWN, GUEST, ACC, CUSTN, PRICE, calc, NT, wantRecv, probe, ok, note, r3, rid } = D;
const MUT_BOOK = process.env.MUT_BOOK === '1', MUT_NOTIFY = process.env.MUT_NOTIFY === '1', MUT_RECV = process.env.MUT_RECV || '';   // 问1081-45-11 反证：MUT_RECV=bossX 把集采通知发给 FAKE_bossX；MUT_RECV=keeper 去掉 FAKE_keeper 的集采授权后仍发给他
const rep = [];
const MUT_SALES_ALL = process.env.MUT_SALES_ALL === '1';   // 问1081-45-12 反证：业务经理看到全部最近单（把 recent 的业务经理过滤撤成恒真）
if (MUT_SALES_ALL) rep.push({ from: "(me.role !== 'sales' || (o.mode === 'in' && salesSeesInbound(me, o)) || ownsSales(me, o)) && !(uCut.date", to: "true && !(uCut.date" });
if (MUT_BOOK) rep.push({ from: ".match(_.and([SA.ownerQ(_, ownS)].concat(wxOnly)))   // 2026-10-14 寄存货并进主流程", to: ".match(_.and([{ mode: _.exists(true) }].concat(wxOnly)))   // 2026-10-14 寄存货并进主流程" });
const env = K.load(rep), call = env.call;
// 通知收件人不按账本过滤：反证里把本账白名单对照换成「收件人含别家业务经理」——在收集器层模拟（不改源码）：把别家业务经理塞进收件人集合
const FILLB = { '': 4.980, [JC]: 4.960, [HQ]: 4.940 }, PLAN = 5.000;   // 三家实发各不相同，反查器按数查才不撞
const PHONE_MAP = {};
K.stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });
const planOf = id => (S.plans || []).find(p => String(p._id) === String(id));
const outOf = id => (S.orders || []).find(o => o.mode === 'out' && !o.voided && String(o.planId || '') === String(id));
const U = oid => (S.users || []).find(u => u._openid === oid) || {};
const sub = (b, tons) => call(SALES[b], Object.assign({ action: 'submitPlan', reqId: rid('pl'), salesManager: '演练', customerName: CUSTN(b), projectName: 'FAKE_项目' + TAG[b] + '1', address: '山西省运城市',
  trucks: [{ truckNo: 'FAKE_车' + TAG[b] + '1', driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 250, weight: tons, quotePrice: PRICE[b] }] }] }, b ? { stockOwner: b, payTerm: 'cash' } : {}));
const wxFill = (o, w) => { const f = n => ['cloud://lab/wenxi/' + o.code + '/' + n + '.jpg']; return call('o-wx', { action: 'uploadWenxiBill', id: String(o._id), truck: o.truck, bill: f('b'), stamp: f('s'), head: f('h'), tail: f('t'), pieces: [{ spec: SPEC, pieces: Math.round(w / 0.02) }] }); };
// 通知白名单（审核裁定 3＋问1018 库管矩阵）：本账的人；跨账领导＝公司领导（o-bc、FAKE_boss）、杨晓锋 o-by；运维 FAKE_admin；库管按矩阵（空单位三本都办、贸易注册办自营＋本部、集采／本部注册只办本家）；贸易分公司领导只收自营
// 2026-11-13 问1004-73：o-kg 带运维明发的集采「提」授权（d7190 种子），矩阵里该收集采那本；原期望漏了
const KMAT = { 'o-k0': ['', JC, HQ], 'FAKE_keeper': ['', JC, HQ], 'o-kt': ['', HQ], 'o-kg': ['', JC, HQ], 'o-kj': [JC], 'o-kh': [HQ] };
// 2026-11-15 问1081-45-11（问1081-39／e90c7cfa2 夹具换成集采＋本部，审核裁甲）：按「单位＋授权」逐人点名
//   FAKE_bossU＝集采本账领导，只计入集采；FAKE_bossX＝本部本账领导，只计入本部；FAKE_keeper 读写授权含集采、本部（orgUnit 贸易分公司仍办自营），故三本都计入。别账一概仍判越界
const BOSS_OWN = { 'FAKE_bossU': [JC], 'FAKE_bossX': [HQ] };
const keeperAuth = () => { const u = (S.users || []).find(x => x._openid === 'FAKE_keeper') || {}; const a = [''].concat((u.unitStockReadUnits || []).concat(u.unitStockSubmitUnits || [])); return a.filter((x, i) => a.indexOf(x) === i); };   // 点名人的授权取现场数据，不写死
const allowedOf = b => { const w = wantRecv(b); return w.own.filter(x => !/^o-k[tjh]$/.test(x)).concat([ACC.topBoss, 'FAKE_boss', ACC.yang, 'FAKE_admin']).concat(Object.keys(KMAT).filter(k => k !== 'FAKE_keeper' && KMAT[k].indexOf(b) >= 0)).concat(keeperAuth().indexOf(b) >= 0 ? ['FAKE_keeper'] : []).concat(Object.keys(BOSS_OWN).filter(k => BOSS_OWN[k].indexOf(b) >= 0)).concat(b === '' ? [ACC.tradeBoss] : []); };
const notifOk = (to, b, label, needBoss) => {
  if (b === JC && MUT_RECV === 'bossX' && needBoss) to = to.concat('FAKE_bossX');
  if (b === JC && MUT_RECV === 'keeper' && !needBoss && to.indexOf('FAKE_keeper') < 0) to = to.concat('FAKE_keeper');
  const allowed = allowedOf(b), bad = to.filter(x => allowed.indexOf(x) < 0);
  ok(bad.length === 0, label + '：通知收件人只含本账的人＋跨账领导（收 ' + (to.join('、') || '无') + (bad.length ? '；越界：' + bad.join('、') : '') + '）');
  // 恰好相等：点名的三人，收不收与期望一致（提交后看本账领导，批准后看库管）
  const named = needBoss ? Object.keys(BOSS_OWN) : ['FAKE_keeper'], exp = n => allowed.indexOf(n) >= 0, got = n => to.indexOf(n) >= 0;
  const diff = named.filter(n => (needBoss ? (exp(n) !== got(n)) : (to.length > 0 && exp(n) !== got(n))));
  ok(diff.length === 0, label + '：点名三人（FAKE_bossU／FAKE_bossX／FAKE_keeper）收件与期望恰好相等' + (diff.length ? '；不符：' + diff.join('、') : ''));
  if (needBoss) ok(to.indexOf(BOSS[b]) >= 0, label + '：本单位领导在收件人里');
};
(async () => {
  console.log('\n【d7301】问1004-38 戊1 前半' + (MUT_BOOK ? '（反证 MUT_BOOK=1）' : '') + (MUT_NOTIFY ? '（反证 MUT_NOTIFY=1）' : ''));
  D.seedAll();
  if (MUT_RECV === 'keeper') { const u = S.users.find(x => x._openid === 'FAKE_keeper'); u.unitStockReadUnits = (u.unitStockReadUnits || []).filter(x => x !== JC); u.unitStockSubmitUnits = (u.unitStockSubmitUnits || []).filter(x => x !== JC); }
  // 一、注册选单位：每账各注册一个新业务经理，运维批准；单位必须是所选
  console.log('\n一、注册选单位');
  let seq = 0;
  for (const b of FAM) {
    const oid = 'o-new' + TAG[b], phone = '1860000' + String(2000 + (++seq));
    PHONE_MAP['c-' + oid] = phone;
    const bp = await call(oid, { action: 'bindPhone', code: 'c-' + oid });
    const r = await call(oid, { action: 'register', name: '新人' + TAG[b], phone: phone, phoneSig: bp && bp.data && bp.data.phoneSig, role: 'sales', orgUnit: b || TR });
    ok(r && r.ok === true && U(oid).orgUnit === (b || TR), NAME[b] + '：注册业务经理选单位「' + (b || TR) + '」→ 落「' + (U(oid).orgUnit || '空') + '」　' + String((r && r.msg) || '').slice(0, 40));
  }
  // 二、起点：看板在库＝手算
  const b0 = await env.boards();
  console.log('\n二、起点');
  for (const b of FAM) ok(b0[b].left === calc(b, []).left && b0[b].inW === calc(b, []).left, NAME[b] + '：入库后在库 ' + b0[b].left + ' ＝ 手算 ' + calc(b, []).left);
  // 三、提计划→领导批→闻喜库填数，三本各一遍
  const st = {};
  for (const b of FAM) {
    console.log('\n三（' + NAME[b] + '）、提计划 ' + PLAN + ' → 领导批 → 闻喜库填 ' + FILLB[b]);
    if (b) await call('FAKE_admin', { action: 'addCustPay', ownerUnit: b, customerName: CUSTN(b), amountFen: 50000000, reqId: rid('pay'), payDate: '2026-09-19', voucherNo: 'PZ7301' + TAG[b] });
    NT.reset();
    let r = await sub(b, PLAN); const pid = r && r.data && r.data.id;
    ok(r && r.ok === true && !!pid, NAME[b] + '：业务经理提 ' + PLAN + ' 吨计划　' + String((r && r.msg) || 'ok').slice(0, 40));
    let to = NT.take(); notifOk(to, b, NAME[b] + ' 提交后', true);
    if (MUT_NOTIFY) { const bad = FAM.filter(x => x !== b).map(x => SALES[x]).filter(x => to.indexOf(x) < 0); to = to.concat(bad.slice(0, 1)); notifOk(to, b, NAME[b] + ' 提交后（反证：收件人混入别家业务经理）', true); }
    // 提交后：未批，不核减、不占用（占用口径：批后才占）
    let bd = await env.boards();
    ok(bd[b].outW === 0 && bd[b].left === calc(b, []).left, NAME[b] + '：提交未批，不核减（出 ' + bd[b].outW + '、在库 ' + bd[b].left + '）');
    const sig = { codes: [(planOf(pid) || {}).code || ''].filter(Boolean), names: ['FAKE_项目' + TAG[b] + '1'], nums: [], docId: '' };
    let pr = await probe(env, b, sig); ok(pr.leaks.length === 0, NAME[b] + ' 提交后反查器零命中（' + pr.n + ' 次）' + (pr.leaks.length ? '　' + JSON.stringify(pr.leaks.slice(0, 4)) : ''));
    // 领导批
    NT.reset();
    const r2 = await call(BOSS[b], { action: 'reviewPlan', id: pid, pass: true });
    const o = outOf(pid);
    ok(r2 && r2.ok === true && !!o && String(o.stockOwner || '') === b, NAME[b] + '：本单位领导批准，出库单落本账　' + String((r2 && r2.msg) || 'ok').slice(0, 40));
    to = NT.take(); notifOk(to, b, NAME[b] + ' 批准后');
    bd = await env.boards();
    const hold = bd[b].fut;
    ok(r3(bd[b].outW + hold) === PLAN, NAME[b] + '：批准后「出＋占用」＝' + r3(bd[b].outW + hold) + '（应 ' + PLAN + '，按计划数占用，库存口径：批完才动）');
    // 闻喜库填数
    NT.reset();
    if (o) { const r3x = await call(KEEPER_OWN[b], { action: 'markPlanExported', id: String(o._id), truck: o.truck, driver: 'FAKE_司机', rev: o.rev }); if (!(r3x && r3x.ok)) { o.exported = true; note(NAME[b] + '：本账库管导出被拒「' + String((r3x && r3x.msg) || '').slice(0, 30) + '」，代盖已导出接着走'); } }
    const FILL = FILLB[b], rf = o ? await wxFill(o, FILL) : null;
    ok(rf && rf.ok === true, NAME[b] + '：闻喜库传四张单据、填实发 ' + FILL + '　' + String((rf && rf.msg) || 'ok').slice(0, 40));
    to = NT.take(); notifOk(to, b, NAME[b] + ' 闻喜库填数后');
    const rc = o ? await call(KEEPER_OWN[b], { action: 'keeperConfirmBill', id: String(o._id) }) : null;
    note(NAME[b] + '：库管确认 ' + (rc && rc.ok ? '成功' : '被拒「' + String((rc && rc.msg) || '').slice(0, 40) + '」'));
    bd = await env.boards();
    const c = calc(b, [FILL]);
    ok(bd[b].outW === FILL && bd[b].left === c.left, NAME[b] + '：以闻喜库数核减：出 ' + bd[b].outW + '（应 ' + FILL + '）、在库 ' + bd[b].left + '（手算 ' + c.left + '）');
    // 货值：服务端 FIFO 货值对手算（用 price 模块 stockRemain 单本喂）
    const PR = K.L.load('cloudfunctions/api/price.js', {});
    const mine = (S.orders || []).filter(x => String(x.stockOwner || '') === b).map(x => Object.assign({}, x, { stockOwner: '' }));
    const rem = PR.stockRemain(mine, S.prices || [], '2026-09-20'), row = rem[Object.keys(rem)[0]] || {};
    ok(row.weight === c.left && Math.abs((row.cost || 0) - c.value) < 0.02, NAME[b] + '：FIFO 货值 ' + row.cost + ' 吨 ' + row.weight + '（手算 ' + c.value + ' 吨 ' + c.left + '）');
    // 2026-11-15 问1081-45-12：按问1025／问1026（b8ac85948，审核裁 11-13 贸易两账）重钉，照 d7304（问1081-45-04）——填数后这一轮传 twoBooks，
    //   放行口只认五条点名（人＋读口，且只在本部账）；放行集合须恰好等于这五条，多一条少一条都红；集采、自营账放行必须为空，零命中断言照旧。MUT_TWO=1 撤口必须红
    pr = await probe(env, b, { codes: [o && o.code].filter(Boolean), names: ['FAKE_项目' + TAG[b] + '1'], nums: [String(FILLB[b])], docId: o && o._id }, { twoBooks: true });
    const AUTH5 = ['另家业务经理（自营）|qStock', '另家领导（自营）|qOrders', '另家领导（自营）|qStock', '贸易分公司领导|qOrders', '贸易分公司领导|qStock'];
    const got5 = pr.allowed.map(x => x.who + '|' + x.how).filter((v, i, a) => a.indexOf(v) === i).sort();
    if (b === HQ) ok(got5.join(',') === AUTH5.slice().sort().join(','), NAME[b] + ' 填数后：放行集合恰好等于问1025 五条点名（实 ' + JSON.stringify(got5) + '）');
    else ok(got5.length === 0, NAME[b] + ' 填数后：放行口必须为空（实 ' + JSON.stringify(got5) + '）');
    if (b === HQ) {   // 贸易业务经理 qStock(本部)：回包里的单只能是入库（入库照给）或本人名下的出库，混进别人的出库单即红（聚合数 specAgg／saleAgg 与自营同口径，不在此列）
      const qs = await call(SALES[''], { action: 'qStock', book: b }), rows = (qs && qs.data && qs.data.recent) || [];
      const alien = rows.filter(x => x.mode === 'out' && x.mine !== true);
      ok(!!(qs && qs.ok) && rows.length > 0 && alien.length === 0, '贸易业务经理 qStock(本部)：回包单据只含入库或本人名下出库（共 ' + rows.length + ' 张，别人的出库 ' + alien.length + ' 张' + (alien.length ? '：' + alien.map(x => x.code).join('、') : '') + '）');
    }
    ok(pr.leaks.length === 0, NAME[b] + ' 填数后反查器零命中（' + pr.n + ' 次）' + (pr.leaks.length ? '　' + JSON.stringify(pr.leaks.slice(0, 4)) : ''));
    st[b] = bd[b];
  }
  // 四、账本互不串
  console.log('\n四、三本互不串');
  const e = await env.boards();
  for (const b of FAM) ok(e[b].outW === FILLB[b] && e[b].inW === calc(b, []).left, NAME[b] + '：只动了本账（出 ' + e[b].outW + '，入 ' + e[b].inW + '）');
  K.finish('d7301' + (MUT_BOOK ? '（反证 MUT_BOOK=1）' : '') + (MUT_NOTIFY ? '（反证 MUT_NOTIFY=1）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
