'use strict';
// d757 · 2026-10-04 客户预付台账开关：FLAGS 共七个＝guestView（客户能不能看，章程红线一）＋另外五个待用户定（谁能录入 recorders、员工能不能看 staffView、
// 自动占用 autoOccupy、自动释放 autoRelease、超额拦不拦 blockOverOccupy）＋流水给不给单号 showRefCode（待定第 8 问，10-04 两审后补），默认全关、冻住改不了；
// 默认开关下任何岗位（含运维、公司领导）都写不进；没有对外写入 action；qMyCredit 是读、只在客户白名单、不在闻喜库白名单；现有流程不引用台账写入。
const assert = require('assert'), fs = require('fs'), path = require('path');
const { S, stub, load, as } = require('./load');
const CC = require('../cloudfunctions/api/custcredit.js');
const db = stub.database();
const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
const listOf = name => { const m = new RegExp('\\nconst ' + name + ' = \\[([^\\]]*)\\]').exec(src); return m ? (m[1].match(/'(\w+)'/g) || []).map(x => x.slice(1, -1)) : []; };
// 开关关着：七岗＋客户员工＋未启用调 qMyCredit 全拒，回包和别的被拒动作同形，不带任何台账字段名和字样
async function offRejects() {
  const api = load('cloudfunctions/api/index.js');
  const NOPE = (/\nconst NOPE_MSG = '([^']+)'/.exec(src) || [])[1]; assert(NOPE, '找不到 NOPE_MSG');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  const U = (id, role, x) => Object.assign({ _id: 'FAKE_U_' + id, _openid: 'FAKE_' + id, role, status: 'active', phoneVerified: true, orgUnit: role === 'boss' ? '公司领导' : '物资贸易总部', company: '山西建投物资贸易有限公司' }, x || {});
  S.users = [U('ga', 'guest', { company: 'FAKE_甲公司', companyKey: 'FAKE_甲公司' }), U('gs', 'guest', { company: 'FAKE_甲公司', companyKey: 'FAKE_甲公司', companyRole: 'staff' }),
    U('gp', 'guest', { company: 'FAKE_甲公司', companyKey: 'FAKE_甲公司', status: 'pending' }),
    U('sales', 'sales'), U('boss', 'boss'), U('admin', 'admin'), U('keeper', 'keeper'), U('purchase', 'purchase'), U('wenxi', 'wenxi')];
  S.cust_credit_ledger = [{ _id: 'cc_A1', companyKey: 'FAKE_甲公司', kind: 'deposit', amountFen: 2000000, date: '2026-10-02', refCode: '', reverseOf: '', idemKey: 'FAKE_K', digest: 'FAKE', by: 'FAKE_R', byRole: 'boss', at: new Date() }];
  S.plans = []; S.orders = []; S.requests = []; S.reqResults = []; S.oplogs = []; S.counters = [];
  for (const who of ['ga', 'gs', 'gp', 'sales', 'boss', 'admin', 'keeper', 'purchase', 'wenxi']) {
    // 参照：同一身份调别的被拒动作（查不存在的寄存单，隔离统一句；闻喜库、未启用在入口闸就被拦，参照同样被拦）
    as('FAKE_' + who); const ref = await api.main({ action: 'qCustStockDoc', id: 'FAKE_NO_SUCH' });
    assert(!ref.ok, who + ' 参照动作应被拒：' + JSON.stringify(ref));
    as('FAKE_' + who); const r = await api.main({ action: 'qMyCredit', companyKey: 'FAKE_甲公司' });
    const t = JSON.stringify(r);
    assert(!r.ok, who + ' 开关关着也拿到了：' + t);
    assert.deepStrictEqual(Object.keys(r).sort(), Object.keys(ref).sort(), who + ' 回包形状和别的被拒动作不一样：' + t);
    assert(r.msg === ref.msg || r.msg === NOPE, who + ' 拒绝文案既不是入口闸那句也不是隔离统一句：' + t);
    for (const bad of ['availableFen', 'prepaidFen', 'occupiedFen', 'entries', 'state', 'credit', 'Credit', '额度', '预付', '2000000']) assert(!t.includes(bad), who + ' 回包里出现了 ' + bad + '：' + t);
  }
}
// 演练里开 guestView（模拟章程开了例外），showRefCode 保持默认：客户拿到的流水 refCode 必须是空串，单号一个字都不出去
async function refHidden() {
  const api = load('cloudfunctions/api/index.js');
  const F0 = CC.FLAGS;
  CC.FLAGS = Object.freeze(Object.assign({}, F0, { guestView: true }));
  try {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.__throwOn = null; S.__throwNth = null; S.__missing = [];
    S.users = [{ _id: 'FAKE_U_ga', _openid: 'FAKE_ga', role: 'guest', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部', company: 'FAKE_甲公司', companyKey: 'FAKE_甲公司' }];
    const R = (id, kind, amt, x) => Object.assign({ _id: id, companyKey: 'FAKE_甲公司', kind, amountFen: amt, date: '2026-10-02', refCode: '', reverseOf: '', idemKey: 'FAKE_K' + id, digest: 'FAKE', by: 'FAKE_R', byRole: 'boss', at: new Date() }, x || {});
    S.cust_credit_ledger = [R('cc_1', 'deposit', 100000), R('cc_2', 'occupy', 3000, { refCode: 'FAKEPLAN0918' }), R('cc_3', 'release', 1000, { refCode: 'FAKEPLAN0918' }), R('cc_4', 'reverse', 1000, { reverseOf: 'cc_3', refCode: 'FAKEPLAN0918' })];
    S.plans = []; S.orders = []; S.requests = []; S.reqResults = []; S.oplogs = []; S.counters = [];
    as('FAKE_ga'); const r = await api.main({ action: 'qMyCredit' });
    assert(r.ok && r.data.state === 'ok' && r.data.entries.length === 4, '开了 guestView 应能读到：' + JSON.stringify(r));
    r.data.entries.forEach(e => assert.strictEqual(e.refCode, '', 'showRefCode 关着，流水 refCode 必须是空串：' + JSON.stringify(e)));
    assert(!JSON.stringify(r).includes('FAKEPLAN0918'), '单号不许出现在回包里');
  } finally { CC.FLAGS = F0; }
}
async function main() {
  assert.deepStrictEqual(Array.from(CC.FLAGS.recorders), [], '录入岗位待定：默认空');
  assert.strictEqual(CC.FLAGS.staffView, false); assert.strictEqual(CC.FLAGS.autoOccupy, false); assert.strictEqual(CC.FLAGS.autoRelease, false); assert.strictEqual(CC.FLAGS.blockPrepay, false, 'blockPrepay 默认必须关（上线不开）'); assert.strictEqual(CC.FLAGS.blockOverOccupy, false);
  assert.deepStrictEqual(Object.keys(CC.FLAGS).sort(), ['autoOccupy', 'autoRelease', 'blockOverOccupy', 'blockPrepay', 'guestView', 'recorders', 'showRefCode', 'staffView'], '开关个数和名字要对得上文档（共七个）');
  assert(Object.isFrozen(CC.FLAGS) && Object.isFrozen(CC.FLAGS.recorders), '开关冻住，运行时改不了');
  // 待定第 8 问：流水给不给客户看关联单号，默认不给
  assert.strictEqual(CC.FLAGS.showRefCode, false, 'showRefCode 默认必须是 false（待定第 8 问）');
  assert.throws(() => { 'use strict'; CC.FLAGS.showRefCode = true; }, TypeError, 'showRefCode 冻住'); assert.strictEqual(CC.FLAGS.showRefCode, false);
  // 2026-10-04 审核令：客户可见性章程红线一「预付额度只能公司的看」没开例外之前，客户只读口子也关着
  assert.strictEqual(CC.FLAGS.guestView, false, 'guestView 默认必须是 false（章程红线一）');
  assert.throws(() => { 'use strict'; CC.FLAGS.guestView = true; }, TypeError, 'guestView 冻住，运行时改不了'); assert.strictEqual(CC.FLAGS.guestView, false);
  await offRejects();
  await refHidden();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.__missing = []; S.__throwOn = null; S.cust_credit_ledger = [];
  const readAll = async (c, w) => db.collection(c).where(w).get();
  for (const role of ['admin', 'boss', 'sales', 'keeper', 'purchase', 'guest', 'wenxi']) {
    const r = await CC.append(db, readAll, { role, _openid: 'FAKE_' + role }, { companyKey: 'FAKE_甲公司', kind: 'deposit', amountFen: 100, date: '2026-10-02', idemKey: 'FAKE_K' + role });
    assert(!r.ok && r.code === 'CREDIT_WRITE_OFF', role + ' 默认不能写');
  }
  assert.strictEqual(S.cust_credit_ledger.length, 0);
  // 只有一个读 action；没有写入 action；现有流程没接台账写入
  const acts = (src.match(/case '([A-Za-z]*Credit[A-Za-z]*)'/g) || []).map(x => x.slice(6, -1));
  assert.deepStrictEqual(acts, ['qMyCredit'], '只加了 qMyCredit：' + acts);
  assert(!/CCREDIT\.append/.test(src), 'api 里不许有调台账写入的地方（录入岗位定了再接）');
  assert(listOf('GUEST_ALLOW').includes('qMyCredit') && !listOf('WENXI_ALLOW').includes('qMyCredit'));
  console.log('d757 passed：客户只读开关默认关且冻住（章程红线一）、关着时九类身份调 qMyCredit 全拒且回包与别的被拒动作同形、不带四个台账字段名和额度／预付字样，开着 guestView 时流水单号默认给空串（showRefCode 关且冻住），另外五个待定开关（录入岗位／员工可看／自动占用／自动释放／超额拦截）默认关且冻住、开关共七个对得上、七岗默认都写不进、只加 qMyCredit 一个读动作、api 不调写入、客户白名单有闻喜库没有');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
