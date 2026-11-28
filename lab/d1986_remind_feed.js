// d1986 · 2026-10-16 G10～G14 主动提醒（api qRemind，AI 问答首屏位置）：按金额影响大的在前、每天最多 3 条（与站外推送已推条数共数）、22 点到次日 7 点不出；
// 只给公司领导／运维；单位领导不含 G12、不给金额；业务经理／库管／客户拒；每条带出处和一个按钮；没有触发时 items 为空（不编）。

const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', E = '电商分公司';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
let rq = 0;
const call = async (who, a) => { as(who); return api.main(Object.assign({ reqId: 'g08lab-req-' + String(++rq).padStart(6, '0') }, a)); };
const IN = (id, code, date, w, pr, x) => Object.assign({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] }, x || {});
const OUT = (id, x) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', wbConfirmed: true, date: ago(1), voided: false, salesOpenid: 'o-s', salesManager: '业务甲', party: '客户甲', orgUnit: '物资贸易总部', channel: 'external', payStatus: 'unpaid',
  totalWeight: 10, totalPieces: 4, totalSale: 11000, items: [{ spec: SPEC, weight: 10, pieces: 4, salePrice: 1100, saleAmount: 11000 }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', settleStatus: 'none', logs: [], createTime: new Date() }, x || {});
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 's2', _openid: 'o-s2', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const seed = (orders, plans) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans || []; S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
};
const BASE = () => [IN('A', 'A', ago(30), 80, 800)];

const fs = require('fs');
const OUTP = (id, w, x) => OUT(id, Object.assign({ totalWeight: w, totalSale: w * 910, items: [{ spec: SPEC, weight: w, pieces: 4, salePrice: 910, saleAmount: w * 910 }], saleSettleStatus: 'settled' }, x || {}));
const SD = (out, set) => ({ outT: out, setT: set, price: 910 });
const base = () => BASE().concat([OUTP('S1', 30, { scaleDiff: SD(30, 29.4) }), OUTP('S2', 30, { scaleDiff: SD(30, 28) }), OUTP('S3', 20, { scaleDiff: SD(20, 19) }), OUTP('S4', 10, { scaleDiff: SD(10, 9.5) })]);
const at = (iso) => { const t = Date.parse(iso); Date.now = () => t; };
const RN = Date.now;
(async () => {
  console.log('\n【d1986】主动提醒 qRemind');
  at('2026-10-16T02:00:00Z');   // 北京 10:00
  seed(base()); let r = await call('o-b', { action: 'qRemind' });
  const its = r.ok ? r.data.items : [];
  ok(r.ok && its.length === 3 && r.data.more === 1 && !r.data.quiet, '1 公司领导 10:00：4 条里只出 3 条、另有 1 条（实得 ' + JSON.stringify(r.ok ? [its.length, r.data.more] : r.msg) + '）');
  ok(its.map(x => x.key).join() === 'g14:S2,g14:S3,g14:S1', '1b 按少收金额从大到小（实得 ' + its.map(x => x.key).join() + '）');
  ok(its.every(x => x.label && x.act && x.cells && x.cells.length), '1c 每条有出处、按钮、数格');
  ok(its.every(x => /^出库单 CK-S\d 对照结算单$/.test(x.label)), '1d 磅差条出处带出库单号（' + its.map(x => x.label).join() + '）');
  seed(base()); await call('o-b', { action: 'qRemind' });
  S.ai_trade_outbox = [{ _id: 'o1', userId: 'b', kind: 'notify', sentDay: '2026-10-16' }, { _id: 'o2', userId: 'b', kind: 'notify', sentDay: '2026-10-16' }];
  r = await call('o-b', { action: 'qRemind' });
  ok(r.ok && r.data.items.length === 1 && r.data.sentToday === 2, '2 站外已推 2 条：这里只剩 1 条（共用每天 3 条；实得 ' + JSON.stringify(r.ok ? [r.data.items.length, r.data.sentToday] : r.msg) + '）');
  S.ai_trade_outbox = [{ _id: 'o3', userId: 'b', kind: 'notify', sentDay: '2026-10-15' }];
  r = await call('o-b', { action: 'qRemind' }); ok(r.ok && r.data.items.length === 3, '2b 昨天推过的不占今天');
  at('2026-10-15T15:30:00Z');   // 北京 23:30
  r = await call('o-b', { action: 'qRemind' }); ok(r.ok && r.data.quiet === true && r.data.items.length === 0, '3 23:30 免打扰：一条不出');
  at('2026-10-15T22:59:00Z');   // 北京 06:59
  r = await call('o-b', { action: 'qRemind' }); ok(r.ok && r.data.quiet === true, '3b 06:59 仍免打扰');
  at('2026-10-15T23:00:00Z');   // 北京 07:00
  r = await call('o-b', { action: 'qRemind' }); ok(r.ok && !r.data.quiet, '3c 07:00 放开');
  at('2026-10-16T02:00:00Z');
  for (const o of ['o-s', 'o-k', 'o-g']) { r = await call(o, { action: 'qRemind' }); ok(!r.ok && !/g14|S1/.test(JSON.stringify(r)), '4 ' + o + ' 被拒，无内容'); }
  r = await call('o-a', { action: 'qRemind' }); ok(r.ok && r.data.items.length === 3, '4b 运维可读');
  S.users.push({ _id: 'bt', _openid: 'o-bt', name: '部门领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' });
  // 问1166 旧：r = await call('o-bt', { action: 'qRemind' }); ok(r.ok && r.data.items.every(x => x.cells.some(c => c.l === '少收' && c.n === '暂不可用')), '5 单位领导：条里「少收」暂不可用，不给金额');
  r = await call('o-bt', { action: 'qRemind' }); ok(r.ok && r.data.items.every(x => x.cells.some(c => c.l === '少收额' && c.n === '暂不可用') && x.cells.every(c => !/磅差|待核|‰/.test(c.l + c.n))), '5 单位领导：条里「少收额」暂不可用，不给金额（问1166：格标签改「少收吨」「少收额」，不含 磅差／待核／‰）');
  r = await call('o-be', { action: 'qRemind' }); ok(r.ok && r.data.items.length === 0, '5b 别的单位领导：看不到本单位的磅差条');
  // 6 没触发
  seed(BASE()); r = await call('o-b', { action: 'qRemind' }); ok(r.ok && r.data.items.length === 0, '6 没有触发的：items 为空，不编');
  // 7 价差条（G12 live）：两位经理同周同规格
  const X = (id, mgr, pr) => OUT(id, { date: '2026-10-15', salesManager: mgr, totalWeight: 5, items: [{ spec: SPEC, weight: 5, salePrice: pr, saleAmount: 5 * pr }] });
  seed(BASE().concat([X('X1', 'FAKE_张一', 960), X('X2', 'FAKE_张二', 910)])); r = await call('o-b', { action: 'qRemind' });
  const g = r.ok && r.data.items.find(x => x.id === 'g12');
  ok(g && g.cells.map(c => c.l + c.n).join() === '最高960,最低910,价差50' && g.act === '看测算' && /本周成交/.test(g.label) && !/FAKE_/.test(JSON.stringify(g)), '7 价差条：最高/最低/价差、看测算、出处、不带经理名（实得 ' + JSON.stringify(g) + '）');
  S.users.push({ _id: 'bt', _openid: 'o-bt', name: '部门领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' });
  r = await call('o-bt', { action: 'qRemind' }); ok(r.ok && !r.data.items.some(x => x.id === 'g12'), '7b 单位领导没有价差条');
  { // 9 导出的扫描函数（给 aiTradeTick 生产者）：入参时间窗，出参提醒条；站内 qRemind 用的是同一个函数
    seed(base()); S.ai_trade_outbox = [];
    const RMDm = require('../cloudfunctions/api/remind_order.js'), boss = S.users.find(u => u._openid === 'o-b');
    ok(typeof api.scanRemind === 'function', '9 api 导出 scanRemind');
    let sc = await api.scanRemind(boss, { now: Date.parse('2026-10-16T02:00:00Z') });
    ok(sc.items.length === 4 && sc.items.every(x => x.key && x.act && x.label && x.cells && x.cells.length), '9b 公司领导：扫出 4 条，每条有 key／按钮／出处／数格（实得 ' + sc.items.length + '）');
    as('o-b'); r = await call('o-b', { action: 'qRemind' });
    const pk9 = RMDm.pickToday(sc.items, { hour: 10, sentToday: 0 });
    ok(r.ok && pk9.items.map(x => x.key).join() === r.data.items.map(x => x.key).join() && pk9.more === r.data.more, '9c 站内条数与扫描函数封顶后一致（' + r.data.items.length + '＋' + r.data.more + '）');
    const sc2 = await api.scanRemind(boss, { now: Date.parse('2026-10-15T15:30:00Z') });
    ok(sc2.items.length === 4, '9d 扫描不管静默时段（静默与每日 3 条封顶由推送一侧用 pickToday／quiet 套）');
    ok(!(S.ai_trade_outbox || []).length, '9e 扫描不写库、不外推');
    for (const o of ['o-s', 'o-k', 'o-g']) { const u = S.users.find(x => x._openid === o); sc = await api.scanRemind(u, { now: Date.now() }); ok(sc.denied && !sc.items.length, '9f ' + o + ' 扫不到内容'); }
    S.users.push({ _id: 'bt', _openid: 'o-bt', name: '部门领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' });
    sc = await api.scanRemind(S.users.find(x => x._openid === 'o-bt'), { now: Date.now() });
    ok(sc.items.every(x => x.cells.every(c => c.n !== undefined) && !/g12/.test(x.id)), '9g 单位领导：没有价差条');
    at('2026-10-16T02:00:00Z'); }
  const wx = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.wxml'), 'utf8'), js = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.js'), 'utf8');
  // 2026-10-17 审核：a79504b3 N10-A 把提醒条换成 A 摘要条（deck 直接渲染 .q 卡，不再嵌 remind-strip）、去序号；组头条数改读 deckN（d2150 钉 A 条结构）
ok(!/<remind-strip/.test(((wx.split('class="rmg"')[1] || '').split('class="rmmore"')[0])) && /wx:for="\{\{deck\}\}"/.test(wx) && /class="qh">\{\{item\.v\.title\}\}/.test(wx) && /call\('qRemind'/.test(js) && /r0 !== 'boss' && r0 !== 'admin'/.test(js), '8 问 AI 首屏挂了提醒卡（A 摘要条）；前端只对领导运维取');
  { const aw2 = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.wxss'), 'utf8');
    // 2026-10-29 问164（用户「全是卡片，视觉疲劳」，规格 docs/设计/问164）：「今天的 n 条」＋「n / 3」胶囊删除，并进小标题「待你处理」一个；n 仍＝实出条数（deckN: deck.length），没有条数不出标题
    ok(/<view class="sech \{\{deckN \? 'dk' : ''\}\}" wx:if="\{\{tv\.cards\.length \|\| deckN\}\}">\{\{deckN \? '今天的 ' \+ deckN \+ ' 条' : '为你精选'\}\}<\/view>/.test(wx) && !/class="rmh"|class="rmht"|class="rmhn"|\{\{deckN\}\} \/ 3/.test(wx) && !/^\.rmh[tn]?\{/m.test(aw2) && /deckN: deck\.length/.test(js), '10a 卡组上方只剩小标题「待你处理」（问164 删「今天的 n 条」「n/3」）；问923 起标题为「今天的 n 条」（无卡为「为你精选」），n＝实出条数（deckN）');
    ok(!/class="rmno"/.test(wx), '10b N10-A 去序号：卡上不再有名次圈（顺序仍按金额影响）');
    ok(/wx:if="\{\{rmMore > 0\}\}" bindtap="rmReport">另 \{\{rmMore\}\} 条在周报 <text class="zf"><\/text><\/view>/.test(wx) && /rmReport\(\) \{ go\('navigateTo', '\/pages\/report\/index'/.test(js) && /rmMore: d\.more/.test(js) && /apiMore = src\.rm && Number\(src\.rm\.more\) > 0/.test(require('fs').readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/remindDeck.js'), 'utf8')), '10c 「另 N 条在周报 ›」N>0 才出、点了进周报页；N＝服务端 more，没有卡就不出');
    ok(/<view class="rmg" wx:if="\{\{deck\.length\}\}">/.test(wx) && (() => { /* 2026-10-29 问164：.q 卡去卡片化，底透明、无模糊无阴影无描边（行靠 .rmrow 底部 1rpx 线分），lite 与常态同形，不再有 .lite .q 的实底卡规则；钉新形，且不许有人把卡面（背景色／模糊／阴影／四周描边／圆角）加回来 */
      const qb = (aw2.match(/^\.q\{([^}]*)\}/m) || [])[1] || '';
      return /background:transparent/.test(qb) && !/backdrop-filter|box-shadow|(^|[;\s])border(-top|-left|-right|-bottom|-radius)?\s*:/.test(qb) && !/\.lite \.q\{/.test(aw2) && /^\.rmrow\{[^}]*overflow:hidden;[^}]*border-bottom:0\.5px solid var\(--line\)/m.test(aw2) && !/\.rmrow\{[^}]*border-bottom:1rpx/.test(aw2); })(), '10d 没有帧不出整组；.q 无卡面（透明底、无模糊无阴影无描边无圆角），行间只靠底部 0.5px 细线（问164 去卡片化、问469 线改 0.5px，lite 同形）'); }
  Date.now = RN;
  { const cw = fs.readFileSync(require('path').join(__dirname, '..', 'miniprogram/components/remind-strip/index.wxml'), 'utf8'), cs = fs.readFileSync(require('path').join(__dirname, '..', 'miniprogram/components/remind-strip/index.wxss'), 'utf8'), aw = fs.readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/aiask/index.wxss'), 'utf8');
    ok(/^\.rs\{/m.test(aw) && !/class="rs /.test(cw) && /class="rsc /.test(cw) && /^\.rsc\{/m.test(cs) && /^\.rsc\.lite\{/m.test(cs), '9 提醒条根类名 rsc，不与 aiask 页的 .rs（建议行 flex 排布）撞名：数格才不塌成一行'); }
  console.log(bad ? ('\n❌ d1986 有 ' + bad + ' 处不对') : '\n✅ d1986 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
