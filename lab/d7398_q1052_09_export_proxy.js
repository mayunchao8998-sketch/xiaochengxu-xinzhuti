// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7398 问1052-09 补缺口（只读、沙箱跑源码段、不连云）：
// ① 5f3546bc1（导入选「贸易分公司」归一成自营）：集采／本部的人传 stockOwner＝贸易分公司，
//    走导入（settleWrite shipImport 入口 问199 乙4）必须被拒；走预览（shipParse）只认本账既有单、不越账。
//    反证：把乙4 改成按归一后的货主比 → 必须放行且 shipOwnerAuth 归成自营（＝越账），本判据要能红；
//          把 docInScope 改成恒真 → 预览回显别账单号，本判据要能红。
// ② 问1054 运维代办时 export 按被代办人取账：沙箱跑 export 入口身份段；非运维传 asUid 一律拒；xls.js 直调 export 带 asUid。
//    反证：去掉「非运维拒」→ 库管可冒名；拿掉整段代办 → 仍按运维本人，判据都要能红。
// 只许加严，不删探针。
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const SDIR = path.join(ROOT, 'cloudfunctions', 'settle');
const S = fs.readFileSync(path.join(SDIR, 'index.js'), 'utf8');
const OU = require(path.join(SDIR, 'orgunits.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) bad++; };

function between(src, a, z, inclZ) {
  const i = src.indexOf(a); if (i < 0) return '';
  const j = src.indexOf(z, i + a.length); if (j < 0) return '';
  return src.slice(i, inclZ ? j + z.length : j);
}
const SRC_AUTH = between(S, 'async function shipOwnerAuth(event) {', '\n}\n', true);
const SRC_G4 = between(S, '{ const CONSIGN_UNITS_S', "'货源只能选本单位寄存' }; }", true);
const SRC_SCOPE = between(S, "let _csScope = '';", '//   问753', false);
const SRC_DIS = between(S, 'function docInScope(o, scope)', '\n', false);
ok(!!SRC_AUTH, '抽到 settle shipOwnerAuth 源码段');
ok(!!SRC_G4, '抽到 settleWrite shipImport 问199 乙4 入口拦截源码段');
ok(!!SRC_SCOPE, '抽到 settle 入口 _csScope 计算源码段');
ok(!!SRC_DIS, '抽到 docInScope 源码段');

function sandbox(me) {
  const sb = {
    console, process: { env: {} }, String, Array, Object, JSON,
    require: m => (m.startsWith('./') ? require(path.join(SDIR, m)) : require(m)),
    cloud: { getWXContext: () => ({ OPENID: 'oX' }) },
    db: { collection: () => ({ where: () => ({ limit: () => ({ get: () => Promise.resolve({ data: [] }) }) }) }) },
    findActive: () => Promise.resolve(me),
    csUnitOfCaller: () => Promise.resolve(me && OU.CONSIGN_UNITS.indexOf(String(me.orgUnit || '')) >= 0 && ['sales', 'purchase', 'keeper', 'boss'].indexOf(me.role) >= 0 ? me.orgUnit : ''),
    isConsignDoc: o => !!(o && (o.stockOwner || o.stockHost)),
  };
  vm.createContext(sb); return sb;
}
async function runImport(srcAuth, srcG4, me, event) {
  const sb = sandbox(me);
  vm.runInContext(srcAuth + '\nthis.shipOwnerAuth = shipOwnerAuth;', sb);
  vm.runInContext('this.g4 = async function (event) { ' + srcG4.replace(/return \{ ok: false, msg: '货源只能选本单位寄存' \};/, "return { g4deny: true };") + ' return null; };', sb);
  const g = await sb.g4(event);
  if (g && g.g4deny) return { stage: 'g4', deny: true };
  const a = await sb.shipOwnerAuth(event);
  return { stage: 'auth', deny: !!a.deny, wantOwner: a.wantOwner };
}
async function runPreview(srcScope, srcDis, me, event, docs) {
  const sb = sandbox(me);
  vm.runInContext(srcDis + '\nthis.docInScope = docInScope;', sb);
  vm.runInContext('this.sc = async function (_act, event) { ' + srcScope + ' } return _csScope; };', sb);   // 源码段截到 if 块内注释前，补回 if 的右括号
  const sc = await sb.sc('shipParse', event);
  const keep = docs.filter(o => sb.docInScope(o, sc));
  return { scope: sc, seen: keep.map(o => o.ticketNo) };
}
const DOCS = [
  { ticketNo: 'T-自营', stockOwner: '' },
  { ticketNo: 'T-集采', stockOwner: OU.CONSIGN_UNITS[0] },
  { ticketNo: 'T-本部', stockOwner: OU.CONSIGN_UNITS[1] },
];

(async () => {
  const CS = OU.CONSIGN_UNITS[0], HQ = OU.CONSIGN_UNITS[1];
  ok(CS === '集采分公司' && HQ === '物资贸易总部', 'CONSIGN_UNITS＝集采分公司、物资贸易总部');
  const EV = { stockOwner: '贸易分公司', book: HQ };
  const people = [];
  ['sales', 'purchase', 'keeper', 'boss'].forEach(r => { people.push({ role: r, orgUnit: CS }); people.push({ role: r, orgUnit: HQ }); });

  // ① 导入
  for (const me of people) {
    const r = await runImport(SRC_AUTH, SRC_G4, me, EV);
    ok(r.deny && r.stage === 'g4', '导入：' + me.orgUnit + ' ' + me.role + ' 传「贸易分公司」在乙4 入口被拒（实 ' + JSON.stringify(r) + '）');
  }
  { const r = await runImport(SRC_AUTH, SRC_G4, { role: 'purchase', orgUnit: CS }, { stockOwner: CS });
    ok(!r.deny && r.wantOwner === CS, '对照：集采物采选本单位照常放行、货主＝集采（实 ' + JSON.stringify(r) + '）'); }
  { const r = await runImport(SRC_AUTH, SRC_G4, { role: 'purchase', orgUnit: '贸易分公司' }, { stockOwner: '贸易分公司' });
    ok(!r.deny && r.wantOwner === '', '对照：贸易分公司物采选「贸易分公司」＝自营（实 ' + JSON.stringify(r) + '）'); }
  // ① 反证：乙4 改成按归一后的货主（贸易分公司→''）比 → 集采物采被放行、落成自营＝越账
  const G4MUT = SRC_G4.replace("String(event.stockOwner || '').trim() !== String(me0.orgUnit)", "(String(event.stockOwner || '').trim() === '贸易分公司' ? '' : String(event.stockOwner || '').trim()) !== String(me0.orgUnit) && String(event.stockOwner || '').trim() !== '贸易分公司'");
  ok(G4MUT !== SRC_G4, '反证：造出「乙4 按归一后货主比」的变体');
  { const r = await runImport(SRC_AUTH, G4MUT, { role: 'purchase', orgUnit: CS }, EV);
    ok(!r.deny && r.wantOwner === '', '反证：变体下集采物采传「贸易分公司」被放行并归成自营（实 ' + JSON.stringify(r) + '）→ 本判据会红'); }

  // ① 预览
  for (const me of people) {
    const r = await runPreview(SRC_SCOPE, SRC_DIS, me, EV, DOCS);
    ok(r.scope === me.orgUnit && JSON.stringify(r.seen) === JSON.stringify(['T-' + (me.orgUnit === CS ? '集采' : '本部')]), '预览：' + me.orgUnit + ' ' + me.role + ' 传「贸易分公司」仍只认本账既有单（实 ' + JSON.stringify(r) + '）');
  }
  { const r = await runPreview(SRC_SCOPE, SRC_DIS, { role: 'purchase', orgUnit: '贸易分公司' }, { stockOwner: '贸易分公司', book: CS }, DOCS);
    ok(r.scope === '' && JSON.stringify(r.seen) === '["T-自营"]', '预览：贸易物采点集采照旧只算自营（实 ' + JSON.stringify(r) + '）'); }
  const DISMUT = SRC_DIS.replace(/\{[\s\S]*\}$/, '{ return true; }');
  ok(DISMUT !== SRC_DIS, '反证：造出 docInScope 恒真的变体');
  { const r = await runPreview(SRC_SCOPE, DISMUT, { role: 'purchase', orgUnit: CS }, EV, DOCS);
    ok(r.seen.length === 3, '反证：变体下集采物采预览回显三本账单号（实 ' + JSON.stringify(r.seen) + '）→ 本判据会红'); }

  // ② 运维代办 export：沙箱跑 export 入口从取 OPENID 到岗位闸之前的源码段
  const E = fs.readFileSync(path.join(ROOT, 'cloudfunctions', 'export', 'index.js'), 'utf8');
  const X = fs.readFileSync(path.join(ROOT, 'miniprogram', 'utils', 'xls.js'), 'utf8');
  const SRC_ID = between(E, 'let _openid = cloud.getWXContext().OPENID;', '// 2026-10-02 待办 1.7 补丁甲', false);
  ok(!!SRC_ID && /event\.asUid/.test(SRC_ID), '抽到 export 入口身份段，且段内认 asUid');
  const U = {
    oAdmin: { _id: 'uA', _openid: 'oAdmin', role: 'admin', status: 'active', orgUnit: '' },
    oKeep: { _id: 'uK', _openid: 'oKeep', role: 'keeper', status: 'active', orgUnit: '贸易分公司' },
    oSales: { _id: 'uS', _openid: 'oSales', role: 'sales', status: 'active', orgUnit: '集采分公司' },
    oGuest: { _id: 'uG', _openid: 'oGuest', role: 'guest', status: 'active', orgUnit: '' },
    oWx: { _id: 'uW', _openid: 'oWx', role: 'wenxi', status: 'active', orgUnit: '' },
    oOff: { _id: 'uO', _openid: 'oOff', role: 'keeper', status: 'disabled', orgUnit: '贸易分公司' },
  };
  const byId = {}; Object.keys(U).forEach(k => { byId[U[k]._id] = U[k]; });
  async function runId(src, openid, event) {
    const sb = {
      String, Array, Object, console, event,
      ITK: { redeem: () => Promise.resolve({ ok: false }) },
      cloud: { getWXContext: () => ({ OPENID: openid }) },
      db: { collection: () => ({
        where: q => ({ limit: () => ({ get: () => Promise.resolve({ data: Object.keys(U).map(k => U[k]).filter(u => (q._openid && u._openid === q._openid && u.status === q.status) || (q.uid && u.uid === q.uid)) }) }) }),
        doc: id => ({ get: () => byId[id] ? Promise.resolve({ data: byId[id] }) : Promise.reject(new Error('无')) }),
      }) },
    };
    vm.createContext(sb);
    vm.runInContext('this.f = async function () { ' + src + ' return { me: _u.data[0], openid: _openid }; };', sb);
    return await sb.f();
  }
  { const r = await runId(SRC_ID, 'oAdmin', { asUid: 'uK' });
    ok(r.me && r.me.role === 'keeper' && r.me.orgUnit === '贸易分公司' && r.openid === 'oKeep', '运维代办贸易库管：export 换成被代办人身份过闸（实 ' + JSON.stringify(r.me && r.me.role) + '／' + r.openid + '）'); }
  { const r = await runId(SRC_ID, 'oAdmin', { asUid: 'uS' });
    ok(r.me && r.me.role === 'sales' && r.me.orgUnit === '集采分公司', '运维代办集采业务经理：按被代办人取账'); }
  { const r = await runId(SRC_ID, 'oAdmin', {});
    ok(r.me && r.me.role === 'admin' && r.openid === 'oAdmin', '不代办的运维：仍是本人'); }
  for (const [op, tag] of [['oKeep', '库管'], ['oSales', '业务经理']]) {
    const r = await runId(SRC_ID, op, { asUid: 'uA' });
    ok(r.ok === false, '非运维（' + tag + '）传 asUid 一律拒（实 ' + JSON.stringify(r) + '）');
  }
  for (const [id, tag] of [['uG', '客户'], ['uW', '闻喜库'], ['uO', '停用账号'], ['uA', '运维本人'], ['uX', '不存在的']]) {
    const r = await runId(SRC_ID, 'oAdmin', { asUid: id });
    ok(r.ok === false, '运维代办' + tag + '：拒（实 ' + JSON.stringify(r.ok === false ? r : r.me && r.me.role) + '）');
  }
  ok(/require\('\.\/proxy\.js'\)\.asUid\(\)/.test(X) && /name: 'export',\s*\n\s*data: body/.test(X), 'xls.js 直调 export 带 asUid（同 utils/api.js）');
  // ② 反证：去掉「非运维拒」那一行 → 库管传运维的 asUid 会被换成运维身份（提权），本判据必须红
  const IDMUT = SRC_ID.replace("if (_u.data[0].role !== 'admin') return { ok: false, msg: '没有权限导出' };", '');
  ok(IDMUT !== SRC_ID, '反证：造出「不验真运维」的变体');
  { const r = await runId(IDMUT, 'oKeep', { asUid: 'uS' });
    ok(r.ok !== false && r.me && r.me.role === 'sales', '反证：变体下库管传 asUid 被换成别人身份（实 ' + JSON.stringify(r.me && r.me.role) + '）→ 本判据会红'); }
  // ② 反证：整段代办拿掉（改前写法）→ 代办库管仍是运维本人，本判据必须红
  const IDOLD = SRC_ID.slice(0, SRC_ID.indexOf('// 问1054'));
  { const r = await runId(IDOLD, 'oAdmin', { asUid: 'uK' });
    ok(r.me && r.me.role === 'admin', '反证：改前写法下代办库管仍按运维本人取账（实 ' + JSON.stringify(r.me && r.me.role) + '）→ 本判据会红'); }

  // 问1054(e)：留痕——导出记录和通知单「谁生成」带「运维某某代办」；表上制表人仍是被代办人
  const EXP = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/index.js'), 'utf8');
  ok(/_proxyAdmin\s*=\s*String\(_u\.data\[0\]\.name/.test(EXP) && /byLog\s*=\s*_proxyAdmin\s*\?[^;]*运维/.test(EXP), '代办留痕：byLog 带「运维某某代办」');
  ok(!/finishExport\([^;\n]*type, operator/.test(EXP) && /noticeGeneratedBy: byLog/.test(EXP) && !/noticeGeneratedBy: operator/.test(EXP), '代办留痕：导出记录与通知单生成人都走 byLog，没有漏写 operator 的');
  ok(/sheet\w*\([^)]*operator/.test(EXP) && !/sheet\w*\([^)]*byLog/.test(EXP), '制表人仍是被代办人本人，byLog 不进表格');
  // 问1054(f)：库存导出图抬头——代办时取被代办人的单位（proxy 记的 unit），不取运维本人缓存身份；切了账仍按所看的那本账（问1030）
  const SC = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/utils/stockcard.js'), 'utf8');
  const orgSrc = SC.slice(SC.indexOf('function orgOf'), SC.indexOf('function exportStockImage'));
  const mkOrg = (src, proxy, me) => { const m = { exports: {} }; const req = n => n === './proxy.js' ? { get: () => proxy } : n === './user.js' ? { peekMe: () => me } : require(n); return new Function('require', 'ORG', src + '; return orgOf;')(req, { self: '山晋国贸', '集采分公司': '集采分公司', '物资贸易总部': '物资贸易总部' }); };
  const orgNew = mkOrg(orgSrc, { uid: 'uK', unit: '集采分公司' }, { orgUnit: '贸易分公司' });
  ok(orgNew() === '集采分公司', '代办集采库管：抬头取被代办人单位（集采分公司），不是运维本人单位');
  ok(orgNew('物资贸易总部') === '物资贸易总部', '代办时切了账：仍按所看的那本账（问1030）');
  ok(mkOrg(orgSrc, null, { orgUnit: '集采分公司' })() === '集采分公司', '没代办：仍取本人单位');
  const orgOld = mkOrg(orgSrc.replace(/const p = [^;]*; u = u \|\| \(p \? p\.unit : (require\('\.\/user\.js'\)\.peekMe\(\)\.orgUnit)\);/, "u = u || $1;"), { uid: 'uK', unit: '集采分公司' }, { orgUnit: '贸易分公司' });
  ok(orgOld() !== '集采分公司', '反证：抬头取回运维本人单位的写法，代办集采库管时抬头不对 → 本判据会红');
  console.log(bad ? '❌ d7398 有 ' + bad + ' 处不对' : '✅ d7398 全过：导入选贸易分公司不越账、代办导出按被代办人');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ d7398 异常：' + (e && e.stack || e)); process.exit(2); });
