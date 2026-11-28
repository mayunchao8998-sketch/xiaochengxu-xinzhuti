// d5910 · 问499 修补二：reqId 先判权限再占——没权限、没启用的调用不得在 reqResults 里留下这个编号的记录。
// 覆盖：api 表驱动的 REQ_PRE_AUTH 全部写口（越权岗＋未启用各一遍）、settle 的 shipImport（未启用、货主没授权、集采强制本单位）；对照：有权限的调用必须留记录。
// 反证：D5910_MUT=1 撤 api 预检；3 撤 settle 货主预检（2 号空缺：settle 未启用账号上游已拦，账号预检只是第二道，撤了也红不了，不充反证）。撤了必须红。末行「结果：…」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D5910_MUT || 0);
const F = { api: path.join(ROOT, 'cloudfunctions/api/index.js'), st: path.join(ROOT, 'cloudfunctions/settle/index.js') };
const BAK = {}; Object.keys(F).forEach(k => { BAK[k] = fs.readFileSync(F[k], 'utf8'); });
process.on('exit', () => { if (MUT) Object.keys(F).forEach(k => fs.writeFileSync(F[k], BAK[k])); });
function swap(k, a, b) { if (BAK[k].indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 40)); process.exit(2); } fs.writeFileSync(F[k], BAK[k].replace(a, b)); }
if (MUT === 1) swap('api', "{ const pm = reqPreAuthMsg(me, action, event); if (pm) return fail(pm); }", '');
if (MUT === 3) swap('st', "if ((await shipOwnerAuth(event)).deny) return { ok: false, msg: '没有这个单位寄存货的导入权限' };", '');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d5910】问499 修补二 reqId 先判权限' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const C = require('./v15chain');
  const { call, seed, S } = C;
  const stub = require('./stubs/wx-server-sdk.js');
  const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
  const recs = () => (S.reqResults || []).length;
  // ── api：表里每个写口 ──
  const src = BAK.api;
  const body = src.slice(src.indexOf('const REQ_PRE_AUTH = {'), src.indexOf('function reqPreAuthMsg'));
  const actions = Array.from(body.matchAll(/^  (\w+): \[/gm)).map(m => m[1]);
  ok(actions.length >= 30, 'REQ_PRE_AUTH 写口数 ' + actions.length);
  seed();
  S.users.push({ _id: 'U_off', _openid: 'FAKE_off', name: 'FAKE_停用', role: 'admin', status: 'removed', phoneVerified: true, phone: '19900000999', company: '山西建投物资贸易有限公司' });
  // 问1081-25：openManual 路由闸放行业务经理（本人经手单），低权角色改用物采；submitCustStock 仍用业务经理
  S.users.push({ _id: 'U_buy5910', _openid: 'FAKE_buy5910', name: 'FAKE_物采', role: 'purchase', status: 'active', phoneVerified: true, phone: '19900000998', company: '山西建投物资贸易有限公司' });
  const LOW = a => a === 'openManual' ? 'FAKE_buy5910' : a === 'submitCustStock' ? 'FAKE_sales' : 'FAKE_guest';
  let leak = [], refused = 0;
  for (const a of actions) {
    for (const who of [LOW(a), 'FAKE_off']) {
      const before = recs();
      const r = await call(who, { action: a, reqId: rid() });
      if (r && r.ok === false) refused++;
      if (recs() !== before) leak.push(a + '/' + who);
    }
  }
  ok(refused === actions.length * 2, '越权岗＋未启用调用全被拒：' + refused + '/' + actions.length * 2);
  ok(!leak.length, 'api 被拒的调用不在 reqResults 留记录' + (leak.length ? '　漏：' + leak.slice(0, 8).join('、') : ''));
  // 对照：有权限的写口照常留记录
  const b0 = recs();
  const r1 = await call('FAKE_admin', { action: 'setWriteOpen', open: true, reqId: rid() });
  ok(recs() > b0, '对照：运维 setWriteOpen 有权限，照常留记录（' + (r1 && (r1.ok ? 'ok' : r1.msg)) + '）');
  // ── settle：shipImport ──
  const settle = require('./load').load('cloudfunctions/settle/index.js');
  const { as } = require('./load');
  const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__addThrowOn = null; S.__missing = []; S.__newGate = 'on'; S.__env = 'cloud-test';
  S.users = [U('off', 'purchase', { orgUnit: '贸易分公司', status: 'removed' }), U('s', 'purchase', { orgUnit: '贸易分公司' }), U('js', 'purchase', { orgUnit: '集采分公司' })];
  S.orders = []; S.oplogs = []; S.switches = []; S.reqResults = [];
  stub.downloadFile = async () => { throw new Error('桩：不读文件'); };
  const sc = (oid, ev) => { as(oid); return settle.main(Object.assign({ action: 'shipImport', fileID: 'cloud://cloud-test.bucket/settle/x.xlsx', _fv: 2, reqId: rid() }, ev)); };
  const cases = [['o-off', {}, '未启用'], ['o-s', { stockOwner: '集采分公司' }, '贸易人员导集采货'], ['o-js', {}, '集采人员不选本单位（自营）'], ['o-js', { stockOwner: '物资贸易总部' }, '集采人员导本部货']];
  for (const [oid, ev, tag] of cases) {
    const b = recs(); const r = await sc(oid, ev);
    ok(r && r.ok === false && recs() === b, 'settle shipImport ' + tag + '：被拒且不留记录（' + (r && r.msg) + '）');
  }
  { const b = recs(); const r = await sc('o-js', { stockOwner: '集采分公司' });
    ok(recs() > b, '对照：集采人员导本单位货过了预检，照常占编号留记录（' + (r && (r.ok ? 'ok' : r.msg)) + '）'); }
  console.log('\n结果：' + (bad ? '❌ 有 ' + bad + ' 处不对（共 ' + n + ' 项）' : '✅ 全部通过（' + n + ' 项）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(1); });
