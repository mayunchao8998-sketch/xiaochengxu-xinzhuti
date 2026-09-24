// d201 · 2026-09-23 I8【高·隔离】（隔离审查员 iso1 复现）：被移除的客户员工用同一个微信加入别家公司，原公司的单整体跟人搬走
// iso1 整条路径：甲公司员工提了存货 / 计划 → 主账号把他移除 → 同一微信注册加入乙公司。
// 两层都要钉住：
//   止血：actRegister 对 removed / rejected / canceled 账号改公司（或改岗位）且名下有单的 → 拒
//   根治：单据写 companyKey；客户侧按单据的 companyKey 认——旧数据不跟人走、新公司看不到、原公司有权的人照样看得到；
//         老单（没 companyKey）用迁移函数按「提交当时」的公司回填（migrateCompanyKey0923.plan，不按员工现在的公司）
//   通知、AI 也不越权（导出：客户一律不给导，见 export 入口）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ai = load('cloudfunctions/ai/index.js');
const MIG = load('cloudfunctions/migrateCompanyKey0923/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const aiCall = async (who, ev) => { as(who); return ai.main(ev); };
const JIA = '山西甲钢铁有限公司', YI = '山西乙建材有限公司';
const PHONE_MAP = {};
stub.openapi = new Proxy({}, { get(_t, ns) {
  if (ns === 'phonenumber') return { getPhoneNumber: async (arg) => { const p = PHONE_MAP[arg.code]; if (!p) throw new Error('invalid'); return { phoneInfo: { purePhoneNumber: p, countryCode: '86' } }; } };
  return new Proxy({}, { get() { return async (arg) => { (S.__sent = S.__sent || []).push({ api: String(ns), arg: arg }); return { errCode: 0 }; }; } });
} });
async function reg(openid, phone, company, extra) {
  PHONE_MAP['c-' + openid] = phone;
  const bp = await call(openid, { action: 'bindPhone', code: 'c-' + openid });
  return call(openid, Object.assign({ action: 'register', name: '移走的员工', role: 'guest', company: company, phone: phone, phoneSig: bp.data && bp.data.phoneSig }, extra || {}));
}
const G = (id, co, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: 'guest', status: 'active', phoneVerified: true, phone: '1390000' + String(1000 + S.users.length), company: co, companyKey: co }, extra || {});
const codesOf = r => ((r && r.data && (r.data.jobs || r.data)) || []).map(x => x.code || x.schemeCode).filter(Boolean).sort().join(',');

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [];
  S.users.push(G('a1', JIA), G('a2', JIA, { companyRole: 'staff' }), G('b1', YI));
  S.users.push({ _id: 'u-bt', _openid: 'o-bt', name: '公司领导', role: 'boss', orgUnit: '公司领导', status: 'active', phoneVerified: true, phone: '13900009001' },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, phone: '13900009002' },
    { _id: 'u-ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true, phone: '13900009003' });
  S.orders = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.plans = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }]; S.ailogs = []; S.aidaily = [];
}

(async function () {
  console.log('\n【d201】I8 员工换公司：单据不跟人走');

  // ───────── 新数据：走接口提交 ─────────
  seed();
  console.log('\n① 甲公司员工 a2 提存货、提计划（走接口）');
  let r = await call('o-a2', { action: 'submitCustStock', direction: 'in', truck: '晋A80001', driver: '司机', driverPhone: '13800000001', rows: [{ spec: 'Φ16×9000', pieces: 10, weight: 20 }], reqId: 'r-i8-staff-moves-0001' });
  ok(r.ok, '甲员工提入库：' + (r.ok ? r.data.code : r.msg));
  const J = S.customer_stock_jobs[0] || {};
  ok(J.companyKey === JIA, '★ 根治：新建的存货单写上提交时的 companyKey（' + J.companyKey + '）');
  // 走完入账：批准 → 导出 → 闻喜库传 → 库管确认（导出前提的「通知单已生成」直接置上，本演练不测导出函数）
  await call('o-bt', { action: 'reviewCustStock', id: J._id, pass: true });
  Object.assign(S.customer_stock_jobs[0], { noticeGenerated: true, noticeFileID: 'cloud://n' });
  await call('o-k', { action: 'exportCustStock', id: J._id });
  S.users.push({ _id: 'u-w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true, phone: '13900009004' });
  await call('o-w', { action: 'uploadWenxiBill', id: 'cs_' + J._id, bill: ['cloud://b'], stamp: ['cloud://s'], head: ['cloud://h'], tail: ['cloud://t'], pieces: [{ spec: 'Φ16×9000', pieces: 10 }] });
  r = await call('o-k', { action: 'confirmCustStock', id: J._id, zone: 'A1' });
  ok(r.ok && S.customer_stock_ledger.length > 0, '入账（' + (r.ok ? '台账 ' + S.customer_stock_ledger.length + ' 行' : r.msg) + '）');
  ok(S.customer_stock_ledger.length > 0 && S.customer_stock_ledger.every(l => l.companyKey === JIA), '★ 根治：台账行带 companyKey（跟业务单）');
  S.plans.push({ _id: 'P-A2', _openid: 'o-a2', byRole: 'guest', customerName: JIA, schemeCode: 'SH-A2', status: 'customer_submitted', rows: [], totalWeight: 1, createTime: new Date() });

  console.log('\n② 主账号移除 a2 → a2 同一微信注册加入乙公司');
  // 2026-09-24 审核插件（§3.0）：a2 名下那张计划还待确认——先拒；取消后再移除（名下仍有单，I8 那几条照测）
  r = await call('o-a1', { action: 'removeCompanyStaff', id: 'u-a2' });
  ok(!r.ok && /名下还有进行中的单子，先交接再操作/.test(r.msg), '★ a2 名下有在途计划：移除被拒（' + r.msg + '）');
  S.plans.filter(p => p._openid === 'o-a2').forEach(p => { p.status = 'canceled'; });
  r = await call('o-a1', { action: 'removeCompanyStaff', id: 'u-a2' });
  ok(r.ok && S.users.find(u => u._id === 'u-a2').status === 'removed', '甲主账号移除 a2');
  S.plans.filter(p => p._openid === 'o-a2').forEach(p => { p.status = 'customer_submitted'; });   // 下面几条隔离断言要这张单还在「待确认」（造数还原）
  r = await reg('o-a2', '13900001234', YI, { join: true });
  ok(!r.ok && /业务记录/.test(r.msg || ''), '★ 止血：名下有单、要换到别家公司 → 拒（' + (r.ok ? '放行了' : r.msg) + '）');
  ok(S.users.find(u => u._id === 'u-a2').companyKey === JIA, '账号的公司没被改');
  r = await reg('o-a2', '13900001235', JIA, { join: true });
  ok(r.ok || /业务记录/.test(r.msg || '') === false, '回原公司重新申请加入：不被这条拦（' + (r.ok ? '放行' : r.msg) + '）');

  console.log('\n③ 根治：就算账号已经搬到乙公司（止血上线前搬走的），单据也不跟人走');
  const a2 = S.users.find(u => u._id === 'u-a2');
  Object.assign(a2, { company: YI, companyKey: YI, companyRole: 'staff', status: 'active' });   // 模拟老版本已经放行过去
  const coJobs = async who => codesOf(await call(who, { action: 'custStockList' }));
  const jb1 = await coJobs('o-b1'), ja1 = await coJobs('o-a1');
  ok(jb1 === '', '★ 乙公司主账号：看不到甲的存货单（' + (jb1 || '无') + '）');
  ok(ja1 === J.code, '★ 甲公司主账号：自己公司的单照样看得到（' + (ja1 || '无') + '）');
  const bal = async who => { const x = await call(who, { action: 'custStockList' }); return Object.keys((x.data && x.data.balance) || {}).length; };
  ok(await bal('o-b1') === 0 && await bal('o-a1') === 1, '★ 余额：乙 0 个规格、甲 1 个规格（货归甲）');
  r = await call('o-a2', { action: 'submitCustStock', direction: 'out', truck: '晋A80002', driver: '司机', driverPhone: '13800000002', rows: [{ spec: 'Φ16×9000', pieces: 8, weight: 16 }], reqId: 'r-i8-staff-moves-0002' });
  ok(!r.ok, '★ a2（现在乙公司）拿甲的货出库：拦（' + (r.ok ? '建了' : r.msg) + '）');
  r = await call('o-b1', { action: 'qCustStockDoc', id: J._id });
  ok(!r.ok && r.msg === '无权限或不存在', '乙主账号按单号查甲的存货单：「' + r.msg + '」');
  r = await call('o-a1', { action: 'qCustStockDoc', id: J._id });
  ok(r.ok, '甲主账号按单号查：看得到');
  const myPlans = async who => codesOf(await call(who, { action: 'myPlans' }));
  S.plans[0].companyKey = JIA;   // 计划的新建写入在 actSubmitPlan（此处直接给，只测读侧）
  const pb = await myPlans('o-b1'), pa = await myPlans('o-a1');
  ok(pb.indexOf('SH-A2') < 0, '★ 乙公司看不到甲员工提的计划（' + (pb || '无') + '）');
  ok(pa.indexOf('SH-A2') >= 0, '★ 甲公司照样看得到（' + (pa || '无') + '）');
  r = await call('o-b1', { action: 'qPlanDoc', id: 'P-A2' });
  ok(!r.ok, '乙按单号查甲的计划详情：拦（' + (r.ok ? '给了' : r.msg) + '）');
  r = await call('o-b1', { action: 'cancelMyPlan', id: 'P-A2' });
  ok(!r.ok && S.plans[0].status === 'customer_submitted', '乙撤甲的计划：拦');
  r = await aiCall('o-b1', { action: 'approveRisk', planId: 'P-A2' });
  ok(!r.ok, '★ AI：乙拿甲的计划号问风险 → 拦（' + (r.ok ? '给了' : r.msg) + '）');

  console.log('\n④ 通知：甲的单后续状态通知不发给乙');
  S.__sent = [];
  S.customer_stock_jobs.push({ _id: 'J2', code: 'KC-J2', customerOpenid: 'o-a2', customerName: 'a2', company: JIA, companyKey: JIA, direction: 'in', status: 'pending_approval', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], truck: '晋A80003', logs: [], createTime: new Date() });
  await call('o-bt', { action: 'reviewCustStock', id: 'J2', pass: false, note: '车号不对' });
  let to = S.__sent.map(x => x.arg && x.arg.touser).filter(Boolean);
  ok(!to.includes('o-a2') && !to.includes('o-b1') && to.includes('o-a1'), '★ a2 当时在甲提的单被驳回：通知不发给 a2（现在乙公司），改发甲公司主账号（' + (to.join(',') || '无') + '）');
  S.__sent = [];
  Object.assign(S.customer_stock_jobs.find(j => j._id === 'J2'), { status: 'keeper_confirm', exported: true, wenxiBills: [{ truck: '晋A80003', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], by: '闻喜库', at: new Date() }], actualRows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }] });
  await call('o-k', { action: 'confirmCustStock', id: 'J2', zone: 'A2' });
  to = S.__sent.map(x => x.arg && x.arg.touser).filter(Boolean);
  ok(!to.includes('o-a2') && !to.includes('o-b1'), '入账完成通知同样不发给已换公司的人（' + (to.join(',') || '无') + '）');

  // ───────── 老数据：迁移回填 ─────────
  console.log('\n⑤ 老数据（没有 companyKey）：迁移以提交人账号的 companyKey 为主依据，公司名只交叉核对');
  const userOf = {
    'o-a1': { _openid: 'o-a1', role: 'guest', status: 'active', companyKey: JIA },
    'o-c1': { _openid: 'o-c1', role: 'guest', status: 'active', companyKey: '山西丙物流有限公司' },
    'o-mv': { _openid: 'o-mv', role: 'guest', status: 'active', companyKey: YI, removedAt: new Date(), joinTime: new Date() },   // 被移除过又加入别家
    'o-rm': { _openid: 'o-rm', role: 'guest', status: 'removed', companyKey: JIA },
    'o-sales': { _openid: 'o-sales', role: 'sales', status: 'active' }
  };
  const docs = {
    customer_stock_jobs: [{ _id: 'OJ', code: 'KC-OLD', customerOpenid: 'o-a1', company: JIA, createTime: new Date() },
      { _id: 'OJW', code: 'KC-ALIAS', customerOpenid: 'o-a1', company: '山西甲钢铁' },          // 名称写法不同 → 人工
      { _id: 'OJM', code: 'KC-MOVED', customerOpenid: 'o-mv', company: YI },                  // 提交人有移除 / 加入记录 → 人工
      { _id: 'OJR', code: 'KC-RM', customerOpenid: 'o-rm', company: JIA },                    // 提交人已移除 → 人工
      { _id: 'OJN', code: 'KC-NONAME', customerOpenid: 'o-c1', createTime: new Date() }],                              // 没写名称：按账号
    customer_stock_ledger: [{ _id: 'OL', jobId: 'OJ' }, { _id: 'OLM', jobId: 'OJM' }, { _id: 'OL2' }],
    plans: [{ _id: 'OP', _openid: 'o-a1', byRole: 'guest', customerName: JIA, schemeCode: 'SH-OLD', orderIds: ['OO'], createTime: new Date() },
      { _id: 'OS', _openid: 'o-sales', byRole: 'sales', customerName: JIA, schemeCode: 'SH-SALES', orderIds: ['OO2'] }],
    orders: [{ _id: 'OO', code: 'SJTH-OLD', planId: 'OP' }, { _id: 'OO2', code: 'SJTH-SALES', planId: 'OS' }, { _id: 'OO3', code: 'RK-1' }]
  };
  const out = MIG.plan(docs, userOf);
  const fx = {}; out.fixes.forEach(f => { fx[f.col + ':' + f.id] = f.key; });
  ok(fx['customer_stock_jobs:OJ'] === JIA && fx['customer_stock_ledger:OL'] === JIA && fx['plans:OP'] === JIA && fx['orders:OO'] === JIA, '主依据：提交人账号的 companyKey；台账跟业务单、出库单跟客户计划');
  ok(fx['customer_stock_jobs:OJN'] === '山西丙物流有限公司', '单上没写名称：照账号补');
  ok(!fx['customer_stock_jobs:OJW'] && out.rep.manual.customer_stock_jobs.some(x => /KC-ALIAS/.test(x)), '★ 名称写法对不上：不写，进人工清单');
  ok(!fx['customer_stock_jobs:OJM'] && !fx['customer_stock_jobs:OJR'] && !fx['customer_stock_ledger:OLM'], '★ 提交人有移除 / 加入记录、或已移除：不按账号补（连带它的台账），进人工清单');
  ok(!fx['plans:OS'] && !fx['orders:OO2'] && !fx['orders:OO3'] && out.rep.notCustomer.plans.indexOf('SH-SALES') >= 0, '业务经理自己录的计划 / 它出的单 / 入库单：不补，列清单');
  ok(out.rep.summary.length === 4 && out.rep.sample.length <= 5 && /总 \d+，已有 \d+，能补 \d+，人工 \d+/.test(out.rep.summary[0]), 'dry-run 报：每个集合总数 / 能补 / 人工，抽样 ≤ 5 条');
  console.log('    ' + out.rep.summary.join('\n    '));
  const MS = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/migrateCompanyKey0923/index.js'), 'utf8');
  ok(/var apply = key === GO;/.test(MS) && /if \(apply\) \{/.test(MS) && /if \(cloud\.getWXContext\(\)\.OPENID\) return/.test(MS), '迁移默认只读（dry-run），真写要口令；小程序里调不动');
  // 2026-09-24 隔离返修单 8：companyKey 为 null 也算没有（条件里加一路）
  ok(/where\(_\.and\(\[\{ _id: x\.id \}, _\.or\(\[\{ companyKey: _\.exists\(false\) \}, \{ companyKey: '' \}, \{ companyKey: null \}\]\)\]\)\)/.test(MS), '真写是条件写：已有 companyKey 的不覆盖（没有 / 空串 / null 才写）');

  console.log(bad ? ('\n❌ d201 有 ' + bad + ' 处不对') : '\n✅ d201 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
