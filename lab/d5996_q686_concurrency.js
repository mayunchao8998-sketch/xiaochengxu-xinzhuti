'use strict';
// -*- coding: utf-8 -*-
// d5996 · 问686 集采上线前并发防重：同时点两下、两个人同时办，只能成一笔，第二笔被明确拒绝，额度和库存不重复占用
//   (a1) 同一人同客户同日同内容并发提交两张计划：只成一张，另一张被「刚有一张一样的」拦
//   (a2) 两个业务经理同日给同一客户并发提交，预付只够一张：只成一张，另一张报预付不足；占用额度不翻倍
//   (b)  两位运维并发记同一张打款凭证号：只落一笔打款，另一笔被「已经记过」拦；可用额度只增一次
//   (c)  同一张计划两位领导（或领导＋运维）并发批准：只出一张出库单，另一位报「该计划已处理」；库管确认后库存只核减一次、占用额度不翻倍
//   反证：D5996_MUT=序号 撤掉某道防重整条重跑，必须红；无参数运行时逐个子进程跑一遍
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5996_q686_concurrency.js
const path = require('path'), Module = require('module'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, seed, as } = C;
const L = require('./load');

const MUTS = [
  ['M0 打款占位互不排斥（每笔各占各的位）', 'custbook', [["const kid = 'cv_' + sha([", "const kid = 'cv_' + pid + sha(["]]],
  ['M1 去掉同客户近似重复的拦截', 'index', [["if (sim && e.dupOk !== true) {", "if (false) {"], ["if (hit) return fail('刚提交过一张一样的计划（'", "if (false) return fail('刚提交过一张一样的计划（'"], ["const dupRecheck = !data.extCode && !(e && e.dupOk === true);", "const dupRecheck = false;"]]],
  ['M4 去掉落库后再验一次的并发查重（问1004-45）：两路都读到没有一样的，两张都落库', 'index', [["const dupRecheck = !data.extCode && !(e && e.dupOk === true);", "const dupRecheck = false;"]]],
  ['M2 去掉账本闸（提交前和落库后两道都去掉）', 'index', [["if (g && g.err) return fail(g.err);\n  }\n  // 手抖点两下", "}\n  // 手抖点两下"], ["if (g2 && g2.err) { await db.collection(PLANS).doc(String(r._id)).remove()", "if (false) { await db.collection(PLANS).doc(String(r._id)).remove()"]]],
  ['M3 批准不看状态、不拦已生成提货单、也不做先到先得抢锁', 'index', [["  if (!lk.stats.updated) return fail('该计划已处理');\n  if (adminSelf)", "  if (adminSelf)"], ["if (plan.status !== 'pending') return fail('该计划已处理');", ""], ["if (plan.orderId) {\n    return fail('该计划已生成提货单'", "if (false) {\n    return fail('该计划已生成提货单'"]]],
  ['M7 重提路径也按创建时间跳过（问1309 审核令①反证：去掉 opt.earlier 限定）', 'custbook', [["(self && opt.earlier) ? plan._id : ''", "self ? plan._id : ''"]]],
  ['M8 跳过更晚单不看状态（问1309 审核令②反证：已批在途的晚单也被跳过）', 'custbook', [["if (me0 && OCC.indexOf(p.status) >= 0 && id !== String(selfId)", "if (me0 && id !== String(selfId)"]]],
  ['M6 落库后复核不分先后（问1309-d5996 反证：去掉「只数比本单早的」，两张并发单要么全撤要么全留）', 'custbook', [["if (me0 && OCC.indexOf(p.status) >= 0 && id !== String(selfId) && (tOf(p) > t0 || (tOf(p) === t0 && id > String(selfId)))) return;", ""]]],
  ['M5 抢不到锁也放行、抢到后也不再读一遍（问1004-45 审核令：靠锁保证正好留一张，同毫秒也一样）', 'index', [["if (dupLk === 'busy') return fail(dupMsg);", ""], ["twin = ((cand && cand.data) || []).filter(function (x) {", "twin = ((cand && cand.data) || []).filter(function (x) { if (true) return false;"]]],
];
const MI = process.env.D5996_MUT === undefined ? -1 : Number(process.env.D5996_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? MUTS[MI][2].map(x => ({ from: x[0], to: x[1] })) : [];
let total = 0, bad = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; return !!c; };
const ABS = path.join(L.ROOT, 'cloudfunctions/api/custbook.js');
const cbMod = L.load('cloudfunctions/api/custbook.js', { replace: repl('custbook') });
{ const mm = new Module(ABS, null); mm.filename = ABS; mm.exports = cbMod; mm.loaded = true; require.cache[ABS] = mm; }
const api = L.load('cloudfunctions/api/index.js', { replace: repl('index') });
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2 }, ev)); };
const JC = '集采分公司', SPEC = 'Φ16×12000', CA = 'FAKE_并发甲';
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
let seq = 0;
const rid = () => 'rq-d5996-concurrency-' + String(++seq).padStart(8, '0');
const sub = (w, tons) => ({ action: 'submitPlan', reqId: rid(), salesManager: C.NAME_OF[w], customerName: CA, projectName: 'FAKE_项目', address: '山西省运城市', stockOwner: JC, payTerm: 'cash',
  trucks: [{ truckNo: 'FAKE_车A', driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 5, weight: tons, quotePrice: 3300 }] }] });
const planN = () => (S.plans || []).filter(p => p.customerName === CA && p.status !== 'closed').length;
const outN = () => (S.orders || []).filter(o => o.mode === 'out' && o.stockOwner === JC).length;
const book = async () => ((await call('FAKE_Jb', { action: 'qCustBooks', ownerUnit: JC })).data.rows || []).find(r => r.customerKey === CA) || {};
const left = async () => { const r = await call('FAKE_Jb', { action: 'qOwnerStock', owner: JC }); return ((r.data && r.data.specs) || []).find(s => s.spec === SPEC) || {}; };
const setup = (payFen) => seed(function (X) {
  X.orders = []; let i = 0;
  for (const [oid, role] of [['FAKE_Js', 'sales'], ['FAKE_Js2', 'sales'], ['FAKE_Jb', 'boss'], ['FAKE_Jb2', 'boss'], ['FAKE_Jk', 'keeper'], ['FAKE_admin2', 'admin']]) {
    X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (70 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: JC });
    C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
  }
  X.plans = [{ _id: 'PH5996', schemeCode: 'JH-H5996', stockOwner: JC, status: 'closed', customerName: CA, salesOpenid: 'FAKE_Js', _openid: 'FAKE_Js', rows: [], totalWeight: 0, logs: [] }];
  X.cust_books = [{ _id: 'cb5996', ownerUnit: JC, customerKey: CK(CA), customerName: CA, limitFen: 0, mgrOpenid: 'FAKE_Js' }];
  X.cust_pays = payFen ? [{ _id: 'cp_5996', ownerUnit: JC, customerKey: CK(CA), customerName: CA, amountFen: payFen, payDate: '2026-11-01', reqId: 'x5996' }] : [];
  X.orders = [{ _id: 'in5996', code: 'RK5996', mode: 'in', date: '2026-10-13', stockOwner: JC, orgUnit: JC, items: [{ spec: SPEC, weight: 90, costPrice: 3000 }] }];
});

(async () => {
  if (MI < 0) console.log('\n【d5996】问686 集采并发防重：同时点两下、两人同时办，只成一笔');
  // (a1) 同一人并发两张一模一样
  setup(1e9);
  let [a, b] = await Promise.all([call('FAKE_Js', sub('FAKE_Js', 11)), call('FAKE_Js', sub('FAKE_Js', 11))]);
  ok([a, b].filter(x => x.ok === true).length === 1 && [a, b].filter(x => x.ok === false && /一样的/.test(msg(x))).length === 1, '(a1) 同一人同客户同内容并发提交：一成一拦（拦的一句：刚有一张一样的）　' + msg(a) + '／' + msg(b));
  ok(planN() === 1, '(a1) 只落一张计划（现 ' + planN() + '）');
  // (a3) 问1004-45：同一毫秒也必须正好留一张（不能两张都撤回、用户以为成功其实什么都没有）；连比 40 轮
  { let allOne = true, bad3 = '';
    for (let k = 0; k < 40; k++) {
      setup(1e9);
      const [x, y] = await Promise.all([call('FAKE_Js', sub('FAKE_Js', 11)), call('FAKE_Js', sub('FAKE_Js', 11))]);
      if ([x, y].filter(z => z.ok === true).length !== 1 || planN() !== 1) { allOne = false; bad3 = '第 ' + k + ' 轮 成功 ' + [x, y].filter(z => z.ok === true).length + ' 张、落库 ' + planN() + ' 张'; break; }
    }
    ok(allOne, '(a3) 并发提交连比 40 轮：每轮正好成功一张、落库一张（含同毫秒）' + bad3); }
  setup(1e9);
  // (a2) 两个业务经理并发，预付只够一张（10 吨 × 3300 = 33000 元 = 3300000 分）
  setup(3300000);
  [a, b] = await Promise.all([call('FAKE_Js', sub('FAKE_Js', 10)), call('FAKE_admin2', Object.assign(sub('FAKE_Js2', 10), { salesUid: 'U_FAKE_Js2' }))]);   // 问597 名下客户闸：非名下业务经理不能自提，第二路改由运维代录
  ok([a, b].filter(x => x.ok === true).length === 1 && [a, b].filter(x => x.ok === false && /预付|超额度/.test(msg(x))).length === 1, '(a2) 两路并发（业务经理＋运维代录）、预付只够一张：一成一拦（拦的一句含「预付」）　' + msg(a) + '／' + msg(b));
  ok(planN() === 1, '(a2) 只落一张计划（现 ' + planN() + '）');
  let bk = await book();
  ok(bk.prepay && bk.prepay.paidFen === 3300000 && bk.prepay.occFen === 3300000 && bk.prepay.availFen === 0, '(a2) 预付占用只算一张：已付 3300000、占用 3300000、可用 0（现 ' + JSON.stringify(bk.prepay) + '）');
  let st = await left();
  ok(st.left === 90 && st.outW === 0, '(a2) 计划待批不占库存（口径：领导批完才核减）：在库 90、已出 0（现 ' + st.left + '／' + st.outW + '）');
  // (a4) 问1309 审核令：重提路径／已批晚单不得被「只数更早」跳过——直接对 planGate 核，已批占满额度后，更早建的单（selfIn）必须被拒
  { setup(3300000);
    const cbx = cbMod.create({ db: C.stub.database(), ownUnit: m => (m && m.orgUnit) || '', canEdit: () => false, findSales: async () => null });
    const rowsF = [{ cat: '螺纹钢', spec: SPEC, weight: 10, quotePrice: 3300 }];
    const mk = (id, st, t) => ({ _id: id, stockOwner: JC, payTerm: 'cash', customerName: CA, status: st, rows: rowsF, totalWeight: 10, createTime: new Date(t), salesOpenid: 'FAKE_Js' });
    S.plans.push(mk('R5996', 'pending', '2026-11-01T00:00:00Z'), mk('P5996', 'approved', '2026-11-02T00:00:00Z'));
    const base = { selfIn: true, me: { role: 'admin', status: 'active', orgUnit: JC } };
    S.plans.find(p => p._id === 'P5996').status = 'pending';
    const gOld = await cbx.planGate(mk('R5996', 'pending', '2026-11-01T00:00:00Z'), base);
    ok(!!(gOld && gOld.err), '(a4-A) 重提路径（不带 earlier）：更晚建的待审批单也照数，预付不够必须被拒（现 ' + JSON.stringify(gOld && (gOld.err || 'ok')) + '）');
    S.plans.find(p => p._id === 'P5996').status = 'approved';
    const gNew = await cbx.planGate(mk('R5996', 'pending', '2026-11-01T00:00:00Z'), Object.assign({ earlier: true }, base));
    ok(!!(gNew && gNew.err), '(a4-B) 新建路径：更晚建但已批的单也照数，预付不够必须被拒（现 ' + JSON.stringify(gNew && (gNew.err || 'ok')) + '）');
    S.plans.find(p => p._id === 'P5996').status = 'pending';
    const gOk = await cbx.planGate(mk('R5996', 'pending', '2026-11-01T00:00:00Z'), Object.assign({ earlier: true }, base));
    ok(gOk && !gOk.err, '(a4-C) 新建路径：更晚建且仍待审批的单被跳过，早的一张留下（现 ' + JSON.stringify(gOk && (gOk.err || 'ok')) + '）'); }
  // (b) 两位运维并发记同一张凭证号
  setup(0);
  const pay = (v) => ({ action: 'addCustPay', ownerUnit: JC, customerName: CA, amountFen: 1000000, reqId: rid(), payDate: '2026-11-07', voucherNo: v });
  [a, b] = await Promise.all([call('FAKE_admin', pay('PZ-5996')), call('FAKE_admin2', pay(' pz-5996 '))]);
  ok([a, b].filter(x => x.ok === true).length === 1 && [a, b].filter(x => x.ok === false && /已经记过/.test(msg(x))).length === 1, '(b) 两位运维并发记同一凭证号（写法差大小写空白）：一成一拦（拦的一句：已经记过）　' + msg(a) + '／' + msg(b));
  ok((S.cust_pays || []).filter(x => x.customerKey === CK(CA)).length === 1, '(b) 只落一笔打款（现 ' + (S.cust_pays || []).filter(x => x.customerKey === CK(CA)).length + '）');
  bk = await book();
  ok(bk.prepay && bk.prepay.paidFen === 1000000, '(b) 已付额只增一次：1000000 分（现 ' + (bk.prepay && bk.prepay.paidFen) + '）');
  // (c) 同一计划两位领导并发批准；预付刚好够一张
  setup(3300000);
  const s1 = await call('FAKE_Js', sub('FAKE_Js', 10));
  ok(s1.ok === true, '(c) 前置：业务经理提交计划成功　' + msg(s1));
  const pid = s1.data && s1.data.id;
  [a, b] = await Promise.all([call('FAKE_Jb', { action: 'reviewPlan', id: pid, pass: true }), call('FAKE_Jb2', { action: 'reviewPlan', id: pid, pass: true })]);
  ok([a, b].filter(x => x.ok === true).length === 1 && [a, b].filter(x => x.ok === false && /已处理|已生成提货单/.test(msg(x))).length === 1, '(c) 两位领导并发批准：一成一拦（拦的一句：该计划已处理）　' + msg(a) + '／' + msg(b));
  ok(outN() === 1, '(c) 只出一张出库单（现 ' + outN() + '）');
  let [c, d] = await Promise.all([call('FAKE_Jb', { action: 'reviewPlan', id: pid, pass: true }), call('FAKE_admin', { action: 'reviewPlan', id: pid, pass: true })]);
  ok(c.ok === false && d.ok === false && outN() === 1, '(c) 已批准后领导＋运维再并发批：都被拒、出库单仍一张　' + msg(c) + '／' + msg(d));
  bk = await book();
  ok(bk.prepay && bk.prepay.usedFen + (bk.prepay.occFen - bk.prepay.usedFen) === 3300000 && bk.prepay.occFen === 3300000, '(c) 批准后额度占用只算一次：占用 3300000（现 ' + (bk.prepay && bk.prepay.occFen) + '）');
  const o = (S.orders || []).find(x => x.mode === 'out');
  o.warehouseBills = [{ truck: String(o.truck || ''), at: '2026-11-07T02:00:00Z', rows: [{ spec: SPEC, weight: 10 }] }]; o.wxStatus = 'done';
  const kc = await call('FAKE_Jk', { action: 'keeperConfirmBill', id: String(o._id) });
  ok(kc.ok === true, '(c) 库管确认出库单　' + msg(kc));
  st = await left();
  ok(st.inW === 90 && st.outW === 10 && st.left === 80, '(c) 库存只核减一次：入 90、出 10、在库 80（现 ' + st.inW + '／' + st.outW + '／' + st.left + '）');
  if (MI >= 0) { console.log(bad ? '\n❌ 反证有红' : '\n✅ 反证未红'); process.exit(bad ? 1 : 0); }
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5996_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || String(x.stderr || '').split('\n').filter(Boolean)[0] || '';
    ok(x.status !== 0 && /❌/.test(String(x.stdout || '')), '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 80) : ''));
  }
  console.log(bad ? '\n结果：❌ 有 ' + bad + ' 处不对（共 ' + total + ' 条）' : '\n结果：✅ 全过 ' + total + ' 条');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
