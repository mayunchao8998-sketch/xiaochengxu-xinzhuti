// d199 · 2026-09-23 隔离返修（审核 / 隔离审查员）
// ① qPlanDoc / qCustStockDoc：客户、分公司领导——不存在的单号和别人的单号回同一句「无权限或不存在」（拿单号试不出别家有没有）
// ② qWenxiTasks：「已完成」段（done / 锁定 / kconfirm / recheck）只给本账号传过的——按 byOpenid 认人，老数据没有 byOpenid 才按名字
//    （原来只筛 done，D17 之后 kconfirm / recheck 也算已完成，另一个闻喜库账号能看到；同名不同人也能看到）
// 重传申请车号 / 一次只批一辆：见 d198 ⑦
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, extra || {});

(async () => {
  console.log('\n【d199】隔离返修：详情统一话术 + 闻喜库已完成按人');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('g1', 'guest', { company: '甲公司', companyKey: '甲公司' }), U('g2', 'guest', { company: '乙公司', companyKey: '乙公司' }),
    U('bb', 'boss', { orgUnit: '运城分公司' }), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'),
    U('w1', 'wenxi', { name: '承岳库房' }), U('w2', 'wenxi', { name: '承岳库房' }), U('w3', 'wenxi', { name: '二号库房' })];
  S.plans = [{ _id: 'P1', _openid: 'o-g1', status: 'pending', schemeCode: 'JH-1', rows: [], orgUnit: '公司领导' }];
  S.customer_stock_jobs = [{ _id: 'C1', code: 'KC-1', customerOpenid: 'o-g1', direction: 'in', status: 'leader_review', rows: [], truck: '晋A1', logs: [] }];
  S.orders = []; S.counters = []; S.oplogs = []; S.requests = []; S.customer_stock_ledger = [];

  console.log('\n① 详情：不存在 ≡ 别人的');
  for (const [who, label] of [['o-g2', '别家客户'], ['o-bb', '分公司领导']]) {
    const a = await call(who, { action: 'qPlanDoc', id: 'P1' }), b = await call(who, { action: 'qPlanDoc', id: 'NOPE' });
    ok(!a.ok && !b.ok && a.msg === b.msg && a.msg === '无权限或不存在', '★ qPlanDoc · ' + label + '：别人的「' + a.msg + '」＝不存在的「' + b.msg + '」');
    const c = await call(who, { action: 'qCustStockDoc', id: 'C1' }), d = await call(who, { action: 'qCustStockDoc', id: 'NOPE' });
    ok(!c.ok && !d.ok && c.msg === d.msg && c.msg === '无权限或不存在', '★ qCustStockDoc · ' + label + '：别人的「' + c.msg + '」＝不存在的「' + d.msg + '」');
  }
  let r = await call('o-g1', { action: 'qPlanDoc', id: 'P1' });
  ok(r.ok, '本公司客户照常看得到');
  r = await call('o-bt', { action: 'qPlanDoc', id: 'P1' });
  ok(r.ok, '公司领导照常看得到');
  r = await call('o-k', { action: 'qCustStockDoc', id: 'C1' });
  ok(r.ok, '库管照常看得到');

  console.log('\n② 闻喜库「已完成」按人');
  const bill = (by, byOpenid) => Object.assign({ truck: '晋M11111', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], by: by, at: new Date() }, byOpenid ? { byOpenid: byOpenid } : {});
  const O = (id, wxStatus, bills, extra) => Object.assign({ _id: id, code: id, mode: 'out', voided: false, exported: true, exportTime: new Date(), wxStatus: wxStatus,
    truck: '晋M11111', items: [{ spec: 'Φ12×9000', weight: 10, pieces: 5, truck: '晋M11111' }], wenxiBills: bills, logs: [] }, extra || {});
  S.orders = [O('K1', 'kconfirm', [bill('承岳库房', 'o-w1')]), O('R1', 'recheck', [bill('承岳库房', 'o-w1')]), O('D1', 'done', [bill('承岳库房', 'o-w1')]),
    O('L1', 'done', [bill('二号库房')]), O('P0', 'pending', []),
    O('A1', 'kconfirm', [bill('承岳库房', 'o-w1')], { wbConfirmed: false, retakes: [{ truck: '晋M11111', status: 'agreed' }] })];
  S.customer_stock_jobs = [{ _id: 'X1', code: 'KC-X1', direction: 'in', status: 'keeper_confirm', exported: true, exportTime: new Date(), customerOpenid: 'o-g1', company: '甲公司',
    truck: '晋A1', rows: [], wenxiBills: [bill('承岳库房', 'o-w1')], logs: [] }];
  const codes = async who => { const x = await call(who, { action: 'qWenxiTasks' }); return (x.data || []).map(t => t.code).sort().join(','); };
  const w1 = await codes('o-w1'), w2 = await codes('o-w2'), w3 = await codes('o-w3');
  ok(w1 === 'A1,D1,K1,KC-X1,P0,R1', '传的人自己：全看得到（' + w1 + '）');
  ok(w2 === 'A1,P0', '★ 同名不同账号：kconfirm / recheck / done / 客户存货已完成一张都看不到，待上传（含库管同意重拍的）照看（' + w2 + '）');
  ok(w3 === 'A1,L1,P0', '老数据（没有 byOpenid）按名字认（' + w3 + '）');

  as('o-w1');
  await api.main({ action: 'uploadWenxiBill', id: 'cs_X0' });   // 不存在的，只为确认不崩
  S.customer_stock_jobs.push({ _id: 'X2', code: 'KC-X2', direction: 'in', status: 'wenxi_pending', exported: true, exportTime: new Date(), customerOpenid: 'o-g1', company: '甲公司',
    truck: '晋A2', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], logs: [] });
  r = await api.main({ action: 'uploadWenxiBill', id: 'cs_X2', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ16×9000', pieces: 5 }] });
  const b2 = ((S.customer_stock_jobs.find(j => j._id === 'X2') || {}).wenxiBills || [])[0] || {};
  ok(r.ok && b2.byOpenid === 'o-w1', '客户存货上传也记上传人 openid' + (r.ok ? '' : '：' + r.msg));

  console.log('\n③ 1.11 第 8 条：客户存货入口按权限表推');
  const PT = require('../miniprogram/utils/permtable.js');
  ok(PT.entryOk({ role: 'boss', orgUnit: '公司领导' }, 'custstock') && PT.entryOk({ role: 'boss', orgUnit: '' }, 'custstock')
    && PT.entryOk({ role: 'keeper' }, 'custstock') && PT.entryOk({ role: 'admin' }, 'custstock'), '公司领导 / 老领导（没填单位）/ 库管 / 运维：有入口');
  ok(!PT.entryOk({ role: 'boss', orgUnit: '运城分公司' }, 'custstock') && !PT.entryOk({ role: 'sales' }, 'custstock') && !PT.entryOk({ role: 'purchase' }, 'custstock'), '★ 分公司领导 / 业务经理 / 物采：没入口');
  const MJ = require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram/pages/mine/index.js'), 'utf8');
  ok(/canCustStock: [^\n]*permtable\.js'\)\.entryOk\(/.test(MJ), '「我的」页入口取自 permtable.entryOk');

  console.log(bad ? ('\n❌ d199 有 ' + bad + ' 处不对') : '\n✅ d199 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
