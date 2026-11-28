// -*- coding: utf-8 -*-
// d4011 · 问353（用户令：运维全部功能全部单位全部角色都可使用）＋问348 审核裁 qUnitStock 库管按单位
//   ① 运维 asUid 代办：换成被代办人的身份走原有全部闸（客户、业务经理、物采、库管、领导、闻喜库各岗），代办留痕「运维代办（替谁）」
//   ② 非运维传 asUid 不认；asUid 指向运维／不存在／停用一律拒
//   ③ 运维点名单位看单位成本／周快照；④ 待办切视角认全部岗位（含客户）
//   ⑤ qUnitStock*：集采、本部库管只读本单位寄存（读本部／集采必拒，与不存在同一句）；运维、公司库管照旧
//   反证：逐处撤修→必须有断言变红
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const H = '物资贸易总部', J = '集采分公司', Z = '贸易分公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
let seq = 0; const rid = () => 'rq-d4011-' + String(++seq).padStart(8, '0');
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin', { orgUnit: '公司领导' }), U('g', 'guest', { company: '某客户公司', orgUnit: '' }), U('s', 'sales', { orgUnit: '贸易分公司' }), U('p', 'purchase', { orgUnit: '贸易分公司' }),
    U('kh', 'keeper', { orgUnit: H }), U('kj', 'keeper', { orgUnit: J }), U('kk', 'keeper', { orgUnit: '贸易分公司' }), U('s2', 'sales', { orgUnit: '贸易分公司' }),
    U('w', 'wenxi', { orgUnit: '贸易分公司' }), U('bj', 'boss', { orgUnit: J }), U('bh', 'boss', { orgUnit: H }), U('off', 'sales', { orgUnit: '贸易分公司', status: 'disabled' })];
  S.unit_stock_jobs = [
    { _id: 'jH', code: 'USH1', unit: H, orgUnit: H, direction: 'in', status: 'completed', rows: [], createdBy: 'o-sh', rev: 1 },
    { _id: 'jJ', code: 'USJ1', unit: J, orgUnit: J, direction: 'in', status: 'completed', rows: [], createdBy: 'o-sj', rev: 1 }];
  S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
const js = r => JSON.stringify(r);
async function server(api) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  const call = (who, ev) => { as(who); return api.main(Object.assign({ reqId: rid(), _fv: 2 }, ev)); };
  reset();
  // ① 代办
  let r = await call('o-a', { action: 'qMyCredit' }); ok(!r.ok, '1a 运维直接调客户专属读口：仍是运维身份（拒）');
  // 问418（11-01 用户：「替谁办，不显示客户」）：运维代办不含客户——原 1b／1c「代办客户放行」收严为「代办客户一律拒、拿不到客户数据」
  r = await call('o-a', { action: 'qCompanyStaff', asUid: 'u-g' }); ok(!r.ok && r.msg === '无权限或不存在' && !/某客户公司/.test(js(r)), '1b 运维代办客户查公司成员：拒（' + (r.msg || 'ok') + '）');
  r = await call('o-a', { action: 'custStockLedger' }); const r1c = await call('o-a', { action: 'custStockLedger', asUid: 'u-g' }); ok(!r.ok && r.msg === '无权限或不存在' && !r1c.ok && r1c.msg === '无权限或不存在', '1c 运维代办客户读存货台账：拒（直调＝' + r.msg + '；代办＝' + (r1c.msg || 'ok') + '）');
  r = await call('o-a', { action: 'qTodo', asUid: 'u-s' }); ok(r.ok, '1d 运维代办业务经理取待办：放行');
  r = await call('o-a', { action: 'savePrices', asUid: 'u-p', date: '2026-08-31', spread: 103, list: [{ diameter: 12, category: '螺纹钢', mill: 3175, net: 3550 }] });
  const lg = (S.oplogs || []).filter(x => x.act === '录入指导价')[0];
  ok(r.ok && lg && lg.byRole === 'admin' && /运维代办（替人p）/.test(lg.note) && lg.by === '人a', '1e 代办写动作留痕：谁＝运维、替谁＝被代办人（' + (lg ? lg.by + '／' + lg.note.slice(0, 20) : r.msg) + '）');
  r = await call('o-a', { action: 'qTodo', asUid: 'u-w' }); ok(r.ok || r.msg, '1f 代办闻喜库身份：走闻喜库原闸（' + (r.msg || 'ok') + '）');
  // ② 冒充
  r = await call('o-s', { action: 'qMyCredit', asUid: 'u-g' }); ok(!r.ok, '2a 业务经理传 asUid 冒充客户：不认');
  r = await call('o-s', { action: 'savePrices', asUid: 'u-p', date: '2026-08-31', spread: 103, list: [{ diameter: 12, category: '螺纹钢', mill: 3175, net: 3550 }] }); ok(!r.ok, '2b 业务经理冒充物采录价：拒（' + (r.msg || '') + '）');
  r = await call('o-g', { action: 'qCompanyStaff', asUid: 'u-s' }); ok(!(r.ok && /人s/.test(js(r))), '2c 客户传 asUid：不变成业务经理');
  r = await call('o-a', { action: 'qTodo', asUid: 'u-a' }); ok(!r.ok, '2d asUid 指向运维：拒');
  r = await call('o-a', { action: 'qTodo', asUid: 'u-none' }); ok(!r.ok, '2e asUid 不存在：拒');
  r = await call('o-a', { action: 'qTodo', asUid: 'u-off' }); ok(!r.ok, '2f asUid 停用账号：拒');
  // ③ 单位成本
  r = await call('o-a', { action: 'qUnitWeek', unit: Z }); ok(r.ok, '3a 运维点名单位看周快照：过闸（' + (r.msg || 'ok') + '）');
  r = await call('o-a', { action: 'qUnitCost', unit: Z }); ok(r.ok, '3b 运维点名单位看单位成本：过闸（' + (r.msg || 'ok') + '）');
  r = await call('o-s', { action: 'qUnitWeek', unit: Z }); ok(!r.ok, '3c 业务经理点名单位：仍拒');
  // 裁定1（问353）：有任何岗位能看，运维就必须能看。集采、本部都带钱（问1184-03）：本单位领导能看，运维必须能看
  for (const act of ['qUnitCost', 'qUnitWeek']) {
    const bj = await call('o-bj', { action: act }), aj = await call('o-a', { action: act, unit: J });
    ok(bj.ok === aj.ok && aj.ok, '3d ' + act + ' 集采（问1184-03：集采带钱、不再去钱）：领导能看，运维点名同样能看（' + (bj.msg || 'ok') + '／' + (aj.msg || 'ok') + '）');
    const bh = await call('o-bh', { action: act }), ah = await call('o-a', { action: act, unit: H });
    ok(bh.ok === ah.ok && ah.ok, '3e ' + act + ' 本部：领导能看，运维点名同样能看（领导＝' + (bh.msg || 'ok') + '；运维＝' + (ah.msg || 'ok') + '）');
  }
  // ④ 待办切视角
  for (const role of ['boss', 'keeper', 'purchase', 'sales', 'wenxi', 'guest']) { r = await call('o-a', { action: 'qTodo', as: role }); ok(r.ok && r.data && r.data.role === role, '4 运维待办切视角 ' + role + '：放行且返回的视角岗位＝' + role + '（实得 ' + (r.data && r.data.role) + '）'); }   // 2026-10-31 收严：不只放行，还要认出视角
  r = await call('o-s', { action: 'qTodo', as: 'boss' }); const r0 = await call('o-s', { action: 'qTodo' }); ok(r.ok && js(r.data) === js(r0.data), '4x 业务经理传 as 不认（与不传一致）');
  // ⑤ qUnitStock
  const NOPE = r0 && '';
  const nf = await call('o-kj', { action: 'qUnitStockDoc', id: 'jNOPE' });
  r = await call('o-kj', { action: 'qUnitStockDoc', id: 'jH' }); ok(!r.ok && r.msg === nf.msg, '5a 集采库管读本部单据：拒，与不存在同一句（' + r.msg + '）');
  r = await call('o-kh', { action: 'qUnitStockDoc', id: 'jJ' }); ok(!r.ok && r.msg === nf.msg, '5b 本部库管读集采单据：拒');
  r = await call('o-kj', { action: 'qUnitStockDoc', id: 'jJ' }); ok(r.ok, '5c 集采库管读本单位单据：放行（' + (r.msg || '') + '）');
  r = await call('o-kj', { action: 'qUnitStockBal', unit: H }); ok(!r.ok, '5d 集采库管读本部余额：拒');
  r = await call('o-kh', { action: 'qUnitStockLedger', unit: J }); ok(!r.ok, '5e 本部库管读集采台账：拒');
  r = await call('o-kj', { action: 'qUnitStockJobs', unit: H }); ok(!r.ok, '5f 集采库管按单位列本部单据：拒');
  r = await call('o-kj', { action: 'qUnitStockJobs' }); ok(r.ok && !/USH1/.test(js(r.data)), '5g 集采库管不带单位列单据：不含本部单据');
  r = await call('o-kj', { action: 'qUnitStockDiffs', unit: H }); ok(!r.ok, '5h 集采库管读本部差异：拒');
  r = await call('o-kk', { action: 'qUnitStockDoc', id: 'jH' }); ok(r.ok, '5i 公司主库管照旧读各单位：放行');
  r = await call('o-a', { action: 'qUnitStockDoc', id: 'jH' }); const r2 = await call('o-a', { action: 'qUnitStockBal', unit: J }); ok(r.ok && r2.ok, '5j 运维全单位：放行');
  return res;
}
const API = 'cloudfunctions/api/index.js', USJ = 'cloudfunctions/api/unitstock.js';
(async () => {
  let bad = 0; const pr = x => { console.log((x.c ? '  ✓ ' : '  ✗ ') + x.m); if (!x.c) bad++; };
  (await server(load(API))).forEach(pr);
  const IM = {
    '撤代办换身份': [[API, "me = Object.assign({}, px, { __proxyAdmin: { name: me.name || '运维', openid: me._openid } });", '']],
    '撤只认运维': [[API, "if (me.role === 'admin' && event && event.asUid) {", "if (event && event.asUid) {"]],
    '撤代办留痕': [[API, "note: px ? '运维代办（替' + String((me && me.name) || '') + '）：' + String(note || '') : String(note || '')", "note: String(note || '')"]],
    '撤点名单位': [[API, "if (me && me.role === 'admin' && e && ORG_UNITS.indexOf(String(e.unit || '')) >= 0) return", "if (false) return"]],
    '撤认视角（as 不生效）': [[API, "ADMIN_VIEW_ROLES.indexOf(e.as) >= 0)) ? e.as : (isRealAdmin(me) ? 'admin' : me.role);", "ADMIN_VIEW_ROLES.indexOf(e.as) >= 0)) ? me.role : (isRealAdmin(me) ? 'admin' : me.role);"]],
    '撤视角表含客户': [[API, "return r !== 'admin'; });", "return r !== 'admin' && r !== 'guest'; });"]],
    '撤库管单位闸': [[USJ, "if(me.role==='keeper'){const cu=(me.orgUnit==='集采分公司'||me.orgUnit==='物资贸易总部')?me.orgUnit:'';if(me.orgUnit==='贸易分公司'&&u==='集采分公司'&&!((me.unitStockSubmitUnits||[]).indexOf(u)>=0||(purpose!=='submit'&&(me.unitStockReadUnits||[]).indexOf(u)>=0)))return false;/* 问1004-55：贸易库管不读集采账，同 keeperBookDenied */return !cu||cu===u;}", "if(me.role==='keeper')return true;"]]
  };
  const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  // ⑥ 其余服务端出口逐角色闸静态钉（问353 裁定3）：每处岗位清单／放行条件必须含 admin；反证＝把 admin 从文本里撤掉必红
  const pin = {
    '6a unitstock 每个 role(me,[…]) 清单含 admin': t => (t.match(/role\(me,\[[^\]]*\]\)/g) || []).length >= 10 && (t.match(/role\(me,\[[^\]]*\]\)/g) || []).every(x => /'admin'/.test(x)),
    '6b aitrade ALLOW 每个动作清单含 admin': t => { const b = t.split('const ALLOW = {')[1].split('};')[0]; const ls = b.split('\n').filter(x => /\[/.test(x)); return ls.length >= 6 && ls.every(x => /'admin'/.test(x)); },
    '6c settle 动作闸认 admin': t => /_role !== _need && _role !== 'admin'/.test(t) && /\['purchase', 'sales', 'keeper', 'admin'\]\.indexOf\(_role\) < 0/.test(t),
    '6d export 结算／单位对账／经营报告闸认 admin': t => /type === 'settle' && !\(_role === 'purchase' \|\| _role === 'admin'/.test(t) && /_role === 'admin' && _adminUnit/.test(t) && /_role !== 'boss' && _role !== 'admin'/.test(t)
  };
  const files = { '6a': 'cloudfunctions/api/unitstock.js', '6b': 'cloudfunctions/aitrade/index.js', '6c': 'cloudfunctions/settle/index.js', '6d': 'cloudfunctions/export/index.js' };
  Object.keys(pin).forEach(k => {
    const t = fs.readFileSync(path.join(__dirname, '..', files[k.slice(0, 2)]), 'utf8');
    pr({ c: pin[k](t), m: k });
    pr({ c: !pin[k](t.replace(/'admin'/g, "'adm1n'")), m: '反证 ' + k + ' 撤 admin → 必须变红' });
  });
  for (const k of Object.keys(IM)) {
    const rep = IM[k]; let missing = false;
    rep.forEach(x => { if (src(x[0]).indexOf(x[1]) < 0) { missing = true; pr({ c: false, m: '反证 ' + k + '：锚点找不到' }); } });
    if (missing) continue;
    const f0 = rep.find(x => x[0] === USJ); const full = path.join(__dirname, '..', USJ); const keep = fs.readFileSync(full, 'utf8');
    let m;
    try {
      if (f0) { fs.writeFileSync(full, keep.replace(f0[1], f0[2])); Object.keys(require.cache).forEach(c => { if (/unitstock/.test(c)) delete require.cache[c]; }); }
      m = await server(load(API, { replace: rep.filter(x => x[0] === API).map(x => ({ from: x[1], to: x[2] })) })).catch(e => [{ c: false, m: 'ERR ' + e.message }]);
    } finally { if (f0) { fs.writeFileSync(full, keep); Object.keys(require.cache).forEach(c => { if (/unitstock/.test(c)) delete require.cache[c]; }); } }
    pr({ c: m.some(x => !x.c), m: '反证 ' + k + ' → 必须有断言变红（红 ' + m.filter(x => !x.c).length + ' 条）' });
  }
  console.log(bad ? '\n❌ d4011 有 ' + bad + ' 处不对' : '\n✅ d4011 全部通过'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
