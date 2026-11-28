// d450 · V1（第十二轮；Codex E2）同名业务经理——方案 B：在职 / 待审批的业务经理不许同名
// ① 注册同名被拒 ② 批准注册同名被拒 ③ 运维改成业务经理同名被拒 ④ 3519 同名不同人不迁（留日志）⑤ 3519 同一人照迁；每条带反证。
// 2026-09-28 V1 补：⑩ 改姓名（申请、批准）按规范化 key 全量查同名、批准加锁。
// 2026-09-27 V1 补：⑥ 姓名规范化 ⑦ 并发只过一个（锁）⑧ 3519 离职 0/1/2/10/11 条、跨页、读失败 ⑨ qSalesNames 分页取全、读失败报错、查重跨页。
// 读不到同名计数一律不放（CS_DOWN_MSG）。真实流程里「同一人照迁」走不到（离职人手机号先被全表唯一拦下），⑤ 在桩里直接造数据验。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
if (!S.__newGate) S.__newGate = 'on';
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const U = oid => S.users.find(u => u._openid === oid);
const ID = id => S.users.find(u => u._id === id);
const DUP = '已经有同名的业务经理了，请联系运维确认', DOWN = '暂时办不了，请稍后再试', BUSY = '正在处理，稍后再试';
const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async () => ({ errCode: 0 }); } });
} });
// 同名查重读失败：只坏 users 集合带 role:'sales' 的读（2026-09-27 V1 补：查重改成分页 get，钩子从 count 挪到 get）
const Q = Object.getPrototypeOf(stub.database().collection('users').where({}));
const get0 = Q.get;
Q.get = async function () { if (S.__cntFail && this.name === 'users' && this.w && this.w.role === 'sales' && (S.__cntFail === true || S.__cntFail(this.w))) { const e = new Error('database request timeout (d450)'); e.errCode = -501001; throw e; } return get0.call(this); };
const crypto = require('crypto');
const lockId = k => 'salesname_' + crypto.createHash('sha1').update(k).digest('hex').slice(0, 32);
const isRetiredQ = w => JSON.stringify(w.status || '').indexOf('retired') >= 0;
let seq = 0;
async function reg(openid, ev) {
  const phone = '1860000' + String(2000 + (++seq));
  PHONE_MAP['c-' + openid] = phone;
  const bp = await call(openid, { action: 'bindPhone', code: 'c-' + openid });
  return call(openid, Object.assign({ action: 'register', phone: phone, phoneSig: bp.data && bp.data.phoneSig, orgUnit: '贸易分公司' }, ev));
}
const OUNIT = '贸易分公司';
const sales = (id, name, status, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: name, role: 'sales', status: status, phoneVerified: true, phone: '1390000' + String(3000 + id.length * 7 + id.charCodeAt(id.length - 1)), company: '合成公司', orgUnit: OUNIT }, extra || {});

(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'a', _openid: 'o-a', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true, phone: '13900000001' },
    sales('s1', '同名甲', 'active'),
    sales('p1', '同名乙', 'pending'),
    { _id: 'k1', _openid: 'o-k1', name: '同名甲', role: 'keeper', status: 'active', phoneVerified: true, phone: '13900000021', company: '合成公司', orgUnit: OUNIT },
    { _id: 'k2', _openid: 'o-k2', name: '改岗丙', role: 'keeper', status: 'active', phoneVerified: true, phone: '13900000022', company: '合成公司', orgUnit: OUNIT }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.plans = []; S.orders = [];
  console.log('\n【d450】V1 同名业务经理（方案 B）');

  console.log('\n① 注册');
  let r = await reg('o-n1', { role: 'sales', name: '同名甲' });
  ok(!r.ok && r.msg === DUP && !U('o-n1'), '和在职业务经理同名：拒，不建账号');
  r = await reg('o-n2', { role: 'sales', name: '同名乙' });
  ok(!r.ok && r.msg === DUP && !U('o-n2'), '和待审批业务经理同名：拒');
  S.users.push(sales('r1', '离职丁', 'retired'), sales('x1', '驳回戊', 'rejected'));
  r = await reg('o-n3', { role: 'sales', name: '离职丁' });
  ok(r.ok && U('o-n3') && U('o-n3').status === 'pending', '反证：只和离职的同名——放（离职不算在职）');
  r = await reg('o-n4', { role: 'sales', name: '驳回戊' });
  ok(r.ok && U('o-n4'), '反证：只和被驳回的同名——放');
  r = await reg('o-n5', { role: 'keeper', name: '同名甲' });
  ok(r.ok && U('o-n5') && U('o-n5').role === 'keeper', '反证：别的岗位同名不拦（只管业务经理）');
  S.__cntFail = true;
  r = await reg('o-n6', { role: 'sales', name: '全新己' });
  S.__cntFail = false;
  ok(!r.ok && r.msg === DOWN && !U('o-n6'), '同名计数读不到：不放，回「暂时办不了」');
  r = await reg('o-n6', { role: 'sales', name: '全新己' });
  ok(r.ok && U('o-n6'), '反证：读得到、没同名——放');

  console.log('\n② 批准注册');
  S.users.push(sales('p2', '双待庚', 'pending'), sales('p3', '双待庚', 'pending'));
  r = await call('o-a', { action: 'reviewUser', id: 'p2', pass: true });
  ok(!r.ok && r.msg === DUP && ID('p2').status === 'pending', '两个同名待审批：批其中一个被拒，状态不动');
  r = await call('o-a', { action: 'reviewUser', id: 'p3', pass: false, note: '同名重复申请' });
  ok(r.ok && ID('p3').status === 'rejected', '反证：驳回不查同名，照驳');
  r = await call('o-a', { action: 'reviewUser', id: 'p2', pass: true });
  ok(r.ok && ID('p2').status === 'active', '反证：另一个驳掉后再批——过');
  S.users.push(sales('p4', '同名甲', 'pending'));
  r = await call('o-a', { action: 'reviewUser', id: 'p4', pass: true });
  ok(!r.ok && r.msg === DUP && ID('p4').status === 'pending', '注册那一刻还没同名、批的时候已有在职同名：拒');
  S.__cntFail = true;
  r = await call('o-a', { action: 'reviewUser', id: 'p1', pass: true });
  S.__cntFail = false;
  ok(!r.ok && r.msg === DOWN && ID('p1').status === 'pending', '批准时同名计数读不到：不放');
  r = await call('o-a', { action: 'reviewUser', id: 'p1', pass: true });
  ok(r.ok && ID('p1').status === 'active', '反证：读得到、只有本人——批过（排除本人 _id）');

  console.log('\n③ 运维改成业务经理');
  r = await call('o-a', { action: 'setUserRole', id: 'k1', role: 'sales', orgUnit: OUNIT });
  ok(!r.ok && r.msg === DUP && ID('k1').role === 'keeper', '库管「同名甲」改成业务经理：已有在职同名，拒');
  r = await call('o-a', { action: 'setUserRole', id: 'k1', role: 'purchase', orgUnit: OUNIT });
  ok(r.ok && ID('k1').role === 'purchase', '反证：改成别的岗位不拦');
  S.__cntFail = true;
  r = await call('o-a', { action: 'setUserRole', id: 'k2', role: 'sales', orgUnit: OUNIT });
  S.__cntFail = false;
  ok(!r.ok && r.msg === DOWN && ID('k2').role === 'keeper', '改岗时同名计数读不到：不放');
  r = await call('o-a', { action: 'setUserRole', id: 'k2', role: 'sales', orgUnit: OUNIT });
  ok(r.ok && ID('k2').role === 'sales', '反证：没有同名——改成');

  console.log('\n④ 3519 同名不同人：不迁、留日志');
  S.users.push(sales('old1', '回岗辛', 'retired', { phone: '13900000031' }), sales('new1', '回岗辛', 'pending', { phone: '13900000032' }));
  S.orders.push({ _id: 'ord1', salesOpenid: 'o-old1', salesManager: '回岗辛', rev: 1 });
  r = await call('o-a', { action: 'reviewUser', id: 'new1', pass: true });
  ok(r.ok && ID('new1').status === 'active', '手机号对不上：照常批准');
  ok(S.orders.find(o => o._id === 'ord1').salesOpenid === 'o-old1' && !ID('old1').migratedTo, '老单不迁，离职账号不标 migratedTo');
  ok(S.oplogs.some(l => /回岗辛/.test(JSON.stringify(l)) && /没迁，交接走 F10/.test(JSON.stringify(l))), '留一条「没迁，交接走 F10」的日志');
  S.users.push(sales('old2', '回岗壬', 'retired', { phone: '13900000041', orgUnit: '集采分公司' }), sales('new2', '回岗壬', 'pending', { phone: '13900000041' }));
  S.orders.push({ _id: 'ord2', salesOpenid: 'o-old2', salesManager: '回岗壬', rev: 1 });
  r = await call('o-a', { action: 'reviewUser', id: 'new2', pass: true });
  ok(r.ok && S.orders.find(o => o._id === 'ord2').salesOpenid === 'o-old2', '手机号对上、单位对不上：不迁');
  S.users.push(sales('old3', '回岗癸', 'retired', { phone: '13900000051' }), sales('old4', '回岗癸', 'retired', { phone: '13900000051' }), sales('new3', '回岗癸', 'pending', { phone: '13900000051' }));
  S.orders.push({ _id: 'ord3', salesOpenid: 'o-old3', salesManager: '回岗癸', rev: 1 }, { _id: 'ord4', salesOpenid: 'o-old4', salesManager: '回岗癸', rev: 1 });
  r = await call('o-a', { action: 'reviewUser', id: 'new3', pass: true });
  ok(r.ok && S.orders.find(o => o._id === 'ord3').salesOpenid === 'o-old3' && S.orders.find(o => o._id === 'ord4').salesOpenid === 'o-old4', '单位手机号都对上的有两个：一个都不迁');

  console.log('\n⑤ 3519 同一人：照迁（桩里造数据；真实流程先被手机号唯一拦下）');
  S.users.push(sales('old5', '回岗子', 'retired', { phone: '13900000061' }), sales('new5', '回岗子', 'pending', { phone: '13900000061' }));
  S.orders.push({ _id: 'ord5', salesOpenid: 'o-old5', salesManager: '回岗子', rev: 1 }, { _id: 'ord6', salesOpenid: 'o-other', salesManager: '别人', rev: 1 });
  r = await call('o-a', { action: 'reviewUser', id: 'new5', pass: true });
  const o5 = S.orders.find(o => o._id === 'ord5');
  ok(r.ok && o5.salesOpenid === 'o-new5' && o5.salesMigratedFrom === 'o-old5' && ID('old5').migratedTo === 'o-new5', '单位、手机号都对上且只有一个：老单迁到新账号，离职账号标 migratedTo');
  ok(S.orders.find(o => o._id === 'ord6').salesOpenid === 'o-other', '反证：别人的单不动');
  ok(S.oplogs.some(l => /回岗子/.test(JSON.stringify(l)) && /1 张单的 salesOpenid 迁至新账号/.test(JSON.stringify(l))), '留迁移日志');


  console.log('\n⑥ 姓名规范化');
  for (const [nm, lbl] of [['同名 甲', '中间夹空格'], ['同名\u3000甲', '全角空格'], ['同名甲\u200b', '尾巴零宽'], ['\u200d同名甲', '开头零宽连接符']]) {
    const oid = 'o-nm' + (++seq);
    r = await reg(oid, { role: 'sales', name: nm });
    ok(!r.ok && r.msg === DUP && !U(oid), '和在职「同名甲」只差' + lbl + '：算同名，拒');
  }
  r = await reg('o-nm-x', { role: 'sales', name: '同名甲乙' });
  ok(r.ok && U('o-nm-x'), '反证：多一个字的「同名甲乙」——不算同名，放');
  r = await reg('o-nm-s', { role: 'sales', name: '甲\u200b\u200b' });
  ok(!r.ok && r.msg === '请填写真实姓名' && !U('o-nm-s'), '规范化后只剩 1 个字（其余是零宽）：回「请填写真实姓名」');
  r = await reg('o-nm-s2', { role: 'keeper', name: '甲\u200b\u200b' });
  ok(r.ok, '反证：别的岗位不走这道（只管业务经理，原口径不动）');

  console.log('\n⑦ 并发：同名只过一个');
  const pr = await Promise.all([reg('o-c1', { role: 'sales', name: '并发丑' }), reg('o-c2', { role: 'sales', name: '并发丑' })]);
  ok(pr.filter(x => x.ok).length === 1 && pr.filter(x => !x.ok && (x.msg === DUP || x.msg === BUSY)).length === 1 && S.users.filter(u => u.name === '并发丑' && u.role === 'sales').length === 1, '两个同名同时注册：只建一个，另一个回同名或「正在处理」（撞锁时）（' + pr.map(x => x.ok ? 'ok' : x.msg).join(' / ') + '）');
  const pr2 = await Promise.all([reg('o-c3', { role: 'sales', name: '并发寅' }), reg('o-c4', { role: 'sales', name: '并发卯' })]);
  ok(pr2.every(x => x.ok), '反证：不同名同时注册——都过');
  ok(!S.counters.some(c => /^salesname_/.test(c._id)), '锁都放了（counters 里不留 salesname_ 锁）');
  S.users.push(sales('pc1', '并发辰', 'pending'), sales('pc2', '并发辰', 'pending'));
  const pr3 = await Promise.all([call('o-a', { action: 'reviewUser', id: 'pc1', pass: true }), call('o-a', { action: 'reviewUser', id: 'pc2', pass: true })]);
  ok(pr3.every(x => !x.ok && (x.msg === DUP || x.msg === BUSY)) && pr3.some(x => x.msg === DUP) && ID('pc1').status === 'pending' && ID('pc2').status === 'pending', '两个同名待审批同时批：都拦（待审批也算同名；撞锁那个回「正在处理」），不会两个都批过（' + pr3.map(x => x.ok ? 'ok' : x.msg).join(' / ') + '）');
  S.users.push({ _id: 'kc1', _openid: 'o-kc1', name: '并发巳', role: 'keeper', status: 'active', phoneVerified: true, phone: '13900000071', company: '合成公司', orgUnit: OUNIT });
  const pr4 = await Promise.all([reg('o-c5', { role: 'sales', name: '并发巳' }), call('o-a', { action: 'setUserRole', id: 'kc1', role: 'sales', orgUnit: OUNIT })]);
  ok(pr4.filter(x => x.ok).length === 1 && pr4.filter(x => !x.ok && (x.msg === DUP || x.msg === BUSY)).length === 1 && S.users.filter(u => u.role === 'sales' && u.name === '并发巳').length === 1, '注册同名 + 运维把同名库管改成业务经理同时办：只过一个');
  S.users.push({ _id: 'kc2', _openid: 'o-kc2', name: '并发酉', role: 'keeper', status: 'active', phoneVerified: true, phone: '13900000072', company: '合成公司', orgUnit: OUNIT });
  const pr5 = await Promise.all([reg('o-c6', { role: 'sales', name: '并发戌' }), call('o-a', { action: 'setUserRole', id: 'kc2', role: 'sales', orgUnit: OUNIT })]);
  ok(pr5.every(x => x.ok), '反证：注册和改岗不同名同时办——都过');
  S.counters.push({ _id: lockId('锁住午'), kind: 'bindLock', owner: 'zz', t: Date.now() });
  r = await reg('o-l1', { role: 'sales', name: '锁住午' });
  ok(!r.ok && r.msg === BUSY && !U('o-l1'), '同名锁正被别人占着（没过期）、库里没有同名：回「正在处理，稍后再试」，不说同名，不建');
  // 2026-09-28 V1 补：锁被占时不查同名，真有同名也回中性话术；锁放了再办才回同名
  S.users.push({ _id: 'lk7', _openid: 'o-lk7', name: '锁住午', role: 'sales', status: 'active', phoneVerified: true, phone: '13900000077', company: '合成公司', orgUnit: OUNIT });
  r = await reg('o-l1', { role: 'sales', name: '锁住午' });
  ok(!r.ok && r.msg === BUSY && !U('o-l1'), '锁被占、库里真有同名：也回「正在处理，稍后再试」，不建');
  S.counters = S.counters.filter(c => c._id !== lockId('锁住午'));
  r = await reg('o-l1', { role: 'sales', name: '锁住午' });
  ok(!r.ok && r.msg === DUP && !U('o-l1') && !S.counters.some(c => c._id === lockId('锁住午')), '反证：锁放了再办——查到同名，回同名提示，锁已放');
  S.users = S.users.filter(u => u._id !== 'lk7');
  S.counters.push({ _id: lockId('锁住午'), kind: 'bindLock', owner: 'zz', t: Date.now() });
  S.counters.find(c => c._id === lockId('锁住午')).t = Date.now() - 61000;
  r = await reg('o-l1', { role: 'sales', name: '锁住午' });
  ok(r.ok && U('o-l1') && !S.counters.some(c => c._id === lockId('锁住午')), '反证：锁过期（61 秒）——清掉照办，办完放锁');
  S.counters.push({ _id: lockId('锁坏未'), kind: 'bindLock', owner: 'zz', t: Date.now() });
  S.__throwNth = { col: 'counters', doc: true, when: w => w._id === lockId('锁坏未') };
  r = await reg('o-l2', { role: 'sales', name: '锁坏未' });
  S.__throwNth = null;
  S.counters = S.counters.filter(c => c._id !== lockId('锁坏未'));
  const rk = await reg('o-l3', { role: 'keeper', name: '锁坏申' });
  ok(!r.ok && r.msg === DOWN && !U('o-l2'), '锁读不到（占着、回读锁超时）：不放，回「暂时办不了」');
  ok(rk.ok, '反证：别的岗位不加锁，照办');

  console.log('\n⑧ 3519 离职账号：0 / 1 / 2 / 10 / 11 条、跨页、读失败');
  const pad = n => String(n).padStart(3, '0');
  const mig = async (tag, nRet, nNew, extraOld) => {
    const nm = '回岗' + tag, tel = '1350000' + String(4000 + nNew);
    for (let i = 0; i < nRet; i++) S.users.push(sales('ro' + tag + pad(i), (extraOld && extraOld.name) || nm, 'retired', { phone: tel, _id: (extraOld && extraOld.idPre || 'ro') + tag + pad(i) }));
    S.users.push(sales('rn' + tag, nm, 'pending', { phone: tel }));
    const ol = S.oplogs.length;
    const rr = await call('o-a', { action: 'reviewUser', id: 'rn' + tag, pass: true });
    return { r: rr, logs: S.oplogs.slice(ol).map(l => JSON.stringify(l)).join('\n'), oldIds: S.users.filter(u => u.status === 'retired' && u.phone === tel).map(u => u._id) };
  };
  let m = await mig('零', 0, 1);
  ok(m.r.ok && ID('rn零').status === 'active' && !/归属迁移/.test(m.logs), '0 条同名离职：照批，不留迁移日志');
  S.orders.push({ _id: 'om1', salesOpenid: 'o-ro一000', rev: 1 });
  m = await mig('一', 1, 2);
  ok(m.r.ok && S.orders.find(o => o._id === 'om1').salesOpenid === 'o-rn一', '1 条且单位手机号对上：迁');
  m = await mig('二', 2, 3);
  ok(m.r.ok && /同名离职账号 2 个，单位和手机号都对上的 2 个，没迁/.test(m.logs), '2 条都对上：不迁，日志写 2 个');
  m = await mig('十', 10, 4);
  ok(m.r.ok && /同名离职账号 10 个，单位和手机号都对上的 10 个，没迁/.test(m.logs), '10 条：不迁，日志写 10 个');
  m = await mig('拾', 11, 5);
  ok(m.r.ok && /同名离职账号 11 个，单位和手机号都对上的 11 个，没迁/.test(m.logs), '11 条：日志写 11 个（原来 limit(10) 只数到 10）');
  for (let i = 0; i < 120; i++) S.users.push(sales('ra' + pad(i), '离职填充' + pad(i), 'retired', { phone: '1370000' + pad(i) + '1' }));
  S.orders.push({ _id: 'om2', salesOpenid: 'o-ro跨页000', rev: 1 });
  m = await mig('跨页', 1, 6, { idPre: 'zz' });
  ok(ID('zz跨页000') && S.users.filter(u => u.status === 'retired' && u.role === 'sales').map(u => u._id).sort().indexOf('zz跨页000') >= 100, '（前提：命中那条排在第 100 条以后）');
  ok(m.r.ok && S.orders.find(o => o._id === 'om2').salesOpenid === 'o-rn跨页', '离职业务经理超过 100 条、命中在第二页：照迁');
  S.orders.push({ _id: 'om3', salesOpenid: 'o-ro规范000', rev: 1 });
  m = await mig('规范', 1, 7, { name: '回岗 规范' });
  ok(m.r.ok && S.orders.find(o => o._id === 'om3').salesOpenid === 'o-rn规范', '离职账号名字多个空格（规范化后同名）、单位手机号对上：照迁');
  S.orders.push({ _id: 'om4', salesOpenid: 'o-ro读坏000', rev: 1 });
  S.__cntFail = isRetiredQ;
  m = await mig('读坏', 1, 8);
  S.__cntFail = false;
  ok(m.r.ok && ID('rn读坏').status === 'active', '离职账号读不到：批准照常完成');
  ok(S.orders.find(o => o._id === 'om4').salesOpenid === 'o-ro读坏000' && /同名离职账号读不到，没迁，交接走 F10/.test(m.logs), '不迁，留「读不到，没迁，交接走 F10」');

  console.log('\n⑨ qSalesNames 分页取全 / 读失败 / 查重跨页');
  for (let i = 0; i < 130; i++) S.users.push(sales('za' + pad(i), '在职填充' + pad(i), 'active', { phone: '1360000' + pad(i) + '1' }));
  S.users.push(sales('zz同名变体', '同名 甲', 'active', { phone: '13600009991' }));
  r = await call('o-a', { action: 'qSalesNames' });
  const act = S.users.filter(u => u.role === 'sales' && u.status === 'active');
  const keys = new Set(act.map(u => u.name.replace(/\s/g, '')));
  ok(r.ok && act.length > 100 && r.data.length === keys.size && r.data.indexOf('在职填充129') >= 0, '在职业务经理 ' + act.length + ' 个（超过 100）：名单取全（' + (r.data || []).length + ' 个名字），第二页的也在');
  ok(r.ok && r.data.filter(n => n.replace(/\s/g, '') === '同名甲').length === 1, '「同名甲」「同名 甲」规范化后只出一个');
  S.__cntFail = true;
  r = await call('o-a', { action: 'qSalesNames' });
  S.__cntFail = false;
  ok(!r.ok && r.msg === DOWN, '读失败：回「暂时办不了」，不再静默给空名单');
  r = await reg('o-pg1', { role: 'sales', name: '在职填充129' });
  ok(!r.ok && r.msg === DUP && !U('o-pg1'), '查重跨页：同名的在第二页（第 100 条以后）也拦得住');
  r = await reg('o-pg2', { role: 'sales', name: '在职填充130' });
  ok(r.ok, '反证：第二页没有同名——放');

  console.log('\n⑩ 改姓名：业务经理按规范化 key 查同名、落地加锁');
  const NDUP1 = '已经有同名的在职账号了，请联系运维确认', NDUP2 = '已经有同名的在职账号，请驳回并让本人换个写法';
  S.users.push({ _id: 'b1', _openid: 'o-b1', name: '领导甲', role: 'boss', status: 'active', phoneVerified: true, phone: '13900000091', company: '合成公司', orgUnit: OUNIT });
  ['rn1', 'rn2', 'rn3', 'rn4', 'rn5', 'rn6'].forEach((id, i) => S.users.push(sales(id, '改名原' + i, 'active', { phone: '1350000000' + i })));
  S.users.push({ _id: 'rk1', _openid: 'o-rk1', name: '改名库管', role: 'keeper', status: 'active', phoneVerified: true, phone: '13900000092', company: '合成公司', orgUnit: OUNIT });
  const reqOf = oid => S.requests.filter(q => q.kind === 'profile' && q._openid === oid && q.status === 'pending')[0];
  r = await call('o-rn1', { action: 'applyProfile', name: '同名 甲' });
  ok(!r.ok && r.msg === NDUP1 && !reqOf('o-rn1'), '业务经理申请改成「同名 甲」（在职有「同名甲」）：算同名，拒，不建申请');
  r = await call('o-rn1', { action: 'applyProfile', name: '同名甲\u200b' });
  ok(!r.ok && r.msg === NDUP1, '改成尾巴带零宽的「同名甲」：拒');
  r = await call('o-rk1', { action: 'applyProfile', name: '改名 原5' });
  ok(r.ok && reqOf('o-rk1'), '反证：库管改成「改名 原5」（在职业务经理有「改名原5」）不走这道（只管业务经理），照建申请');
  S.__cntFail = true;
  r = await call('o-rn2', { action: 'applyProfile', name: '改名新乙' });
  S.__cntFail = false;
  ok(!r.ok && r.msg === DOWN && !reqOf('o-rn2'), '申请时同名读不到：不放，回「暂时办不了」');
  r = await call('o-rn2', { action: 'applyProfile', name: '改名新乙' });
  ok(r.ok && reqOf('o-rn2'), '反证：读得到、没同名——建申请');
  r = await call('o-b1', { action: 'reviewRequest', id: reqOf('o-rn2')._id, pass: true });
  ok(r.ok && U('o-rn2').name === '改名新乙' && !S.counters.some(c => /^salesname_/.test(c._id)), '反证：批准改名——改成，锁已放');
  r = await call('o-rn3', { action: 'applyProfile', name: '改名新丙' });
  S.users.push(sales('rx1', '改名 新丙', 'active', { phone: '13500000099' }));
  r = await call('o-b1', { action: 'reviewRequest', id: reqOf('o-rn3')._id, pass: true });
  ok(!r.ok && r.msg === NDUP2 && U('o-rn3').name === '改名原2' && reqOf('o-rn3'), '申请后有人用了「改名 新丙」：批准时算同名，拒，姓名不动、申请还在');
  ok(!S.counters.some(c => /^salesname_/.test(c._id)), '拒了也放锁');
  S.users = S.users.filter(u => u._id !== 'rx1');
  S.__cntFail = true;
  r = await call('o-b1', { action: 'reviewRequest', id: reqOf('o-rn3')._id, pass: true });
  S.__cntFail = false;
  ok(!r.ok && r.msg === DOWN && U('o-rn3').name === '改名原2', '批准时同名读不到：不放，姓名不动');
  S.counters.push({ _id: lockId('改名新丙'), kind: 'bindLock', owner: 'zz', t: Date.now() });
  r = await call('o-b1', { action: 'reviewRequest', id: reqOf('o-rn3')._id, pass: true });
  ok(!r.ok && r.msg === BUSY && U('o-rn3').name === '改名原2', '同名锁被占着：回「正在处理，稍后再试」，姓名不动');
  S.counters = S.counters.filter(c => c._id !== lockId('改名新丙'));
  r = await call('o-b1', { action: 'reviewRequest', id: reqOf('o-rn3')._id, pass: true });
  ok(r.ok && U('o-rn3').name === '改名新丙', '反证：锁放了、没同名——批过');
  for (let i = 0; i < 110; i++) S.users.push(sales('zb' + pad(i), '改名填充' + pad(i), 'active', { phone: '1340000' + pad(i) + '1' }));
  r = await call('o-rn4', { action: 'applyProfile', name: '改名填充109' });
  ok(!r.ok && r.msg === NDUP1, '同名在第二页（第 100 条以后）：申请也拦得住');
  r = await call('o-rn4', { action: 'applyProfile', name: '改名并发' });
  const pr6 = await Promise.all([call('o-b1', { action: 'reviewRequest', id: reqOf('o-rn4')._id, pass: true }), reg('o-rc1', { role: 'sales', name: '改名 并发' })]);
  ok(pr6.filter(x => x.ok).length === 1 && S.users.filter(u => u.role === 'sales' && u.status !== 'retired' && String(u.name).replace(/\s/g, '') === '改名并发').length === 1, '批准改名和同名注册同时办：只过一个');
  r = await call('o-rn5', { action: 'applyProfile', name: '改名并发戊' });
  const pr7 = await Promise.all([call('o-b1', { action: 'reviewRequest', id: reqOf('o-rn5')._id, pass: true }), reg('o-rc2', { role: 'sales', name: '改名并发己' })]);
  ok(pr7.every(x => x.ok), '反证：不同名同时办——都过');

  Q.get = get0;
  console.log('\n' + (bad ? '❌ d450 失败 ' + bad + ' 项' : '✅ d450 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
