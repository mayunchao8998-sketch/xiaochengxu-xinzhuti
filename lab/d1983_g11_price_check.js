// d1983 · 2026-10-16 G11 卖低了：问 AI「这单价格合适吗」（ai.assistant 工具 getPriceCheck → api.qPriceCheck）＋审批卡提醒条；比同规格近 30 天均价、比该客户上次价两个口径。
//   样本：近 30 天同规格三笔成交 960／965（他人）、955（该客户上次），加权均价 960；本单 910 → 低均价 50、低上次 45；968 不触发。
const { load, S, as } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', E = '贸易分公司';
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

const asst = require('../cloudfunctions/ai/assistant.js');
const rm = d => ((d.review || {}).remind || []);
const g11 = d => rm(d).find(x => x.id === 'g11') || null;
const OUT = (id, party, date, w, pr, unit) => ({ _id: id, code: id, mode: 'out', date, voided: false, party, totalWeight: w, orgUnit: unit || '物资贸易总部', items: [{ spec: SPEC, weight: w, salePrice: pr }] });
const cl = c => c.map(x => x.l + ':' + x.n).join('|');
const mkEnv = () => ({ apiCall: async data => ({ result: await api.main(data) }) });
const ask = async (who, args, env) => { as(who); return asst.answer(S.users.find(u => u._openid === who), 'priceCheck', args, TODAY, env || mkEnv()); };
(async () => {
  console.log('\n【d1983】G11 卖低了');
  const OS = () => [OUT('X1', '甲公司', ago(10), 10, 960), OUT('X2', '乙公司', ago(8), 10, 965), OUT('X3', '演练客户', ago(3), 10, 955)];
  seed(BASE().concat(OS()), [plan('P1', 'pending', 30, 910, T(10))]);
  let d = await doc('o-b', 'P1'), x = g11(d);
  ok(x && x.title === '售价比近 30 天同规格平均成交价低 50 元/吨' && cl(x.cells) === '本单价:910|近 30 天平均成交价:960|该客户上次:955', '1 审批卡触发：低均价 50、三格 910／960／955（' + (x && cl(x.cells)) + '）');
  ok(x && x.act === '看测算' && x.label === '成交 近 30 天 3 笔', '1b 出处「成交 近 30 天 3 笔」、动作看测算（' + (x && x.label) + '）');
  seed(BASE().concat(OS()), [plan('P1', 'pending', 30, 968, T(10))]);
  ok(!g11(await doc('o-b', 'P1')), '2 968 不触发（低 8 / 低 12，都小于 30）');
  // 问 AI
  seed(BASE().concat(OS()), [plan('P1', 'pending', 30, 910, T(10))]);
  let r = await ask('o-b', { code: 'FA-P1' });
  let pc = r.pricecheck;
  ok(pc && pc.status === 'ok' && pc.strip && cl(pc.cells) === '本单价:910|近 30 天平均成交价:960|该客户上次:955' && /910/.test(r.text) && /低近 30 天|低 50|平均成交价低 50/.test(r.text), '3 问 AI（给计划号）：卡带提醒条、三格、文字有 910 与结论（' + r.text + '）');
  seed(BASE().concat(OS()), [plan('P1', 'pending', 30, 968, T(10))]);
  r = await ask('o-b', { code: 'FA-P1' }); pc = r.pricecheck;
  ok(pc && pc.status === 'ok' && !pc.strip && cl(pc.cells) === '本单价:968|近 30 天平均成交价:960|该客户上次:955' && /价格在近 30 天成交区间内/.test(r.text), '3b 没触发：只有三格、文字「价格在近 30 天成交区间内」');
  seed(BASE().concat(OS()), []);
  r = await ask('o-b', { spec: SPEC, quote: 910, party: '演练客户', tons: 30 }); pc = r.pricecheck;
  ok(pc && pc.status === 'ok' && pc.strip && pc.cells.length === 3, '3c 不给计划号、给 规格＋报价＋客户 也能问');
  // 只比客户上次价
  seed(BASE().concat([OUT('Y1', '甲公司', ago(10), 10, 960), OUT('Y2', '乙公司', ago(8), 10, 960), OUT('Y3', '丙公司', ago(6), 10, 960), OUT('Y4', '演练客户', ago(3), 10, 1000)]), [plan('P1', 'pending', 30, 950, T(10))]);
  x = g11(await doc('o-b', 'P1'));
  ok(x && x.title === '售价比这个客户上次价低 50 元/吨' && cl(x.cells) === '本单价:950|上次价:1,000|差:-50', '4 只比客户上次价低：三格 本单价／上次价／差（' + (x && cl(x.cells)) + '）');
  // 分公司领导
  seed([OUT('E1', '甲公司', ago(10), 10, 960, E), OUT('E2', '乙公司', ago(8), 10, 965, E), OUT('E3', '演练客户', ago(3), 10, 955, E), OUT('H1', '甲公司', ago(5), 10, 700)],
    [plan('P2', 'pending', 30, 910, T(10), { orgUnit: E })]);
  r = await ask('o-be', { code: 'FA-P2' }); pc = r.pricecheck;
  ok(pc && pc.status === 'ok' && cl(pc.cells) === '本单价:910|近 30 天平均成交价:960' && !/955/.test(JSON.stringify(r)), '5 分公司领导：只本单位成交均价 960（总部 700 不掺），没有客户上次价 955（' + (pc && cl(pc.cells)) + '）');
  seed(BASE().concat(OS()), [plan('P1', 'pending', 30, 910, T(10))]);
  r = await ask('o-be', { code: 'FA-P1' });
  ok(r.pricecheck && r.pricecheck.status === 'unavailable' && !/910|960|955/.test(r.text), '5b 分公司领导问别的单位的计划：不给（暂不可算，文字无数）');
  // 岗位
  for (const [who, role] of [['o-s', 'sales'], ['o-k', 'keeper'], ['o-g', 'guest']]) {
    const rr = await ask(who, { code: 'FA-P1' });
    ok(!rr.pricecheck && (rr.refused || /看不了/.test(rr.text)) && asst.toolsFor(role).every(t => t.name !== 'getPriceCheck'), '6 ' + role + '：工具不在清单、直接答也拒');
  }
  ok(asst.toolsFor('boss').some(t => t.name === 'getPriceCheck') && asst.toolsFor('admin').some(t => t.name === 'getPriceCheck'), '6b 公司领导、运维有这个工具');
  // 读失败、没有可比成交
  r = await ask('o-b', { code: 'FA-P1' }, { apiCall: async () => { throw new Error('down'); } });
  ok(r.pricecheck && r.pricecheck.status === 'unavailable' && !/\d{3}/.test(r.text), '7 读失败：暂不可算、不编数');
  seed(BASE(), [plan('P1', 'pending', 30, 910, T(10))]);
  r = await ask('o-b', { code: 'FA-P1' });
  ok(r.pricecheck && r.pricecheck.status === 'unavailable' && !/区间内/.test(r.text), '7b 近 30 天没有可比成交：暂不可算，不说「在区间内」');
  seed(BASE().concat(OS()), [plan('P1', 'pending', 30, 910, T(10))]); as('o-b');
  { const y = g11(await doc('o-b', 'P1')); ok(y && y.cells[0].l === '本单价' && y.cells[0].cls === 'warn' && y.cells.slice(1).every(c => !c.cls), '7c 预览琥珀字：本单价琥珀，其余黑字（实得 ' + JSON.stringify(y && y.cells.map(c => c.cls)) + '）'); }
  // 门槛
  seed(BASE().concat(OS()), [plan('P1', 'pending', 30, 910, T(10))]);
  as('o-b'); await api.main({ action: 'setRemindCfg', patch: { lowPrice: 60 } });
  x = g11(await doc('o-b', 'P1')); r = await ask('o-b', { code: 'FA-P1' });
  ok(!x && r.pricecheck.status === 'ok' && !r.pricecheck.strip && r.pricecheck.cells.length === 3, '8 门槛调到 60：低 50 不再出条，问 AI 仍给三格');
  await api.main({ action: 'setRemindCfg', patch: { lowPrice: 30, off: { lowPrice: true } } });
  ok(!g11(await doc('o-b', 'P1')), '8b 关掉开关不出');
  const fs = require('fs'), path = require('path'); const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  ok(/pricecheck: cardOut \? cardOut\.result\.pricecheck/.test(R('cloudfunctions/ai/index.js')) && /result\.pricecheck\)/.test(R('cloudfunctions/ai/index.js')), '9 ai 主入口把 pricecheck 随答下发');
  ok(/pc: shapePc\(d\.pricecheck\)/.test(R('miniprogram/pages/aiask/index.js')) && /<remind-strip[^>]*items="\{\{item\.pc\.strip\}\}"/.test(R('miniprogram/pages/aiask/index.wxml')) && /"remind-strip"/.test(R('miniprogram/pages/aiask/index.json')), '9b 问 AI 页：触发走提醒条、没触发走三格、组件已注册');
  console.log(bad ? '\n❌ ' + bad + ' 项失败' : '\n✅ d1983 全部通过'); process.exit(bad ? 1 : 0);
})();
