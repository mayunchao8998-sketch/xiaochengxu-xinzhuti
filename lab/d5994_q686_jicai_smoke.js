'use strict';
// -*- coding: utf-8 -*-
// d5994 · 问686 集采分公司下周上线冒烟（本地桩，不连云端）：从注册走到出库核减，每一步都有断言
//   ① 集采员工自助注册（业务经理、物采、库管、领导）→ 待审时用不了 → 运维批准 → 单位与岗位落对
//   ② 各岗页签对 ROLE_TABS（只读比对，写死期望，不改 role.js）
//   ③ 期初库存走「导入发货表」（settle.shipImport）入集采寄存库：吨数、幂等、非物采不能导
//   ④ 业务经理提计划：待批不占库存、不核减；领导批准后库存才占用；闻喜库填件数后以闻喜库的数核减（不是计划数）
//   ⑤ 库管确认后额度按实发算；入库价先进先出（FIFO）剩余成本层对
//   ⑥ AI 问「库存多少」答的吨数＝实际结存（领导、业务经理、库管各问一次）
//   反证：把闻喜库填数换回计划数（D5994_MUT=0）、把 FIFO 换成后进先出（=1）、AI 答数不对结存（=2）都必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5994_q686_jicai_smoke.js
const path = require('path'), Module = require('module'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
require('./clock_after_launch');   // 北京 2026-09-20 10:00
const C = require('./v15chain');
const { S, as, stub, seed } = C;
const L = require('./load');
const ROLE = require('../miniprogram/utils/role.js');
const PRICE = require('../cloudfunctions/api/price.js');
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;

const MI = process.env.D5994_MUT === undefined ? -1 : Number(process.env.D5994_MUT);
const MUTS = ['M0 闻喜库填数不算、核减按计划吨', 'M1 先进先出吃错层（两层入库价对调）', 'M2 AI 答数不是实际结存'];
let total = 0, bad = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; return !!c; };
const JC = '集采分公司', SPEC = 'Φ16×12000', CUST = 'FAKE_冒烟客户';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const rep0 = MI === 0 ? [{ from: "const folded = foldActualIntoItems(order, hb);\n      upd.items = folded.items;", to: "const folded = foldActualIntoItems(order, hb);\n      upd.items = order.items;" }] : [];
const api = L.load('cloudfunctions/api/index.js', { replace: rep0 });
const settle = L.load('cloudfunctions/settle/index.js', {});
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2 }, ev)); };
const st = async (who, ev) => { as(who); return settle.main(ev); };
let seq = 0;
const rid = () => 'rq-d5994-smoke-' + String(++seq).padStart(8, '0');
const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });
let pseq = 0;
async function reg(openid, role, name) {
  const phone = '1870009' + String(1000 + (++pseq));
  PHONE_MAP['c-' + openid] = phone;
  const bp = await call(openid, { action: 'bindPhone', code: 'c-' + openid });
  return call(openid, { action: 'register', name: name, phone: phone, phoneSig: bp.data && bp.data.phoneSig, role: role, company: C.IC, orgUnit: JC });
}
const ownerLeft = async (who) => { const r = await call(who || 'o-boss', { action: 'qOwnerStock', owner: JC }); return ((r.data && r.data.specs) || []).find(s => s.spec === SPEC) || {}; };
const srow = (tk, w, d) => ({ ticketNo: tk, date: d, grade: 'HRB400E', spec: SPEC, pieces: Math.round(w / 2), weight: w, truck: 'FAKE_车' + tk, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
const sub = (w, tons, pcs) => ({ action: 'submitPlan', reqId: rid(), salesManager: '冒烟业务', customerName: CUST, projectName: 'FAKE_项目', address: '山西省运城市', stockOwner: JC, payTerm: 'cash',
  trucks: [{ truckNo: 'FAKE_车Z', driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: pcs, weight: tons, quotePrice: 3300 }] }] });

(async () => {
  if (MI < 0) console.log('\n【d5994】问686 集采分公司上线冒烟：注册→批准→页签→期初导入→提计划→批准→闻喜库填数→确认→FIFO→AI');
  seed(function (X) {
    X.orders = [];
    X.users.push({ _id: 'U_wx', _openid: 'o-wx', name: 'FAKE_闻喜', role: 'wenxi', status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: '' });
    C.ROLE_OF['o-wx'] = 'wenxi'; C.NAME_OF['o-wx'] = 'FAKE_闻喜';
    X.plans = [{ _id: 'PH5994', schemeCode: 'JH-H5994', stockOwner: JC, status: 'closed', customerName: CUST, salesOpenid: 'o-hist', _openid: 'o-hist', rows: [], totalWeight: 0, logs: [] }];
    X.cust_books = [{ _id: 'cb5994', ownerUnit: JC, customerKey: CK(CUST), customerName: CUST, limitFen: 0, mgrOpenid: 'o-jsales' }];
    X.cust_pays = [];
    X.switches = [{ _id: 'newGate', open: true }];
  });
  // ① 注册 → 待审用不了 → 运维批准
  const people = [['o-jsales', 'sales', '冒烟业务'], ['o-purch', 'purchase', '冒烟物采'], ['o-keep', 'keeper', '冒烟库管'], ['o-boss', 'boss', '冒烟领导']];
  const U = oid => S.users.find(u => u._openid === oid);
  for (const [oid, role, nm] of people) {
    const r = await reg(oid, role, nm);
    ok(r.ok && U(oid) && U(oid).status === 'pending' && U(oid).role === role && U(oid).orgUnit === JC, '① 集采员工注册 ' + role + '：进待审，单位集采分公司、岗位 ' + role + '　' + msg(r));
  }
  let r = await call('o-jsales', { action: 'qOwnerStock', owner: JC });
  ok(r.ok === false, '① 待审时用不了业务接口（qOwnerStock 被拒）　' + msg(r));
  for (const [oid, role] of people) {
    const rv = await call('FAKE_admin', { action: 'reviewUser', id: U(oid)._id, pass: true });
    ok(rv.ok === true && U(oid).status === 'active' && U(oid).role === role && U(oid).orgUnit === JC, '① 运维批准 ' + role + '：启用，单位和岗位不变　' + msg(rv));
    C.ROLE_OF[oid] = role; C.NAME_OF[oid] = U(oid).name;
  }
  // ② 页签对 ROLE_TABS（写死期望，只读）
  const tabs = role => (ROLE.ROLE_TABS[role] || []).map(t => t.text).join('/');
  ok(tabs('sales') === '看板/计划/流水/我的', '② 业务经理页签：看板/计划/流水/我的（现 ' + tabs('sales') + '）');
  ok(tabs('purchase') === '看板/结算/流水/我的', '② 物采页签：看板/结算/流水/我的（现 ' + tabs('purchase') + '）');
  ok(tabs('keeper') === '看板/出入库/流水/我的', '② 库管页签：看板/出入库/流水/我的（现 ' + tabs('keeper') + '）');
  ok(tabs('boss') === '审批/看板/流水/我的', '② 领导页签：审批/看板/流水/我的（现 ' + tabs('boss') + '）');
  ok(tabs('admin') === '看板/入库/流水/我的', '② 运维页签：看板/入库/流水/我的（现 ' + tabs('admin') + '）');
  ok(tabs('wenxi') === '提货任务', '② 闻喜库只有一页：提货任务（现 ' + tabs('wenxi') + '）');
  // ③ 期初库存走导入发货表
  r = await st('o-jsales', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [srow('FH-S-0', 5, '2026-09-01')], reqId: rid() });
  ok(r.ok === false, '③ 业务经理不能导入发货表（仅限物采）　' + msg(r));
  const r1 = await st('o-purch', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [srow('FH-S-1', 30, '2026-09-05')], reqId: rid() });
  const r2 = await st('o-purch', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [srow('FH-S-2', 60, '2026-09-12')], reqId: rid() });
  ok(r1.ok && r2.ok && r1.weight === 30 && r2.weight === 60, '③ 物采导入两批期初：30 吨（09-05）、60 吨（09-12）　' + msg(r1) + '／' + msg(r2));
  let sk = await ownerLeft();
  ok(sk.inW === 90 && sk.outW === 0 && sk.left === 90, '③ 导入后集采寄存库：入 90、出 0、在库 90（现 ' + sk.inW + '／' + sk.outW + '／' + sk.left + '）');
  const ins = (S.orders || []).filter(o => o.mode === 'in');
  ok(ins.length === 2 && ins.every(o => o.stockOwner === JC), '③ 入库单两张，货主都是集采分公司（现 ' + ins.length + '）');
  // 回填入库价（夹具代替物采回填，回填本身由 d5999 等管；这里只给 FIFO 备成本层）
  for (const o of ins) { const p = o.items[0].weight === 30 ? 3000 : 3100; o.items.forEach(it => { it.settled = true; it.costPrice = p; it.costAmount = Math.round(it.weight * p * 100) / 100; }); }
  // ④ 客户账本：运维记打款、指派业务经理；业务经理提计划
  r = await call('FAKE_admin', { action: 'addCustPay', ownerUnit: JC, customerName: CUST, amountFen: 50000000, reqId: rid(), payDate: '2026-09-19', voucherNo: 'PZ-5994' });
  ok(r.ok === true, '④ 运维记预付打款 500000 元　' + msg(r));
  r = await call('o-jsales', sub('o-jsales', 10, 5));
  ok(r.ok === true, '④ 业务经理提 10 吨计划　' + msg(r));
  const pid = r.data && r.data.id;
  ok(!!pid, '④ 计划编号有值');
  sk = await ownerLeft();
  ok(sk.left === 90 && sk.outW === 0, '④ 计划待批：库存不核减（在库 90、已出 0）（现 ' + sk.left + '／' + sk.outW + '）');
  r = await call('o-jsales', sub('o-jsales', 85, 43));
  ok(r.ok === true, '④ 待批计划不占库存：再提一张 85 吨仍能提交（90 吨在库）　' + msg(r));
  const pid2 = r.data && r.data.id;
  r = await call('o-jsales', { action: 'reviewPlan', id: pid, pass: true });
  ok(r.ok === false, '④ 业务经理不能批计划　' + msg(r));
  r = await call('o-boss', { action: 'reviewPlan', id: pid, pass: true });
  ok(r.ok === true, '④ 领导批准 10 吨计划　' + msg(r));
  sk = await ownerLeft();
  ok(sk.left === 90 && sk.outW === 0, '④ 批准后闻喜库还没填：账上结存暂不动（在库 90、已出 0）（现 ' + sk.left + '／' + sk.outW + '）');
  r = await call('o-boss', { action: 'reviewPlan', id: pid2, pass: true });
  ok(r.ok === false && /库存|不足|不够/.test(msg(r)), '④ 10 吨已批准占库存后，85 吨计划再批被拦（90−10<85）　' + msg(r));
  // ⑤ 闻喜库填件数（计划 5 件 10 吨，实发 4 件 → 8 吨）
  const o = (S.orders || []).find(x => x.mode === 'out');
  o.exported = true;
  const f = n => ['cloud://lab/wenxi/' + o.code + '/' + n + '.jpg'];
  r = await call('o-wx', { action: 'uploadWenxiBill', id: String(o._id), truck: o.truck, bill: f('b'), stamp: f('s'), head: f('h'), tail: f('t'), pieces: [{ spec: SPEC, pieces: 4 }] });
  ok(r.ok === true, '⑤ 闻喜库按车传四张单据、填实发 4 件　' + msg(r));
  sk = await ownerLeft();
  ok(sk.outW === 8 && sk.left === 82, '⑤ 出库以闻喜库填的数为准：核减 8 吨不是计划 10 吨（已出 8、在库 82）（现 ' + sk.outW + '／' + sk.left + '）');
  r = await call('o-keep', { action: 'keeperConfirmBill', id: String(o._id) });
  ok(r.ok === true, '⑤ 库管确认出库单　' + msg(r));
  sk = await ownerLeft();
  const o2 = (S.orders || []).find(x => x.mode === 'out');
  ok(sk.outW === 8 && sk.left === 82 && o2.items[0].weight === 8 && o2.items[0].planWeight === 10, '⑤ 确认后仍是 8 吨（明细实发 8、留底计划 10；在库 82）（现 ' + sk.outW + '／' + sk.left + '／' + o2.items[0].weight + '）');
  const bk = ((await call('o-boss', { action: 'qCustBooks', ownerUnit: JC })).data.rows || []).find(x => x.customerKey === CK(CUST)) || {};
  ok(bk.prepay && bk.prepay.paidFen === 50000000 && bk.prepay.usedFen === 2640000, '⑤ 预付额度按实发 8 吨 × 3300 元＝26400 元核（2640000 分）（现已用 ' + (bk.prepay && bk.prepay.usedFen) + '）');
  // FIFO：集采入库 30@3000、60@3100；出 8 吨先吃最早一层 → 剩 22@3000 + 60@3100 ＝ 252000 元
  const orders = JSON.parse(JSON.stringify(S.orders)).filter(x => x.stockOwner === JC).map(x => Object.assign(x, { stockOwner: '' }));
  if (MI === 1) orders.filter(x => x.mode === 'in').forEach(x => { x.items.forEach(it => { const q = it.weight === 30 ? 3100 : 3000; it.costPrice = q; it.costAmount = it.weight * q; }); });   // 后进先出：最早一层吃的是后到的价
  const sh = PRICE.stockShape(PRICE.stockLayers(orders, PRICE.expandPrices([]), '2026-09-20'))[SPEC] || {};
  ok(sh.weight === 82 && sh.cost === 252000 && sh.unpricedW === 0, '⑤ FIFO 剩余成本层：82 吨、252000 元（22×3000＋60×3100）（现 ' + sh.weight + '／' + sh.cost + '）');
  // ⑥ AI 库存答数＝实际结存
  const llm = require(path.join(__dirname, '../cloudfunctions/ai/llm.js'));
  llm._setModel(async p => ({ text: '好的。', messages: p.messages.concat([{ role: 'assistant', content: '好的。' }]), usage: { total_tokens: 40 } }));
  const ai = L.load('cloudfunctions/ai/index.js');
  for (const [who, nm] of [['o-boss', '领导'], ['o-jsales', '业务经理'], ['o-keep', '库管']]) {
    as(who);
    const a = await ai.main({ action: 'assistant', question: '库存多少' });
    const d = (a && a.data) || {};
    const t = (d.table || []).reduce((n, x) => n + Number(x['在库吨'] || 0), 0);
    const want = MI === 2 ? 90 : sk.left;
    ok(a.ok === true && d.intent === 'getStock' && Math.abs(t - want) < 0.0005 && /82\.000/.test(String(d.text)) , '⑥ AI「库存多少」' + nm + '：答 ' + t.toFixed(3) + ' 吨＝实际结存 ' + want + '（' + (d.intent || msg(a)) + '）');
  }
  // 闻喜库只做三件事：这里不测前端，只证它没有越权去批计划／改库存
  r = await call('o-wx', { action: 'reviewPlan', id: pid2, pass: true });
  ok(r.ok === false, '⑥ 闻喜库账号不能批计划（只收任务、拍单据、填数量）　' + msg(r));
  if (MI >= 0) { console.log(bad ? '\n❌ 反证有红' : '\n✅ 反证未红'); process.exit(bad ? 1 : 0); }
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5994_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || String(x.stderr || '').split('\n').filter(Boolean)[0] || '';
    ok(x.status !== 0 && /❌/.test(String(x.stdout || '')), '反证 ' + MUTS[i] + '：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 80) : ''));
  }
  console.log(bad ? '\n结果：❌ 有 ' + bad + ' 处不对（共 ' + total + ' 条）' : '\n结果：✅ 全过 ' + total + ' 条');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
