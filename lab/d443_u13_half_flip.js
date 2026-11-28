// d443 · 2026-09-27 U13（第十一轮落实单；Codex X18）：历史多车半翻——tools/halfdone_check.js ⑤ 逐车只读列出
// 桩库造「主记录已受理、只翻了部分车」四张（入库带核实件、出库、出库带异常、有车查不到）＋全翻完的、没提交完的、已撤回的：
// 断言整张逐车列出、翻没翻、责任人、安全停止、人工收尾；汇总和交审核行带 ⑤；不出电话姓名 openid；读错、集合没建进没读出来退出 2；桩库一条没变
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const db = require('wx-server-sdk').database();
const tool = require('../tools/halfdone_check.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const NOW = Date.parse('2026-09-27T04:00:00Z');
const L1 = { spec: 'Φ20×12', pieces: 64, weight: 25.6, lineId: 'x1' };
// sts：每车状态（null = 车查不到）
function apply(id, dir, state, sts) {
  const rid = 'r' + id, ac = 'KH-' + (dir === 'out' ? 'CK' : 'RK') + '-' + id;
  const cars = sts.map((s, i) => ({ seq: i + 1, jobId: 'j' + id + (i + 1), truck: '晋测' + id + (i + 1), vehicleId: 'v' + id + (i + 1) }));
  const m = { _id: 'csa_' + rid, reqId: rid, applyCode: ac, direction: dir, company: A, companyKey: A, customerName: '测客户', openid: 'o-g', carTotal: sts.length, cars: cars, state: state, noticeDone: state === 'accepted', at: new Date(NOW - 86400000) };
  const jobs = [];
  cars.forEach((c, i) => { const s = sts[i]; if (s === null) return;
    const j = { _id: c.jobId, applyId: m._id, applyCode: ac, code: ac + '-' + c.seq, carSeq: c.seq, carTotal: sts.length, vehicleId: c.vehicleId, truck: c.truck, reqId: rid, company: A, companyKey: A,
      customerOpenid: 'o-g', customerName: '测客户', driverPhone: '10000000001', direction: dir, status: s, rows: [Object.assign({}, L1)] };
    if (s === 'exception') j.prevState = 'wenxi_pending';
    jobs.push(j); });
  return { m, jobs };
}
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__missing = []; S.__throwNth = null;
  const all = [
    apply('H1', 'in', 'accepted', ['pending_approval', 'applying', 'applying']),   // 入库，转了核实
    apply('H2', 'out', 'accepted', ['keeper_confirm', 'applying']),               // 出库
    apply('H3', 'out', 'accepted', ['exception', 'applying']),                    // 出库，已翻那车异常
    apply('H4', 'in', 'accepted', ['applying', null]),                            // 有车查不到
    apply('K1', 'in', 'accepted', ['pending_approval', 'keeper_export']),         // 全翻完：不列
    apply('W1', 'in', 'writing', ['applying', 'applying']),                       // 没提交完：归 ①a，不列 ⑤
    apply('V1', 'in', 'voided', ['canceled', 'canceled'])                         // 已撤回：不列
  ];
  S.cust_stock_applies = all.map(x => x.m);
  S.customer_stock_jobs = [].concat.apply([], all.map(x => x.jobs));
  S.reqResults = [{ _id: 'rH1', code: 'verify', atMs: NOW - 3600000 }, { _id: 'rH2', code: 'ok' }];
  S.reqVerify = [{ _id: 'v1', code: 'HX-1', rootReqId: 'rH1', status: 'open' }];
  S.diff_cases = []; S.customer_stock_ledger = [];
}
const half = r => r.p1.half.map(x => x.cells);
const car = (r, code) => half(r).find(c => c[2] === code) || [];
(async () => {
  console.log('\n【d443】U13 历史多车半翻逐车');
  seed();
  const before = JSON.stringify(S);
  const r = await tool.scan(db, { now: NOW, commit: 'test' });
  ok(JSON.stringify(S) === before, '★ 443-1 跑完桩库一条没变（只读）');
  const aps = [...new Set(half(r).map(c => c[0]))].sort().join('、');
  ok(r.p1.halfApplies === 4 && half(r).length === 9 && aps === 'KH-CK-H2、KH-CK-H3、KH-RK-H1、KH-RK-H4', '★ 443-2 半翻 4 张整张逐车 9 行；全翻完、没提交完、已撤回的不列（' + r.p1.halfApplies + ' 张 ' + half(r).length + ' 车：' + aps + '）');
  const h12 = car(r, 'KH-RK-H1-2'), h11 = car(r, 'KH-RK-H1-1');
  ok(h12[7] === '没翻' && /^提交人本人/.test(h12[10]) && /接着提交/.test(h12[12]) && /核实件先别判/.test(h12[12]) && /内部不显示/.test(h12[11]) && !/占客户可用/.test(h12[11]), '★ 443-3 入库没翻的车：提交人本人接着提交；转了核实的核实件先别判；安全停止＝内部不显示');
  ok(h11[7] === '已翻' && h11[10] === '签字人' && /只动本车/.test(h11[11]) && /连带.*兄弟车/.test(h11[12]) && h11[8] === '1 / 3', '★ 443-4 入库已翻的车：签字人照常办（U12 口径），已翻 / 共几车 1 / 3');
  const h22 = car(r, 'KH-CK-H2-2'), h21 = car(r, 'KH-CK-H2-1');
  ok(/照占客户可用/.test(h22[11]) && /出库开关关着时翻不过去/.test(h22[12]) && !/核实件/.test(h22[12]), '★ 443-5 出库没翻的车：照占客户可用、出库开关关着停在这里');
  ok(h21[10] === '库管' && /停止放行/.test(h21[12]), '443-6 出库已翻待库管确认：库管、停止放行');
  const h31 = car(r, 'KH-CK-H3-1');
  ok(h31[6] === 'exception（wenxi_pending）' && /先按异常处理/.test(h31[10]) && /^先按异常处理/.test(h31[12]), '443-7 已翻那车异常：运维先按异常处理');
  const h42 = car(r, 'jH42');
  ok(h42[2] === 'jH42' && h42[7] === '查不到' && /报 Codex/.test(h42[10]) && /不手工补单/.test(h42[12]), '★ 443-8 车查不到：运维报 Codex、不手工补单');
  ok(half(r).filter(c => c[7] === '没翻').length === 5 && half(r).filter(c => c[7] === '没翻').every(c => /提交人不在的：运维报 Codex，不手改库（已受理的不能整张撤回）/.test(c[12])), '★ 443-9 没翻的 5 车都写提交人不在怎么收尾（报 Codex、不手改库、不整张撤回）');
  ok(half(r).every(c => c[10] && c[11] && c[12]), '443-10 每一行都有责任人、安全停止、人工收尾');
  const f5 = r.files['84-5-多车半翻.csv'] || '', sum = r.files['84-汇总.txt'] || '';
  ok(f5.charCodeAt(0) === 0xFEFF && /半翻申请,4 张/.test(f5) && /没翻,5 车/.test(f5) && /没读出来/.test(f5), '443-11 84-5 带 BOM、三段（清单、没读出来、本类汇总）');
  ok(/⑤ 多车半翻,4 张 9 车（没翻 5 车）/.test(sum) && /交审核：84 有差异待处置.*⑤ 4 张 5 车没翻/.test(sum) && r.exit === 3, '★ 443-12 汇总和交审核行带 ⑤，有差异退出 3（' + r.exit + '）');
  ok(/逐车见 84-5/.test(r.files['84-1-多车申请.csv']), '443-13 84-1 的 ①b 等谁办指到 84-5');
  ok(!/10000000001|测客户|o-g/.test(f5), '★ 443-14 84-5 不出电话、姓名、openid');
  // 读错
  seed(); S.__throwOn = { cust_stock_applies: 'timeout (d443)' };
  const xe = await tool.scan(db, { now: NOW });
  S.__throwOn = null;
  ok(xe.exit === 2 && /timeout \(d443\)/.test(xe.files['84-5-多车半翻.csv']) && /交审核：84 作废重跑/.test(xe.files['84-汇总.txt']), '★ 443-15 申请读错：84-5 进没读出来、作废重跑、退出 2');
  seed(); S.__missing = ['cust_stock_applies'];
  const xm = await tool.scan(db, { now: NOW });
  S.__missing = [];
  ok(xm.exit === 2 && /集合不存在,,cust_stock_applies,不具备完整扫描条件/.test(xm.files['84-5-多车半翻.csv']) && !/交审核：84 过/.test(xm.files['84-汇总.txt']), '443-16 申请集合没建：84-5 写不具备完整扫描条件、退出 2');
  const src = fs.readFileSync(path.join(__dirname, '../tools/halfdone_check.js'), 'utf8').replace(/\/\/[^\n]*/g, '');
  ok(!/\.(add|update|set|remove|delete|batch|runTransaction)\s*\(/.test(src), '443-17 源码没有写库调用');
  console.log(bad ? '❌ d443 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d443 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
