// d155 · 内部人员注册收尾（2026-09-23 待办 1.5 细则 7）
// 填别的公司被拒（服务端固定本公司）；不选单位被拒；列表外单位被拒；客户不要求单位；闻喜库不变；
// 运维改岗位：改内部四岗必须带单位、改客户必须带公司并查重；27 项三处同一份、提示语统一。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
if (!S.__newGate) S.__newGate = 'on';   // 2026-09-27 第 54 条（审核 09-26 ⑤）：桩没记录默认按关，本演练钉的是开闸行为，显式开（offrun 那一遍已写 'off' 的照关）
const api = load('cloudfunctions/api/index.js');
const OU = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'orgunits.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const U = oid => S.users.find(u => u._openid === oid);
const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });
let seq = 0;
async function reg(openid, ev) {
  const phone = '1860000' + String(1000 + (++seq));
  PHONE_MAP['c-' + openid] = phone;
  const bp = await call(openid, { action: 'bindPhone', code: 'c-' + openid });
  return call(openid, Object.assign({ action: 'register', name: '新人' + seq, phone: phone, phoneSig: bp.data && bp.data.phoneSig }, ev));
}

(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, phone: '13900000001' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, phone: '13900000002', company: OU.INTERNAL_COMPANY, orgUnit: '贸易分公司' },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, phone: '13900000003', company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' },
    { _id: 'g2', _openid: 'o-g2', name: '客户二', role: 'guest', status: 'active', phoneVerified: true, phone: '13900000004', company: '山西甲乙贸易有限公司', companyKey: '山西甲乙贸易有限公司' }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = [];
  console.log('\n【d155】内部人员注册收尾');

  console.log('\n① 注册');
  let r = await reg('o-n1', { role: 'sales', company: '随便一家公司', orgUnit: '贸易分公司' });
  ok(r.ok && U('o-n1').company === OU.INTERNAL_COMPANY && U('o-n1').orgUnit === '贸易分公司', '填别的公司不算数：服务端固定成本公司');
  r = await reg('o-n2', { role: 'keeper' });
  ok(!r.ok && r.msg === OU.ORG_MSG, '不选单位被拒，话术统一：' + r.msg);
  r = await reg('o-n3', { role: 'boss', orgUnit: '不存在的科室' });
  ok(!r.ok && r.msg === OU.ORG_MSG, '领导选列表外的单位被拒（和其他岗位同一张表、同一句话）');
  r = await reg('o-n4', { role: 'boss', orgUnit: '公司领导' });
  ok(r.ok && U('o-n4').orgUnit === '公司领导', '领导选「公司领导」通过');
  r = await reg('o-n5', { role: 'guest', company: '山西新客户贸易有限公司', orgUnit: '贸易分公司' });
  ok(r.ok && U('o-n5').orgUnit === '', '客户不填建投科室、请求里带的单位不采信（2026-10-16 用户令；原 10-03：客户也选单位）');
  r = await call('o-k', { action: 'applyOrgProfile', orgUnit: '瞎填' });
  ok(!r.ok && r.msg === OU.ORG_MSG, '补资料选列表外单位：同一句话');

  console.log('\n② 运维改岗位（审核定）');
  r = await call('o-a', { action: 'setUserRole', id: 'g', role: 'sales' });
  ok(!r.ok && r.msg === OU.ORG_MSG && U('o-g').role === 'guest', '客户改业务经理不带单位：拒');
  r = await call('o-a', { action: 'setUserRole', id: 'g', role: 'sales', orgUnit: '贸易分公司' });
  const g = U('o-g');
  ok(r.ok && g.role === 'sales' && g.company === OU.INTERNAL_COMPANY && g.orgUnit === '贸易分公司' && !g.companyRole, '带单位：改成业务经理，公司固定本公司、单位写上');
  r = await call('o-a', { action: 'setUserRole', id: 'k', role: 'guest', orgUnit: '贸易分公司', _fv: 2 });
  ok(!r.ok && /公司全称/.test(r.msg) && U('o-k').role === 'keeper', '库管改客户不带公司：拒');
  r = await call('o-a', { action: 'setUserRole', id: 'k', role: 'guest', orgUnit: '贸易分公司', company: '山西甲乙贸易有限公司', _fv: 2 });
  ok(!r.ok && /员工身份申请加入/.test(r.msg), '改成客户、公司名撞上已有客户：拒（不能变成第二个主账号）');
  r = await call('o-a', { action: 'setUserRole', id: 'k', role: 'guest', orgUnit: '贸易分公司', company: '山西全新钢材有限公司', _fv: 2 });
  const k = U('o-k');
  ok(r.ok && k.role === 'guest' && k.company === '山西全新钢材有限公司' && k.companyRole === 'owner' && k.orgUnit === '', '2026-10-16 客户不归内部单位：改岗写公司、主账号，单位置空（原 10-03 要求写所属单位）');
  r = await call('o-a', { action: 'setUserRole', id: 'g2', role: 'wenxi' });
  ok(r.ok && U('o-g2').role === 'wenxi', '改成闻喜库：不要求单位和公司（闻喜库不变）');

  console.log('\n③ 27 项同一来源、界面');
  const MP = path.join(__dirname, '..');
  const a = fs.readFileSync(path.join(MP, 'miniprogram/utils/orgunits.js'));
  ok(a.equals(fs.readFileSync(path.join(MP, 'cloudfunctions/api/orgunits.js'))) && a.equals(fs.readFileSync(path.join(MP, 'cloudfunctions/ai/orgunits.js'))), 'utils / api / ai 三份 orgunits.js 逐字一致');
  ok(OU.ORG_UNITS.length === 28 && OU.REG_UNITS.join('|') === '物资贸易总部|贸易分公司|集采分公司|公司领导|建投物贸用户' && OU.ORG_MSG === '请选择所属部门、科室或分公司', '28 项（含并入的物贸用户）、可选 5 项（逐项点名，问1085 起仅留三家分公司；海南山晋归并贸易分公司）、提示语是 C 方案那一句');
  const src = f => fs.readFileSync(path.join(MP, f), 'utf8');
  ok(!/const ORG_UNITS = \[/.test(src('cloudfunctions/api/index.js')) && !/const ORG_UNITS = \[/.test(src('cloudfunctions/ai/index.js')) && !/const ORG_UNITS = \[/.test(src('miniprogram/pages/register/index.js')), '三处都不再手抄列表');
  const w = src('miniprogram/pages/register/index.wxml'), j = src('miniprogram/pages/register/index.js');
  ok(/role: '', internalPick: false/.test(j) && /<block wx:if="\{\{role\}\}">/.test(w), '先选岗位：默认不选，选了才出字段');
  // 期望值改动（口径变，审核 1640 乙）：客户也必选单位，置灰条件从「内部四岗」放宽成「内部四岗或客户」
  ok(/agreed && !\(internalPick && !orgUnit\) \? '' : 'off'/.test(w) && /wx:if="\{\{internalPick && !orgUnit\}\}">\{\{orgMsg\}\}/.test(w), '内部四岗没选单位：按钮置灰 + 按钮下常显一句（客户不在内，2026-10-16）');
  ok(/\{\{internalCompany\}\}<text class="lockmark"> 不可改<\/text>/.test(w), 'K7：内部四岗公司行带「不可改」');
  ok(!/请选择科室或分公司|请选择部门'|请选择所属部门'/.test(w + j), 'K8：旧的两句分岗位提示都没了');

  console.log(bad ? ('\n❌ d155 有 ' + bad + ' 处不对') : '\n✅ d155 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
