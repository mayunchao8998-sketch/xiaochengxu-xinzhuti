// d515 · 2026-10-03 审核 1640 乙：已注册人员除闻喜库（和运维）外，全部选所属单位，客户也选
// 2026-10-16 用户令改口径：客户注册不填建投物贸的科室，只写自己单位（① ③ 两节断言按新口径重写，其余照旧）
//   用户令：「已注册人员，除闻喜库外，这版全部让其选择对应分公司。」「客户也选」（运维不选）
//   ① 客户注册：不带单位拒（新前端）、单位不在 27 项里拒、带对放行；旧前端 + 开关开 → 请更新；开关关着旧前端不带单位按老账号收
//   ② 员工（加入已有公司）不自选：抄主账号的单位，请求里带什么都不认；主账号补单位批准后同公司员工一并跟过去
//   ③ 老客户（有公司、没单位）：me 给 needsOrgProfile/orgProfileBlocked，业务接口被锁，只能补单位；
//      全称只读（请求里带别家全称不认）、diffs 只有「所属单位」；不带单位拒；员工不能自己补
//   ④ 老内部账号（含老领导）缺单位 / 单位不在表里：同样锁；运维、闻喜库不锁；员工不因缺单位锁
//   ⑤ 【2026-10-16 追加令改】客户不归任何内部单位：单位领导看不到、批不了客户，只有公司领导、贸易分公司领导全看全批（原：按客户自己选的单位看）；旧文：待审注册、在册人员、补资料申请；公司领导、贸易分公司领导全看；没选单位的老客户只给全看的领导
//   ⑥ docUnit 口径不变（单据仍跟业务经理的单位）
// 反证（子进程改坏再跑）：M1 注册不校验客户单位 → 红；M2 userUnitDoc 客户回空 → 红；M3 orgProfileBlocked 回到只锁新注册 → 红；
//   M4 补资料落地让请求里的全称覆盖 → 红；M5 员工不抄主账号单位 → 红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D515_MUT ? JSON.parse(process.env.D515_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const OU = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'orgunits.js'));
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const E = '集采分公司', TJ = '物资贸易总部', MY = '贸易分公司', IC = OU.INTERNAL_COMPANY;
const NEW = { _fv: 2 }, OLD = { _fv: undefined };
const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });
let seq = 0;
const Uo = oid => S.users.find(u => u._openid === oid);
function seed(gate) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__newGate = undefined; S.switches = [{ _id: 'newGate', open: gate !== 'off' }];
  S.users = [
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, phone: '13900000001' },
    { _id: 'w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true, phone: '13900000002' },
    { _id: 'bT', _openid: 'o-bTop', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, company: IC, orgUnit: '公司领导', phone: '13900000003' },
    // 2026-11-03 问499 全量新红：本演练的贸易分公司领导是「全看全批」档，新口径须有 bookAll 才算全公司
    { _id: 'bM', _openid: 'o-bMy', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, company: IC, orgUnit: MY, bookAll: true, phone: '13900000004' },
    { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, company: IC, orgUnit: E, phone: '13900000005' },
    { _id: 'bJ', _openid: 'o-bJ', name: '天津领导', role: 'boss', status: 'active', phoneVerified: true, company: IC, orgUnit: TJ, phone: '13900000006' },
    // 老账号：缺单位 / 单位不在表里
    { _id: 'oldB', _openid: 'o-oldB', name: '老领导', role: 'boss', status: 'active', phoneVerified: true, company: IC, orgUnit: '', phone: '13900000007' },
    { _id: 'oldK', _openid: 'o-oldK', name: '老库管', role: 'keeper', status: 'active', phoneVerified: true, company: IC, orgUnit: '已撤掉的旧单位', phone: '13900000008' },
    // 老客户：有公司没单位（主账号），员工
    { _id: 'gOld', _openid: 'o-gOld', name: '老客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西老客贸易有限公司', companyKey: '山西老客贸易有限公司', companyRole: 'owner', orgUnit: '', phone: '13900000009' },
    { _id: 'gOldS', _openid: 'o-gOldS', name: '老客户员工', role: 'guest', status: 'active', phoneVerified: true, company: '山西老客贸易有限公司', companyKey: '山西老客贸易有限公司', companyRole: 'staff', orgUnit: '', phone: '13900000010' },
    // 已选单位的客户（电商、天津）
    { _id: 'gE', _openid: 'o-gE', name: '电商客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西电商客有限公司', companyKey: '山西电商客有限公司', companyRole: 'owner', orgUnit: E, phone: '13900000011' },
    { _id: 'gJ', _openid: 'o-gJ', name: '天津客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西天津客有限公司', companyKey: '山西天津客有限公司', companyRole: 'owner', orgUnit: TJ, phone: '13900000012' },
    // 待审的客户：电商、天津、没选单位（旧申请）
    { _id: 'pE', _openid: 'o-pE', name: '待审电商客', role: 'guest', status: 'pending', phoneVerified: true, company: '山西待审电商有限公司', companyKey: '山西待审电商有限公司', companyRole: 'owner', orgUnit: E, phone: '13900000013' },
    { _id: 'pJ', _openid: 'o-pJ', name: '待审天津客', role: 'guest', status: 'pending', phoneVerified: true, company: '山西待审天津有限公司', companyKey: '山西待审天津有限公司', companyRole: 'owner', orgUnit: TJ, phone: '13900000014' },
    { _id: 'pN', _openid: 'o-pN', name: '待审无单位客', role: 'guest', status: 'pending', phoneVerified: true, company: '山西待审无单位有限公司', companyKey: '山西待审无单位有限公司', companyRole: 'owner', orgUnit: '', phone: '13900000015' }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = []; S.prices = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }]; S.ailogs = [];
}

async function main() {
  const api = load('cloudfunctions/api/index.js');
  const call = async (who, ev) => { as(who); return api.main(ev); };
  async function reg(openid, ev, fe) {
    const phone = '1870000' + String(1000 + (++seq));
    PHONE_MAP['c-' + openid] = phone;
    const bp = await call(openid, { action: 'bindPhone', code: 'c-' + openid });
    return call(openid, Object.assign({ action: 'register', name: '新人' + seq, phone: phone, phoneSig: bp.data && bp.data.phoneSig }, ev, fe || NEW));
  }
  const names = r => (r.data || []).map(u => u.name).sort();

  console.log('\n① 客户注册（2026-10-16 用户令：客户不填建投物贸的科室，只写自己单位；服务端不要求、不校验、不采信 orgUnit）');
  seed();
  let r = await reg('o-n1', { role: 'guest', company: '山西新客一号有限公司' });
  ok('a1', r.ok && Uo('o-n1') && Uo('o-n1').orgUnit === '' && Uo('o-n1').companyRole === 'owner', '新前端不带单位：放行，orgUnit 为空（原：拒 ORG_MSG）');
  r = await reg('o-n2', { role: 'guest', company: '山西新客二号有限公司', orgUnit: '不存在的分公司' });
  ok('a2', r.ok && Uo('o-n2') && Uo('o-n2').orgUnit === '', '带列表外单位：不校验、不采信，orgUnit 仍空（原：拒 ORG_MSG）');
  r = await reg('o-n3', { role: 'guest', company: '山西新客三号有限公司', orgUnit: E });
  ok('a3', r.ok && Uo('o-n3') && Uo('o-n3').orgUnit === '' && Uo('o-n3').companyRole === 'owner', '带了合法单位也不采信：orgUnit 空（原：单位落库）');
  r = await reg('o-n4', { role: 'guest', company: '山西新客四号有限公司', orgUnit: '公司领导' });
  ok('a4', r.ok && Uo('o-n4').orgUnit === '', '带「公司领导」也不采信（原：可选公司领导）');
  r = await reg('o-n5', { role: 'guest', company: '山西新客五号有限公司' }, OLD);;
  ok('a5', r.ok && Uo('o-n5') && Uo('o-n5').orgUnit === '', '开关开着 + 旧前端不带单位：放行（原：请更新）');
  seed('off');
  r = await reg('o-n6', { role: 'guest', company: '山西新客六号有限公司' }, OLD);
  ok('a6', r.ok && Uo('o-n6') && Uo('o-n6').orgUnit === '', '开关关着 + 旧前端不带单位：照收');
  r = await reg('o-n7', { role: 'guest', company: '山西新客七号有限公司', orgUnit: '不存在的分公司' }, OLD);
  ok('a7', r.ok && Uo('o-n7').orgUnit === '', '开关关着带了列表外单位：不校验（原：拒）');
  seed();
  r = await reg('o-n8', { role: 'sales', company: '随便' });
  ok('a8', !r.ok && r.msg === OU.ORG_MSG && !Uo('o-n8'), '内部岗位缺单位仍被拒（' + r.msg + '）');
  r = await reg('o-n9', { role: 'keeper', orgUnit: '不存在的分公司' });
  ok('a9', !r.ok && r.msg === OU.ORG_MSG && !Uo('o-n9'), '内部岗位列表外单位仍被拒');

  console.log('\n② 员工不自选');
  seed();
  r = await reg('o-s1', { role: 'guest', company: '山西电商客有限公司', orgUnit: TJ, join: true });
  ok('b1', r.ok && Uo('o-s1') && Uo('o-s1').companyRole === 'staff' && Uo('o-s1').orgUnit === '', '2026-10-16 加入电商客户公司：员工不带单位（原：抄主账号的 ' + E + '），请求里带的天津也不认');
  r = await reg('o-s2', { role: 'guest', company: '山西电商客有限公司', join: true });
  ok('b2', r.ok && Uo('o-s2').orgUnit === '', '员工不带单位也放行，单位为空（原：=' + E + '）');
  r = await reg('o-s3', { role: 'guest', company: '山西老客贸易有限公司', join: true });
  ok('b3', r.ok && Uo('o-s3').companyRole === 'staff' && Uo('o-s3').orgUnit === '', '加入还没定单位的老客户公司：先空（主账号补单位批准后一并跟过去）');
  Uo('o-s3').status = 'active';
  as('o-s3');
  r = await call('o-s3', Object.assign({ action: 'me' }, NEW));
  ok('b4', r.ok && r.data.user.needsOrgProfile === false && r.data.user.orgProfileBlocked === false, '员工不因缺单位提醒 / 锁');
  r = await call('o-s3', Object.assign({ action: 'applyOrgProfile', orgUnit: E }, NEW));
  ok('b5', !r.ok && /跟随公司主账号/.test(r.msg || ''), '员工不能自己补单位：' + (r.msg || ''));

  console.log('\n③ 客户补资料只看公司全称（2026-10-16；原：老客户补单位）');
  seed();
  S.users.push({ _id: 'gNo', _openid: 'o-gNo', name: '无公司客户', role: 'guest', status: 'active', phoneVerified: true, company: '', companyKey: '', companyRole: 'owner', orgUnit: '', phone: '13900000016' });
  r = await call('o-gOld', Object.assign({ action: 'me' }, NEW));
  ok('c1', r.ok && r.data.user.needsOrgProfile === false && r.data.user.orgProfileBlocked === false, '老客户有公司没单位：不提醒、不锁（原：为真）');
  r = await call('o-gOld', Object.assign({ action: 'myPlans' }, NEW));
  ok('c2', !(r && !r.ok && /补全/.test(r.msg || '')), '业务接口不再被补资料拦（' + (r.msg || 'ok') + '）');
  r = await call('o-gOld', Object.assign({ action: 'applyOrgProfile', orgUnit: E }, NEW));
  ok('c3', !r.ok && /无需补全/.test(r.msg || '') && !S.requests.length, '有公司的客户提交补资料：无需补全，不建申请（' + r.msg + '）');
  r = await call('o-gOld', Object.assign({ action: 'applyOrgProfile', company: '别家伪造有限公司', orgUnit: E }, NEW));
  ok('c4', !r.ok && !S.requests.length && Uo('o-gOld').orgUnit === '' && Uo('o-gOld').company === '山西老客贸易有限公司', '带别家全称与单位：同样拒，库里不动');
  r = await call('o-gNo', Object.assign({ action: 'me' }, NEW));
  ok('c5', r.ok && r.data.user.needsOrgProfile === true && r.data.user.orgProfileBlocked === true, '没公司全称的客户：仍提醒、仍锁');
  r = await call('o-gNo', Object.assign({ action: 'applyOrgProfile', company: '山西补全公司有限公司', orgUnit: TJ }, NEW));
  const q1 = S.requests[0];
  ok('c6', r.ok && q1 && q1.changes.fields.company === '山西补全公司有限公司' && q1.changes.fields.orgUnit === undefined && q1.orgUnit === '' && q1.diffs.length === 1 && q1.diffs[0].label === '公司全称', '只补公司全称：请求不带单位，请求里的天津不认，diffs 只有「公司全称」');
  ok('c7', q1 && q1.signers.some(s => s.openid === 'o-bTop') && q1.signers.some(s => s.openid === 'o-bMy') && !q1.signers.some(s => s.openid === 'o-bE') && !q1.signers.some(s => s.openid === 'o-bJ'), '签批人＝公司领导 + 贸易分公司领导，不含电商/天津领导');
  r = await call('o-bE', Object.assign({ action: 'reviewRequest', id: q1._id, pass: true }, NEW));
  ok('c8', !r.ok && !Uo('o-gNo').company, '电商领导批不了：' + (r.msg || ''));
  r = await call('o-bTop', Object.assign({ action: 'reviewRequest', id: q1._id, pass: true }, NEW));
  ok('c9', r.ok && Uo('o-gNo').company === '山西补全公司有限公司' && Uo('o-gNo').companyKey === '山西补全公司有限公司' && !Uo('o-gNo').orgUnit, '公司领导批准：公司全称落库，orgUnit 不写');
  r = await call('o-gNo', Object.assign({ action: 'me' }, NEW));
  ok('c10', r.ok && r.data.user.needsOrgProfile === false && r.data.user.orgProfileBlocked === false, '批准后不再锁');
  S.requests.push({ _id: 'rq-leg', _openid: 'o-gOld', kind: 'profile', type: 'org', userId: 'gOld', status: 'pending', orgUnit: E,
    changes: { fields: { company: '山西老客贸易有限公司', orgUnit: E } }, diffs: [], signers: [{ openid: 'o-bE', name: '电商领导' }], signed: [] });
  r = await call('o-bE', Object.assign({ action: 'reviewRequest', id: 'rq-leg', pass: true }, NEW));
  ok('c11', !r.ok && Uo('o-gOld').orgUnit === '', '老版留下的客户补单位申请：批准拒（请驳回），库里 orgUnit 不被写：' + (r.msg || ''));
  r = await call('o-gOld', Object.assign({ action: 'me' }, NEW));
  ok('c12', r.ok && r.data.user.orgUnit === '' && r.data.user.company === '山西老客贸易有限公司', '老客户记录不变');

  console.log('\n④ 内部账号 / 运维 / 闻喜库');
  seed();
  r = await call('o-oldB', Object.assign({ action: 'me' }, NEW));
  ok('d1', r.ok && r.data.user.orgProfileBlocked === true, '老领导缺单位：锁');
  r = await call('o-oldB', Object.assign({ action: 'pendingUsers' }, NEW));
  ok('d2', !r.ok && /补全/.test(r.msg || ''), '老领导缺单位：不能审批（先去补资料）：' + (r.msg || ''));
  r = await call('o-oldK', Object.assign({ action: 'me' }, NEW));
  ok('d3', r.ok && r.data.user.orgProfileBlocked === true, '老库管单位不在表里：锁');
  r = await call('o-oldK', Object.assign({ action: 'applyOrgProfile', orgUnit: '集采分公司' }, NEW));
  ok('d4', r.ok, '被锁的老库管仍能提交补资料' + (r.ok ? '' : '：' + r.msg));
  r = await call('o-a', Object.assign({ action: 'me' }, NEW));
  ok('d5', r.ok && r.data.user.needsOrgProfile === false && r.data.user.orgProfileBlocked === false, '运维不锁、不提醒');
  r = await call('o-w', Object.assign({ action: 'me' }, NEW));
  ok('d6', r.ok && r.data.user.needsOrgProfile === false && r.data.user.orgProfileBlocked === false, '闻喜库不锁、不提醒');
  r = await call('o-a', Object.assign({ action: 'applyOrgProfile', orgUnit: E }, NEW));
  ok('d7', !r.ok && /无需补全/.test(r.msg || ''), '运维没有补资料入口：' + (r.msg || ''));

  console.log('\n⑤ 单位领导按客户单位看');
  seed();
  r = await call('o-bE', Object.assign({ action: 'pendingUsers' }, NEW));
  ok('e1', r.ok && names(r).length === 0, '2026-10-16 电商领导待审注册看不到任何客户（原：看到待审电商客）：' + names(r).join());
  r = await call('o-bJ', Object.assign({ action: 'pendingUsers' }, NEW));
  ok('e2', r.ok && names(r).length === 0, '2026-10-16 天津领导待审注册看不到任何客户（原：看到待审天津客）：' + names(r).join());
  r = await call('o-bTop', Object.assign({ action: 'pendingUsers' }, NEW));
  ok('e3', r.ok && names(r).length === 3, '公司领导全看（含没选单位的老申请）：' + names(r).join());
  r = await call('o-bMy', Object.assign({ action: 'pendingUsers' }, NEW));
  ok('e4', r.ok && names(r).length === 3, '贸易分公司领导全看：' + names(r).join());
  r = await call('o-bE', Object.assign({ action: 'activeUsers' }, NEW));
  const nE = names(r);
  ok('e5', r.ok && nE.indexOf('电商客户') < 0 && nE.indexOf('天津客户') < 0 && nE.indexOf('老客户') < 0, '2026-10-16 电商领导在册名单：一个客户都没有（原：有电商客户）：' + nE.join());
  r = await call('o-bMy', Object.assign({ action: 'activeUsers' }, NEW));
  ok('e6', r.ok && names(r).indexOf('电商客户') >= 0 && names(r).indexOf('天津客户') >= 0 && names(r).indexOf('老客户') >= 0, '贸易分公司领导在册名单全有');
  r = await call('o-bJ', Object.assign({ action: 'reviewUser', id: 'pE', pass: true }, NEW));
  ok('e7', !r.ok && Uo('o-pE').status === 'pending', '天津领导批不了电商客户的注册：' + (r.msg || ''));
  r = await call('o-bE', Object.assign({ action: 'reviewUser', id: 'pE', pass: true }, NEW));
  ok('e8', !r.ok && Uo('o-pE').status === 'pending', '2026-10-16 电商领导批不了客户注册（原：批得了）：' + (r.msg || ''));
  r = await call('o-bTop', Object.assign({ action: 'reviewUser', id: 'pE', pass: true }, NEW));
  ok('e8b', r.ok && Uo('o-pE').status === 'active', '公司领导批得了客户注册');
  r = await call('o-bE', Object.assign({ action: 'reviewUser', id: 'pN', pass: true }, NEW));
  ok('e9', !r.ok && Uo('o-pN').status === 'pending', '电商领导批不了没选单位的老申请（归全看的领导）：' + (r.msg || ''));
  r = await call('o-bMy', Object.assign({ action: 'reviewUser', id: 'pN', pass: true }, NEW));
  ok('e10', r.ok && Uo('o-pN').status === 'active', '贸易分公司领导批得了');

  console.log('\n⑥ docUnit 口径不变');
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  // 2026-10-17 外部单位寄存：docUnit 前面多了外部货主一支（stockOwner 非空、非公司名、不在 ORG_UNITS／ORG_EVER → 归 stockHost，缺则无归属），内部这半句一字未动；整行原文钉死
  ok('f1', SRC.indexOf("function docUnit(d) { const so = String((d && d.stockOwner) || ''); if (so && so !== OU.INTERNAL_COMPANY && OU.ORG_UNITS.indexOf(so) < 0 && (OU.ORG_EVER || []).indexOf(so) < 0) return String(d.stockHost || '') || '\\u0000无归属'; return (d && d.mode === 'in') ? (so && so !== OU.INTERNAL_COMPANY ? so : TOP_UNIT) : String((d && d.orgUnit) || TOP_UNIT); }") >= 0, 'docUnit 现行原文整句在（单据仍跟业务经理的单位；自营入库归公司领导，寄存入库归货主单位，10-29 Fable 裁 A），只在前面加了外部货主一支');

  console.log(bad ? ('\n❌ d515 有 ' + bad + ' 项不过') : '\n✅ d515 全部通过');
}

if (MUT) { main().then(() => process.exit(bad ? 1 : 0)).catch(e => { console.error(e); process.exit(2); }); }
else main().then(async () => {
  if (bad) process.exit(1);
  console.log('\n反证（子进程）');
  const muts = [
    { id: 'M1', file: 'cloudfunctions/api/index.js', from: "一次性清\n    orgUnit = isWumaoReg ? WUMAO_UNIT : '';", to: "一次性清\n    orgUnit = role === 'guest' ? String(e.orgUnit || '').trim() : '';", expect: ['a3', 'a4'] },
    { id: 'M2', file: 'cloudfunctions/api/index.js', from: "function unitOfUser(u) { return u && INTERNAL_ROLES.indexOf(u.role) >= 0 ?", to: "function unitOfUser(u) { return u && (INTERNAL_ROLES.indexOf(u.role) >= 0 || u.role === 'guest') ?", expect: ['e1', 'e2', 'e8'] },
    { id: 'M3', file: 'cloudfunctions/api/index.js', from: "  if (!u || !needsOrgProfile(u) || sharedKeeper(u)) return false;   // 问1004-50（问1052-19 补编号）\n  if (u.role === 'guest') return !String(u.company", to: "  if (!u || u.orgProfileGate !== true || !needsOrgProfile(u) || sharedKeeper(u)) return false;   // 问1004-50（问1052-19 补编号）\n  if (u.role === 'guest') return !String(u.company", expect: ['d1', 'd3'] },
    { id: 'M4', file: 'cloudfunctions/api/index.js', from: "return !String(u.company || '').trim();   // 2026-10-16 用户令：客户不要所属单位", to: "return !String(u.company || '').trim() || (!isStaff(u) && ORG_UNITS.indexOf(String(u.orgUnit || '')) < 0);   // 2026-10-16 用户令：客户不要所属单位", expect: ['c1'] },
    { id: 'M5', file: 'cloudfunctions/api/index.js', from: "一次性清\n    orgUnit = isWumaoReg ? WUMAO_UNIT : '';", to: "一次性清\n    orgUnit = joinCo ? String(joinCo.orgUnit || '') : '';", expect: ['b1', 'b2'] }
  ];
  let mbad = 0;
  for (const m of muts) {
    const res = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D515_MUT: JSON.stringify(m) }), encoding: 'utf8', timeout: 120000 });
    const out = (res.stdout || '') + (res.stderr || '');
    const reds = (out.match(/❌ ([a-z]\d+)/g) || []).map(x => x.slice(2));
    const hit = m.expect.every(id => reds.indexOf(id) >= 0);
    console.log('  ' + (hit ? '✅' : '❌') + ' ' + m.id + ' 改坏后红了 ' + (reds.join(',') || '（没红）') + '，应含 ' + m.expect.join(','));
    if (!hit) mbad++;
  }
  console.log(mbad ? ('\n❌ d515 反证有 ' + mbad + ' 项没红') : '\n✅ d515 反证全部判红');
  process.exit(mbad ? 1 : 0);
}).catch(e => { console.error(e); process.exit(2); });
