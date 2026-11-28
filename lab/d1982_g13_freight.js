// d1982 · 2026-10-16 G13 运费吃利润：我方送货（delivery=ship）运费总额占本单账面毛利 ≥ 门槛（默认 50%）出条；预览样例 毛利 1,500／运费 900／占比 60%／门槛 50%。
const { load, S, as } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', E = '电商分公司';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now());
const ago = d => bj(Date.now() - d * 86400e3);
const IN = (id, code, date, w, pr, x, spec) => Object.assign({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [Object.assign({ spec: spec || SPEC, weight: w, settled: true }, pr ? { costPrice: pr } : {})] }, x || {});
const BASE = () => [IN('A', 'A', ago(30), 40, 1000), IN('B', 'B', ago(20), 25, 900), IN('C', 'C', ago(10), 60, 1010)];
const DUP = () => IN('D', 'A', ago(9), 1, 500, null, 'Φ16×9000');   // 同单号 → 逐单口径
const near = (a, b) => Math.abs(a - b) < 1e-6;
const seedUsers = () => [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'se', _openid: 'o-se', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const plan = (id, status, w, pr, t, x) => {
  const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }];
  return Object.assign({ _id: id, schemeCode: 'FA-' + id, status, _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部',
    customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY, delivery: 'self', payMode: 'credit',
    rows, trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows }], totalWeight: w, logs: [],
    createTime: t === undefined ? new Date(Date.parse('2026-10-15T01:00:00Z') + 0) : t }, x || {});
};
const T = m => new Date(Date.parse('2026-10-15T01:00:00Z') + m * 60000);
const seed = (orders, plans, prices) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = seedUsers(); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans; S.prices = prices || []; S.requests = []; S.counters = []; S.oplogs = [];
};
const doc = async (who, id) => { as(who); const r = await api.main({ action: 'qPlanDoc', id }); return r.ok ? r.data.plan : { err: r.msg }; };
const pl4 = d => (d.review || {}).pl4 || null;
const fen = x => x && [x.fifoGrossFen, x.fundingFen, x.afterFundFen].join();

const rm = d => ((d.review || {}).remind || []);
const g10 = d => rm(d).find(x => x.id === 'g10') || null;
const call = async (who, a) => { as(who); return api.main(a); };
const g13 = d => rm(d).find(x => x.id === 'g13') || null;
const shipPlan = (id, w, pr, fr, x) => plan(id, 'pending', w, pr, T(10), Object.assign({ delivery: 'ship', freight: fr }, x || {}));
(async () => {
  console.log('\n【d1982】G13 运费吃利润');
  seed(BASE(), [shipPlan('P1', 30, 1050, 30)]);
  let d = await doc('o-b', 'P1'), x = g13(d);
  ok(x && x.cells.map(c => c.l + ':' + c.n).join('|') === '本单毛利:1,500|运费:900|占比:60%|门槛:50%', '1 触发：四格 毛利 1,500／运费 900／占比 60%／门槛 50%（' + (x && x.cells.map(c => c.l + ':' + c.n).join('|')) + '）');
  ok(x && x.title === '运费吃掉了这单一半以上的毛利' && x.act === '去原单', '1b 标题与动作照预览');
  ok(x && x.impactFen === 90000 && /吨/.test(x.label), '1c 影响额＝运费总额 900 元、出处写运费单价×吨数（' + (x && x.label) + '）');
  ok(!g10(d), '1d 毛利 50/吨不触发 G10，两条互不串');
  seed(BASE(), [shipPlan('P1', 30, 1050, 20)]);
  ok(!g13(await doc('o-b', 'P1')), '2 没触发：运费 600／毛利 1,500＝40%，低于 50%');
  seed(BASE(), [shipPlan('P1', 30, 1050, 25)]);
  ok(!!g13(await doc('o-b', 'P1')), '2b 边界：恰好 50% 触发（≥）');
  seed(BASE(), [plan('P1', 'pending', 30, 1050, T(10), { delivery: 'self', freight: 30 })]);
  ok(!g13(await doc('o-b', 'P1')), '3 客户自提不出条（运费不是我方的）');
  seed(BASE(), [shipPlan('P1', 30, 1000, 30)]);
  ok(!g13(await doc('o-b', 'P1')), '3b 毛利为 0 不出 G13（亏损或零毛利归 G10／G08）');
  seed(BASE(), [shipPlan('P1', 30, 1050, 30)]);
  x = g13(await doc('o-be', 'P1'));
  ok(!x || (x.cells.length === 1 && x.cells[0].l === '门槛' && x.impactFen === null), '4 分公司领导不下发毛利／运费金额');
  ok(!(await doc('o-s', 'P1')).review, '4b 业务经理拿不到提醒');
  as('o-b'); let r = await api.main({ action: 'setRemindCfg', patch: { freightShare: 70 } });
  ok(r.ok && !g13(await doc('o-b', 'P1')) , '5 领导把门槛调到 70%：60% 不再出条');
  r = await api.main({ action: 'setRemindCfg', patch: { freightShare: 40 } });
  x = g13(await doc('o-b', 'P1'));
  ok(x && x.title === '运费占这单毛利 40% 以上' && x.cells[3].n === '40%', '5b 调到 40%：标题随门槛、门槛格 40%');
  ok(x && x.cells[1].l === '运费' && x.cells[1].cls === 'warn' && x.cells[2].l === '占比' && x.cells[2].cls === 'neg' && !x.cells[0].cls && !x.cells[3].cls, '5d 预览琥珀字：运费、占比琥珀，本单毛利、门槛黑字（实得 ' + JSON.stringify(x && x.cells.map(c => c.cls)) + '）');
  { const fs = require('fs'), path = require('path'), R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), wx = R('miniprogram/pages/detail/index.wxml');
    ok(/items="\{\{plan\.review\.remind\}\}" lite="\{\{lite\}\}" bind:act="onRemindAct"/.test(wx) && x.act === '去原单', '5e 计划详情的提醒条不隐藏「去原单」，G13 卡带按钮（预览画了）'); }
  r = await api.main({ action: 'setRemindCfg', patch: { off: { freightShare: true } } });
  ok(!g13(await doc('o-b', 'P1')), '5c 关掉开关不出');
  console.log(bad ? '\n❌ ' + bad + ' 项失败' : '\n✅ d1982 全部通过'); process.exit(bad ? 1 : 0);
})();
