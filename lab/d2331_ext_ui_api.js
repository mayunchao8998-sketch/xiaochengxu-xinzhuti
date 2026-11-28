// d2331 · 2026-10-17 外部单位寄存界面 W00～W12 · 界面所用接口的隔离、字段、编号印记（云端桩）
// 钉住：① 外部账号（客户账号＋users.extConsignor）只看得见自己那个货主的库存、流水、账单；别家、自营、草稿／作废账单一概没有
//       ② W08 两个只读口（qExtBindable／qExtBound）只运维和公司领导；只回 id、姓名、公司、手机号末四位，不回整号、openid、岗位
//       ③ 写动作（出账、新建单位）的 reqId 印记真落在 ext_fee_bills／ext_consignors 的文档上（REQ_STAMP_COLS 登记生效）
// 反证：对 extconsign.js／index.js 做「去掉关键行」改写再跑，必须变红；锚点找不到算失败
const path = require('path'), fs = require('fs'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { load, S, as } = require('./load');
const H = '物资贸易总部', T = '天津分公司', X1 = '外部甲货栈', X2 = '外部乙货栈';
const SP1 = 'Φ20×12000', SP2 = 'Φ25×9000', SPS = 'Φ16×9000';
const NOPE = '无权限或不存在';
const EXTF = path.join(__dirname, '../cloudfunctions/api/extconsign.js');
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
let seq = 0;
const rid = () => 'rq-d2331-' + String(++seq).padStart(8, '0');
const ord = (id, mode, date, w, spec, owner, host) => Object.assign({ _id: id, code: id.toUpperCase(), mode: mode, date: date, voided: false, items: [{ spec: spec, weight: w, pieces: 0 }], totalWeight: w, truck: '晋A' + id.length },
  owner ? { stockOwner: owner, orgUnit: host, stockHost: host } : { orgUnit: host });
const bill = (id, cid, name, host, month, status, amt) => ({ _id: id, consignorId: cid, name: name, hostUnit: host, month: month, status: status, tonDays: 100, amountFen: amt, noRateDays: 0, rev: 2, days: [{ d: month + '-01', kg: 1000, fen: 50 }], rates: [{ from: month + '-01', fen: 50 }], logs: [] });

function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('b', 'boss', { orgUnit: '公司领导' }), U('bh', 'boss', { orgUnit: H }), U('bt', 'boss', { orgUnit: T }), U('sh', 'sales', { orgUnit: H }), U('k', 'keeper', { orgUnit: H }), U('p', 'purchase', { orgUnit: H }),
    U('ge', 'guest', { company: '甲货栈公司', companyKey: 'kE', phone: '13900001001', extConsignor: 'ext1' }),
    U('gx', 'guest', { company: '乙货栈公司', companyKey: 'kX', phone: '13900001002', extConsignor: 'ext2' }),
    U('gp', 'guest', { company: '普通客户', companyKey: 'kP', phone: '13900001003' }),
    U('gq', 'guest', { company: '待绑客户', companyKey: 'kQ', phone: '13900001004' }),
    U('gn', 'guest', { company: '未启用客户', companyKey: 'kN', phone: '13900001005', status: 'pending' })];
  S.ext_consignors = [
    { _id: 'ext1', name: X1, short: '甲', hostUnit: H, status: 'active', rates: [{ from: '2026-08-01', fen: 50 }], rev: 1, logs: [] },
    { _id: 'ext2', name: X2, short: '乙', hostUnit: T, status: 'active', rates: [{ from: '2026-08-01', fen: 80 }], rev: 1, logs: [] }];
  S.orders = [ord('x1in', 'in', '2026-09-05', 10, SP1, X1, H), ord('x1out', 'out', '2026-09-20', 4, SP1, X1, H),
    ord('x2in', 'in', '2026-09-05', 7, SP2, X2, T), ord('selfin', 'in', '2026-09-05', 99, SPS, '', H)];
  S.ext_fee_bills = [bill('efb_ext1_202608_v1', 'ext1', X1, H, '2026-08', 'paid', 15000), bill('efb_ext1_202609_v1', 'ext1', X1, H, '2026-09', 'issued', 16000),
    bill('efb_ext1_202607_v1', 'ext1', X1, H, '2026-07', 'draft', 17000), bill('efb_ext1_202606_v1', 'ext1', X1, H, '2026-06', 'void', 18000),
    bill('efb_ext2_202609_v1', 'ext2', X2, T, '2026-09', 'issued', 19000)];
  S.plans = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
const call = (api, who, ev, id) => { as(who); return api.main(Object.assign({ reqId: id || rid() }, ev)); };
const js = x => JSON.stringify(x);

async function run(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  reset();
  // ── ① 外部账号只看自己 ──
  let r = await call(api, 'o-ge', { action: 'qExtMine' });
  let s = js(r);
  ok(r.ok && r.data.name === X1 && r.data.specs.length === 1 && r.data.specs[0].spec === SP1 && r.data.specs[0].stockTons === 6, '1 外部账号 qExtMine：只有自己货主的一个规格、6 吨（' + (r.ok ? js(r.data.specs) : r.msg) + '）');
  ok(r.ok && s.indexOf(X2) < 0 && s.indexOf(SP2) < 0 && s.indexOf(SPS) < 0, '2 qExtMine 里没有别家货主、别家规格、自营规格');
  r = await call(api, 'o-ge', { action: 'qExtFlows' }); s = js(r);
  ok(r.ok && r.data.list.length === 2 && r.data.list.every(x => /^X1/.test(x.code)) && s.indexOf('X2IN') < 0 && s.indexOf('SELFIN') < 0, '3 qExtFlows：只有自己的 2 条流水，没有别家与自营单号（' + (r.ok ? r.data.list.map(x => x.code).join('、') : r.msg) + '）');
  r = await call(api, 'o-ge', { action: 'qExtBills' }); s = js(r);
  const ids = r.ok ? r.data.list.map(x => x.id).sort().join() : '';
  ok(r.ok && ids === 'efb_ext1_202608_v1,efb_ext1_202609_v1', '4 qExtBills：只列自己的已出和已到账两张，草稿、作废、别家的都没有（' + (ids || r.msg) + '）');
  ok(r.ok && !/hostUnit|"rev"|consignorId|"logs"/.test(s), '5 qExtBills 不带对接单位、rev、货主编号、操作日志');
  r = await call(api, 'o-ge', { action: 'qExtBill', id: 'efb_ext2_202609_v1' });
  ok(!r.ok && r.msg === NOPE, '6 外部账号直接调别家账单号：拒');
  r = await call(api, 'o-ge', { action: 'qExtBill', id: 'efb_ext1_202607_v1' });
  ok(!r.ok && r.msg === NOPE, '7 外部账号调自己的草稿账单号：拒（没出账的不给）');
  r = await call(api, 'o-ge', { action: 'qExtBill', id: 'efb_ext1_202606_v1' });
  ok(!r.ok && r.msg === NOPE, '8 外部账号调自己的作废账单号：拒');
  r = await call(api, 'o-ge', { action: 'qExtBill', id: 'efb_ext1_202609_v1' });
  ok(r.ok && r.data.bill.id === 'efb_ext1_202609_v1' && r.data.bill.days.length === 1 && !('hostUnit' in r.data.bill), '9 外部账号调自己的已出账单：有日明细，无对接单位');
  r = await call(api, 'o-gx', { action: 'qExtMine' });
  ok(r.ok && r.data.name === X2 && r.data.specs.length === 1 && r.data.specs[0].spec === SP2 && js(r).indexOf(X1) < 0, '10 另一个外部账号只看到自己（乙），看不到甲');
  for (const [who, nm] of [['o-gp', '普通客户'], ['o-gn', '未启用外部客户'], ['o-a', '运维'], ['o-b', '公司领导'], ['o-sh', '业务经理'], ['o-k', '库管'], ['o-p', '采购']]) {
    const bads = [];
    for (const a of ['qExtMine', 'qExtFlows', 'qExtBills']) { const x = await call(api, who, { action: a }); if (x.ok || x.msg !== NOPE && x.msg !== '账号未启用') bads.push(a); }
    const y = await call(api, who, { action: 'qExtBill', id: 'efb_ext1_202609_v1' }); if (y.ok) bads.push('qExtBill');
    ok(bads.length === 0, '11 ' + nm + ' 调外部账号四个读口：全拒' + (bads.length ? '（漏了 ' + bads.join('、') + '）' : ''));
  }

  // ── ② W08 两个只读口 ──
  for (const [who, nm, can] of [['o-a', '运维', true], ['o-b', '公司领导', true], ['o-bh', '对接分公司领导', false], ['o-bt', '别的分公司领导', false], ['o-sh', '业务经理', false], ['o-k', '库管', false], ['o-p', '采购', false], ['o-ge', '外部账号', false], ['o-gp', '普通客户', false]]) {
    const a = await call(api, who, { action: 'qExtBindable' }), b = await call(api, who, { action: 'qExtBound', id: 'ext1' });
    const NO = m => m === NOPE || m === '客户账号无权进行此操作';   // 客户账号在入口总闸就被挡（客户不能调内部动作）
    ok(can ? (a.ok && b.ok) : (!a.ok && NO(a.msg) && !b.ok && NO(b.msg)),'12 ' + nm + ' 调 qExtBindable／qExtBound：' + (can ? '放行' : '拒'));
  }
  r = await call(api, 'o-b', { action: 'qExtBindable' }); s = js(r);
  const bl = r.ok ? r.data.list : [];
  ok(r.ok && bl.map(x => x.name).sort().join() === '人gp,人gq' && bl.every(x => Object.keys(x).sort().join() === 'company,id,name,phoneTail'), '13 qExtBindable：只列启用的、还没绑外部单位的客户账号（gp、gq；已绑的 ge、gx 与未启用的 gn 不出），字段恰好 id／name／company／phoneTail（' + bl.map(x => x.name).join('、') + '）');
  ok(r.ok && !/1390000100\d|_openid|o-g|"role"|"phone"|extConsignor/.test(s) && bl.every(x => /^\d{4}$/.test(x.phoneTail)), '14 qExtBindable：不下发整号、openid、岗位、绑定关系；手机号只给末四位');
  r = await call(api, 'o-a', { action: 'qExtBound', id: 'ext1' }); s = js(r);
  ok(r.ok && r.data.list.length === 1 && r.data.list[0].name === '人ge' && Object.keys(r.data.list[0]).sort().join() === 'company,extRole,id,name,phoneTail' && !/13900001001|_openid|extConsignor/.test(s), '15 qExtBound：只列绑在这个单位上的账号，字段同样最小（多一个岗位 extRole）');
  r = await call(api, 'o-a', { action: 'qExtBound', id: 'ext-none' });
  ok(!r.ok && r.msg === NOPE, '16 qExtBound 单位编号不存在：拒');
  r = await call(api, 'o-a', { action: 'qExtBound', id: '' });
  ok(!r.ok && r.msg === NOPE, '17 qExtBound 单位编号为空：拒');

  // ── ③ reqId 印记 ──
  reset();
  const r1 = rid();
  r = await call(api, 'o-bh', { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-05' }, r1);
  const bd = S.ext_fee_bills.find(x => x._id === 'efb_ext1_202605_v1');
  ok(r.ok && bd && (bd.reqId === r1 || (bd.reqTrail || []).indexOf(r1) >= 0), '18 出账（genExtFeeBill）的 reqId 印记落在 ext_fee_bills 文档上（' + (r.ok ? r.data.id : r.msg) + ' → ' + js(bd && { reqId: bd.reqId, reqTrail: bd.reqTrail }) + '）');
  const r2 = rid();
  r = await call(api, 'o-a', { action: 'saveExtConsignor', hostUnit: H, name: '外部丙货栈', short: '丙' }, r2);
  const cd = S.ext_consignors.find(x => x.name === '外部丙货栈');
  ok(r.ok && cd && (cd.reqId === r2 || (cd.reqTrail || []).indexOf(r2) >= 0), '19 新建单位（saveExtConsignor）的 reqId 印记落在 ext_consignors 文档上（' + js(cd && { reqId: cd.reqId, reqTrail: cd.reqTrail }) + '）');
  const n0 = S.ext_fee_bills.length;
  await call(api, 'o-bh', { action: 'genExtFeeBill', consignorId: 'ext1', month: '2026-05' }, r1);
  ok(S.ext_fee_bills.length === n0, '20 同一个 reqId 重放：不再生成第二张账单');
  return res;
}

function loadWith(extMut, idxMut) {
  let src = fs.readFileSync(EXTF, 'utf8');
  (extMut ? (Array.isArray(extMut[0]) ? extMut : [extMut]) : []).forEach(p => { if (src.indexOf(p[0]) < 0) throw new Error('锚点没找到：' + p[0]); src = src.split(p[0]).join(p[1]); });
  const m = new Module(EXTF, null); m.filename = EXTF; m.paths = Module._nodeModulePaths(path.dirname(EXTF)); m._compile(src, EXTF);
  global.__EXTMOD = m.exports;
  const rep = [{ from: "require('./extconsign.js')", to: 'global.__EXTMOD' }];
  if (idxMut) rep.push({ from: idxMut[0], to: idxMut[1] });
  return load('cloudfunctions/api/index.js', { replace: rep });
}
const MUTS = {
  mine_scope: ["const stock = await SA.stockBySpec(db, undefined, c.name);", "const stock = await SA.stockBySpec(db, undefined);"],
  bills_status: ["status: _.in(['issued', 'paid'])", "status: _.in(['draft', 'issued', 'paid', 'void'])"],
  bill_owner: ['b.consignorId !== c._id || ', ''],
  bill_status: ["(b.status !== 'issued' && b.status !== 'paid')", 'false'],
  bindable_gate: ["async function qExtBindable(me, e, ctx) {\n    if (!act(me)) return fail('账号未启用');\n    if (!(isAdmin(me) || topBoss(me))) return nope();", "async function qExtBindable(me, e, ctx) {\n    if (!act(me)) return fail('账号未启用');"],
  bound_gate: ["async function qExtBound(me, e, ctx) {\n    if (!act(me)) return fail('账号未启用');\n    if (!(isAdmin(me) || topBoss(me))) return nope();", "async function qExtBound(me, e, ctx) {\n    if (!act(me)) return fail('账号未启用');"],
  bind_fullphone: ["String(u.phone || '').slice(-4)", "String(u.phone || '')"],
  bind_openid: ["name: String(u.name || ''), company:", "openid: u._openid, name: String(u.name || ''), company:"],
  bindable_filter: ['return !u.extConsignor;', 'return true;'],
  bound_unknown: ['if (!cid || !(await roster(ctx)).some(function (r) { return r._id === cid; })) return nope();', '']
};
(async () => {
  console.log('\n【d2331】外部单位寄存界面所用接口：隔离、W08 只读口、reqId 印记');
  let bad = 0;
  const base = await run(loadWith(null));
  base.forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  for (const k of Object.keys(MUTS)) {
    let m;
    try { m = await run(loadWith(MUTS[k])); } catch (e) { console.log('  ❌ 反证 ' + k + '：' + e.message); bad++; continue; }
    const red = m.filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后 ' + (red ? red + ' 条变红' : '没变红'));
    if (!red) bad++;
  }
  // 印记登记：index.js 的 REQ_STAMP_COLS 去掉两个外部集合
  let m2;
  try { m2 = await run(loadWith(null, ["'ext_consignors', 'ext_fee_bills'];", '];'])); } catch (e) { console.log('  ❌ 反证 stamp_cols：' + e.message); bad++; m2 = null; }
  if (m2) { const red = m2.filter(x => !x.c).length; console.log('  ' + (red ? '✅' : '❌') + ' 反证 stamp_cols：REQ_STAMP_COLS 去掉两个外部集合后 ' + (red ? red + ' 条变红' : '没变红')); if (!red) bad++; }
  console.log(bad ? '\n❌ d2331 有 ' + bad + ' 处不对' : '\n✅ d2331 全部通过');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
