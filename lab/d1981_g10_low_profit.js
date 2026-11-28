// d1981 · 2026-10-16 G10 利润过低：审批卡提醒条（账面毛利／整体毛利每吨，任一低于门槛）；门槛走 aiconfig/CONFIG.remind 配置，领导可改、可关。
//   样本同 d1860：A 40@1000、B 25@900、C 60@1010（加权成本 984.8）；30 吨 @990：账面 −300（−10/吨）、整体 +156（5.2/吨）。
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
(async () => {
  console.log('\n【d1981】G10 利润过低 review.remind');
  seed(BASE(), [plan('P1', 'pending', 30, 990, T(10))]);
  let d = await doc('o-b', 'P1'), x = g10(d);
  ok(x && x.title === '这单每吨毛利低于门槛', '1 触发：标题照预览「这单每吨毛利低于门槛」');
  ok(x && x.cells.map(c => c.l + ':' + c.n).join('|') === '账面毛利:-10|整体毛利:5.2|门槛:30', '1b 三格 账面 -10／整体 5.2／门槛 30（' + (x && x.cells.map(c => c.l + ':' + c.n).join('|')) + '）');
  ok(x && x.act === '看测算' && /先进先出/.test(x.label), '1c 出处与动作：先进先出、看测算');
  ok(x && x.label === '批次 A · 先进先出', '1c2 出处写真实批次号（本单扣到的成本层 A），没有「账面成本层，不是实物批次」说明字（' + (x && x.label) + '）');
  ok(x && x.impactFen === -30000, '1d 合计＝账面毛利 −300 元（' + (x && x.impactFen) + '）');
  seed(BASE(), [plan('P1', 'pending', 50, 900, T(10))]); x = g10(await doc('o-b', 'P1'));
  ok(x && x.label === '批次 A、B · 先进先出', '1c3 跨两层：写两个批次号（' + (x && x.label) + '）');
  seed(BASE(), [plan('P1', 'pending', 30, 990, T(10))]); x = g10(await doc('o-be', 'P1'));
  ok(!x || x.label === '先进先出', '1c4 分公司领导不带批次号（层级信息），只写先进先出');
  seed(BASE(), [plan('P1', 'pending', 30, 1040, T(10))]);
  ok(!g10(await doc('o-b', 'P1')), '2 没触发：1040 元每吨账面 40／整体 55.2，都不低于 30，没有条');
  seed(BASE(), [plan('P1', 'pending', 30, 1020, T(10))]);
  x = g10(await doc('o-b', 'P1'));
  ok(x && x.cells[0].n === '20' && x.cells[1].n === '35.2', '3 任一口径低就出：账面 20 低、整体 35.2 不低 → 出（只一本账低也提醒）');
  seed(BASE(), [plan('P1', 'pending', 30, 1030, T(10))]);
  ok(!g10(await doc('o-b', 'P1')), '3b 边界：账面恰好 30 不算低于（严格小于）');
  seed(BASE(), [plan('P1', 'pending', 30, 990, T(10))]);
  x = g10(await doc('o-be', 'P1'));
  ok(!x || (x.cells.length === 1 && x.cells[0].l === '门槛' && x.impactFen === null), '4 分公司领导：不下发毛利金额（只有门槛格或没条）');
  ok(!(await doc('o-s', 'P1')).review, '4b 业务经理拿不到 review，也就没有提醒条');
  // 门槛可改
  seed(BASE(), [plan('P1', 'pending', 30, 1030, T(10))]);
  let r = await call('o-b', { action: 'setRemindCfg', patch: { lowProfit: 50 } });
  ok(r.ok && r.data.cfg.lowProfit === 50, '5 领导把门槛改成 50 生效');
  x = g10(await doc('o-b', 'P1'));
  ok(x && x.cells[2].n === '50', '5b 同一张单（账面 30）现在触发，门槛格显示 50');
  r = await call('o-b', { action: 'setRemindCfg', patch: { off: { lowProfit: true } } });
  ok(r.ok && !g10(await doc('o-b', 'P1')), '5c 关掉开关后不再出条');
  { const cd = (S.aiconfig || []).find(x => x._id === 'CONFIG') || {};
    ok(cd.remind && cd.remind.g10_lowProfit === 50 && cd.remind.off && cd.remind.off.lowProfit === true, '5d 门槛存 aiconfig/CONFIG.remind，键 g10_lowProfit，开关在 remind.off');
    S.aiconfig = [Object.assign({}, cd, { enabled: true, remind: Object.assign({}, cd.remind, { holdAgeDays: 45 }) })];
    await call('o-b', { action: 'setRemindCfg', patch: { lowProfit: 60 } });
    const c2 = S.aiconfig.find(x => x._id === 'CONFIG');
    ok(c2.enabled === true && c2.remind.holdAgeDays === 45 && c2.remind.g10_lowProfit === 60, '5e 改门槛不清掉 CONFIG 里别的配置与 G15 的键');
    r = await call('o-a', { action: 'qRemindCfg' });
    ok(r.data.rows[5].vals[0].v === 45, '5f 压库一档读 holdAgeDays（与 G15～G20 共用）'); }
  r = await call('o-s', { action: 'setRemindCfg', patch: { lowProfit: 1 } });
  ok(!r.ok, '6 反证：业务经理改不了门槛');
  r = await call('o-be', { action: 'setRemindCfg', patch: { lowProfit: 1 } });
  ok(!r.ok, '6b 反证：分公司领导改不了门槛');
  r = await call('o-b', { action: 'setRemindCfg', patch: { lowProfit: -5 } });
  ok(!r.ok, '6c 反证：非法门槛（负数）不收');
  r = await call('o-a', { action: 'qRemindCfg' });
  ok(r.ok && r.data.rows[0].key === 'lowProfit' && r.data.rows.length === 9 && r.data.rows[5].vals.length === 2, '7 运维读得到配置，行序以利润过低开头');
  const fs = require('fs'), path = require('path'); const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  ok(/"root": "pages\/remindcfg"/.test(R('miniprogram/app.json')), '8 提醒门槛页已注册分包');
  // 问117：提醒门槛收进「设置」面板的「AI 与提醒设置」二级页；条件仍是 canRemindCfg，点击仍去 remindcfg
  // 2026-11-21 清红（问205-65 提醒三处并一页两段）：入口由「toolset 里 goRemindCfg 直跳 remindcfg」改为「提醒」行（remind 或 cfg 任一旗标）→ aimem/remind 页的「规则门槛」段；
  //   判据只更严：我的页入口门、mineTools 的 cfg 旗标、提醒行显隐条件、跳转目标、门槛页读写两个动作都要在，且设置面板不再直跳旧 remindcfg/index
  ok(/wx:if="\{\{[^"]*canRemindCfg[^"]*\}\}" bindtap="goToolSet"/.test(R('miniprogram/pages/mine/index.wxml')) && /cfg: !!f\.canRemindCfg/.test(R('miniprogram/utils/mineTools.js')) && /wx:if="\{\{r\.remind \|\| r\.cfg\}\}" bindtap="goAiRemind"/.test(R('miniprogram/pages/aimem/toolset.wxml')) && /goAiRemind\(\) \{ go\('navigateTo', '\/pages\/aimem\/remind'/.test(R('miniprogram/pages/aimem/toolset.js')) && /call\('qRemindCfg'/.test(R('miniprogram/pages/aimem/remind.js')) && /submitFlow\('setRemindCfg'/.test(R('miniprogram/pages/aimem/remind.js')) && !/remindcfg\/index/.test(R('miniprogram/pages/aimem/toolset.js')), '8b 「我的」设置面板里有提醒门槛入口（经「提醒」行进 aimem/remind 的规则门槛段）');
  ok(/qRemindCfg/.test(R('miniprogram/pages/remindcfg/index.js')) && /setRemindCfg/.test(R('miniprogram/pages/remindcfg/index.js')), '8c 页面读写走服务端两个动作');
  { const w = R('miniprogram/pages/detail/index.wxml').split('\n');
    const iS = w.findIndex(l => /<remind-strip[^>]*plan\.review\.remind/.test(l));
    let iLast = -1; w.forEach((l, i) => { if (i < iS && /class="dfold".*toggleLogs/.test(l)) iLast = i; });
    const iA = w.findIndex((l, i) => i > iS && /<view class="actbar/.test(l));
    ok(iS > 0 && iLast > 0 && iA > iS && iLast < iS && w.slice(iS, iA).filter(l => /<view[^>]*class="d[a-z]*"|<view class="card/.test(l)).length === 0, '9 提醒条在滚动内容最后一块：操作记录之后、驳回／批准底栏之前，中间没有别的内容块'); }
  { const c = R('miniprogram/components/remind-strip/index.wxss');
    ok(/\.rs-n\.neg,\s*\.rs-n\.warn\{\s*color:var\(--warnfg\)/.test(c) && /\.rs-n\{[^}]*color:var\(--sand-12\)/.test(c), '9b 琥珀格（neg/warn）是琥珀色，其余格是深色'); }
  console.log(bad ? '\n❌ ' + bad + ' 项失败' : '\n✅ d1981 全部通过'); process.exit(bad ? 1 : 0);
})();
