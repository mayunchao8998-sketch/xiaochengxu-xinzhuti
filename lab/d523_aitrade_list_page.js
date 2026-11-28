// d523 · 山晋智能体建议·列表页（T07，规格 22 §1）：行为演练（Page 桩＋aiTrade 工具桩）＋静态口径。
// 对照：预览/22-AI贸易列表.png 8 帧（领导/业务经理/客户/空/读取失败/旧数据/结果未明/Jite 降级）。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
console.log('【d523】山晋智能体建议·列表页');

let script = [], calls = [], page = null;
const aiPath = require.resolve(path.join(MP, 'utils/aiTrade.js'));
require.cache[aiPath] = { id: aiPath, filename: aiPath, loaded: true, exports: { TYPE_NAME: { OLD_STOCK_SALE: '老库存找销路' }, STATE_NAME: {}, PRIO_NAME: {}, read: (a, d) => { if (a === 'tradeResults') return Promise.resolve({ ok: false });   // 10-04 执行结果块另有 d533，这里不计入列表调用序列
    calls.push([a, d]); const r = script.shift(); return Promise.resolve(typeof r === 'function' ? r(a, d) : r); } } };
const navPath = require.resolve(path.join(MP, 'utils/aiTradeNav.js'));
let opened = [];
require.cache[navPath] = { id: navPath, filename: navPath, loaded: true, exports: { toDetail: (id, unk) => opened.push(unk ? id + '!' : id) } };
const store = {};
global.wx = { getDeviceInfo: () => ({ benchmarkLevel: 50 }), stopPullDownRefresh() {}, getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); } };
let me = { _openid: 'o1', role: 'boss', company: 'c' };
const userPath = require.resolve(path.join(MP, 'utils/user.js'));
require.cache[userPath] = { id: userPath, filename: userPath, loaded: true, exports: { peekMe: () => me } };
global.Page = def => { page = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.assign(this.data, o); } }); };
require(path.join(MP, 'pages/aitrade/list.js'));
const mk = (q) => { page.data = JSON.parse(JSON.stringify(page.data)); return page; };
const cfg = role => ({ ok: true, data: { role: role, scopeLabel: '公司范围' } });
const item = (id, o) => Object.assign({ taskId: id, unread: true, version: 2, row: { title: '需要决定：老库存找销路', main: { label: '可售量', display: '80 吨' }, grid: [{ label: '库龄', display: '62 天' }] } }, o || {});
const lst = (items, o) => ({ ok: true, data: Object.assign({ items: items, nextCursor: null, counts: { mine: items.length } }, o || {}) });
const tick = () => new Promise(r => setImmediate(r));

(async () => {
  console.log('\n① 领导：四个页签、首签计数、行内容');
  script = [cfg('boss'), lst([item('a'), item('b', { row: { title: '请核实：x', main: null, grid: [] } })])];
  await page.reload();
  ok(page.data.tabs.map(t => t.label).join('/') === '待我决定/正在跟进/观察机会/已关闭', '领导页签名＝手册 03 §11 原文');
  ok(page.data.state === 'ok' && page.data.items.length === 2 && page.data.firstCount === 2, '读到 2 条，首签计数 2');
  ok(page.data.items[0].main.num === '80.000' && page.data.items[0].main.unit === '吨', '主数拆成数＋单位（E13c 照定稿三位小数）');
  ok(page.data.items[1].main === null, '没有主数的行不编主数');
  ok(calls[1][0] === 'tradeList' && calls[1][1].tab === 'mine', '领导首签读 mine');

  console.log('\n② 读失败：不回空、不写 0');
  script = [cfg('boss'), { ok: false, msg: 'x' }];
  page.setData({ state: 'wait', items: [] }); await page.reload();
  ok(page.data.state === 'fail' && page.data.items.length === 0 && page.data.firstCount === null, '无旧内容：读取失败态，计数为 null（不是 0）');
  ok(/加载失败，重试/.test(rd('pages/aitrade/list.wxml')), 'wxml 有「加载失败，重试」');

  console.log('\n③ 旧数据：已有内容刷新失败 → 内容保留＋数据截至');
  script = [cfg('boss'), lst([item('a')])]; await page.reload();
  script = [cfg('boss'), { ok: false }]; await page.reload();
  ok(page.data.state === 'ok' && page.data.items.length === 1 && /^\d\d-\d\d \d\d:\d\d$/.test(page.data.staleAt), '内容保留、staleAt 有值');
  script = [cfg('boss'), lst([item('a')])]; await page.reload();
  ok(page.data.staleAt === '', '刷新成功后旧数据条消失');

  console.log('\n④ 空态与换签');
  script = [cfg('boss'), lst([])]; await page.reload();
  ok(page.data.state === 'ok' && page.data.items.length === 0 && page.data.emptyText === '暂无待我决定的建议', '空：一句话');
  script = [lst([item('z')])]; await page.pickTab({ currentTarget: { dataset: { i: 1 } } }); await tick();
  ok(calls[calls.length - 1][1].tab === 'following' && page.data.firstCount === null, '换到第二签读 following，且不显示首签计数');

  console.log('\n⑤ 换岗位：旧条目不留；库管按类型过滤');
  script = [cfg('keeper'), lst([])]; await page.reload();
  ok(page.data.tabs.map(t => t.label).join('/') === '核对数量/核对资料/处理中', '库管页签名');
  ok(calls[calls.length - 1][1].type === 'STOCK_CHECK' || (page.data.idx !== 0), '库管首签带 type=STOCK_CHECK');
  ok(page.data.items.length === 0, '换岗位后旧条目清空');

  console.log('\n⑥ 点行进详情');
  page.openItem({ currentTarget: { dataset: { id: 'T9' } } });
  ok(opened[0] === 'T9', '走 aiTradeNav.toDetail');

  console.log('\n⑦ 静态口径');
  const x = rd('pages/aitrade/list.wxml'), s = rd('pages/aitrade/list.wxss');
  ok(!/·/.test(x), 'wxml 没有「·」串联数字');
  // 问1261（11-21）：落地B2「去卡去色」后列表页无实色卡面，降级只剩去掉玻璃的底、影、框；旧断言要 #FAF8F4＋sand-6 已是过期口径，改为钉死现行三项全去
  ok(/\.lite \.list\{background:none;box-shadow:none;border:none;\}/.test(s) && !/blur\(/.test(s.slice(s.indexOf('.lite'), s.indexOf('.lite') + 120)), '.lite 降级：去底、去影、去框，不留 blur');
  ok(!/ROLE_TABS/.test(rd('pages/aitrade/list.js')), '不碰 ROLE_TABS');
  ok(/tradeResults/.test(rd('pages/aitrade/list.js')) && !/summary\.results/.test(rd('pages/aitrade/list.js')), '10-04 执行结果块已接：列表页读 tradeResults（整表口径，逻辑在 aiTradeResults.js，d533 管）');

  console.log('\n⑧ 审核 10-04 退回：期限胶囊、结果未明本地记录、客户页签');
  const U = require(path.join(MP, 'utils/aiTradeUnk.js'));
  U.mark('u1', 2, 'req-1');
  script = [cfg('boss'), lst([item('u1', { row: { title: 't', deadline: '2026-10-08', main: null, grid: [] } }), item('u2', { row: { title: 't', deadline: null, main: null, grid: [] } })])];
  await page.reload();
  ok(page.data.items[0].due === '10-08 前' && page.data.items[1].due === '', '期限：有日期出「10-08 前」，没有就不出');
  ok(page.data.items[0].unk === true && page.data.items[1].unk === false, '本地有记录的任务出「结果未明」，其余不出');
  ok(/结果未明/.test(rd('pages/aitrade/list.wxml')) && /\.chip\.warn/.test(rd('pages/aitrade/list.wxss')), '琥珀胶囊在 wxml／wxss');
  page.openItem({ currentTarget: { dataset: { id: 'u1', unk: true } } });
  ok(opened[opened.length - 1] === 'u1!', '点「结果未明」行带 unk 进详情，走共用半屏');
  me = { _openid: 'o2', role: 'boss', company: 'c' };
  ok(U.has('u1') === false, '换了人：看不到别人的记录');
  me = { _openid: 'o1', role: 'boss', company: 'c' };
  U.sync('u1', 3, false);
  ok(U.has('u1') === false, '任务版本变了：记录清掉');
  U.mark('u3', 2, 'r'); U.sync('u3', 2, true);
  ok(U.has('u3') === false, '任务已结束：记录清掉');
  me = null; U.mark('u4', 1, 'r');
  ok(U.has('u4') === false, '身份认不出：不存不取');
  me = { _openid: 'o1', role: 'boss', company: 'c' };
  const TB2 = require(path.join(MP, 'utils/aiTradeTabs.js'));
  ok(TB2.tabsOf('guest').map(t => t.tab).join() === 'mine,inbox,following' && TB2.tabsOf('purchase')[1].tab === 'watch' && !JSON.stringify(TB2.TABS).includes('guess'), '客户「我的需求」＝following；页签表里没有 guess 标记');

  console.log('\n⑨ 2026-10-05 夜修件：开关关着（tradeConfig 回 ok:true + enabled:false）→「暂未开放」帧，不落读取失败');
  calls = [];
  script = [{ ok: true, data: { enabled: false, reason: 'AI_TRADE_OFF', role: 'boss' } }, lst([item('x')])];
  page.setData({ state: 'wait', items: [] }); await page.reload();
  ok(page.data.state === 'off' && page.data.items.length === 0, 'enabled:false → state=off　实际 ' + page.data.state);
  ok(!calls.some(c => c[0] === 'tradeList'), '关着就不再读 tradeList');
  ok(/state === 'off'/.test(rd('pages/aitrade/list.wxml')), 'wxml 有 off 帧');
  console.log(bad ? '\n❌ 失败 ' + bad : '\n✅ 全部通过');
  process.exit(bad ? 1 : 0);
})();
