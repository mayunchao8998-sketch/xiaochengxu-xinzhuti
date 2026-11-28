// d3607 · 2026-10-24 J05「压库超过天数」真推送（第五轮）
// 数据：看板同一套先进先出的剩余层（PRICE.stockLayers）；每规格取最老一批库龄，严格大于 60 天才推
// 收件：开了「压库」的公司领导、库管、物采、运维；分公司领导、业务经理、客户不收
// 闸：与待批提醒共数每人每天 3 条、北京 22～7 点不推；同规格同档同一北京日每人一条；挂在小时清扫上，不新开定时器
// 口径：未来单不算在库；库存在领导审批完建出库单才扣；入库单没日期的算不出库龄、不推
const L = require('./lib_d313x');
const { ok } = L;
const path = require('path'), vm = require('vm'), Module = require('module');
const MUTS = {
  boundary: ['cloudfunctions/api/aiwatch.js', 'if (days > AGED_DAYS)', 'if (days >= AGED_DAYS)'],
  threshold: ['cloudfunctions/api/aiwatch.js', 'const AGED_DAYS = 60;', 'const AGED_DAYS = 30;'],
  oldest: ['cloudfunctions/api/aiwatch.js', 'if (old === null || n < old) old = n;', 'if (old === null || n > old) old = n;'],
  noDate: ['cloudfunctions/api/aiwatch.js', ' || L.date === \'\' || L.date == null', ''],
  offSwitch: ['cloudfunctions/api/index.js', 'if (off[id] || to.indexOf(id) >= 0) return;', 'if (to.indexOf(id) >= 0) return;'],
  moveAcct: ['cloudfunctions/api/index.js', "if (uids.length) { const u = await readAll(USERS, { _id: _.in(uids) });", "if (false) { const u = await readAll(USERS, { _id: _.in(uids) });"],
  quiet: ['cloudfunctions/api/index.js', 'async function agedSweep(now) {\n  if (AIW.quiet(AIW.bjHour(now))) return { quiet: true };', 'async function agedSweep(now) {'],
  cap: ['cloudfunctions/api/aiwatch.js', 'const CAP = 3, H', 'const CAP = 99, H'],
  order: ['cloudfunctions/api/aiwatch.js', 'return out.sort(function (a, b) { return b.days - a.days ||', 'return out.sort(function (a, b) { return a.days - b.days ||'],
  daily: ['cloudfunctions/api/index.js', "{ event: 'aged', round: day,", "{ event: 'aged', round: String(Math.random()),"],
  unitBoss: ['cloudfunctions/api/index.js', "      if (!bookGetsSweep(book, role, u)) return;   // 问1299-05：各账各推各的（原问1004-19／99 只推自营）\n", ''],   // 问1299-05：原单位判据并入 bookGetsSweep，变异改为整条拿掉
  future: ['cloudfunctions/api/price.js', "function stockCutDay(asOf) { const t = bjDay(Date.now());", "function stockCutDay(asOf) { const t = bjDay(Date.now() + 3650 * 864e5);"],
  hook: ['cloudfunctions/api/index.js', "  try { await agedSweep(tNow); } catch (err) { console.error('[压库] 提醒没跑成', err && err.message); }   // 2026-10-24 J05 压库超过天数\n", ''],
  subOut: ['cloudfunctions/api/index.js', "...(r.aiKind ? { sub: String(r.sub || ''), kind: String(r.aiKind), ref: String(r.aiRef || '') } : {})", '...({})'],
  page: ['cloudfunctions/api/index.js', ', page: AIW.agedPage(g.spec), cells: AIW.agedCells(g, moneyTo[o]) }, now);', ', cells: AIW.agedCells(g, moneyTo[o]) }, now);'],   // 问108-28：行尾多了数格，变异串随之同步，效果不变（去掉 page）
  pageRoute: ['cloudfunctions/api/aiwatch.js', "return 'pages/inventory/index?hl='", "return 'pages/stock/index?hl='"],
  pageOut: ['cloudfunctions/api/index.js', "...(r.aiKind === 'aged' && r.page ? { page: String(r.page) } : {})", '...({})'],
  pageGo: ['miniprogram/pages/notices/index.js', "go('navigateTo', '/' + it.page, { what: '库存页' })", "go('navigateTo', '/pages/stock/index', { what: '库存页' })"],
  daysText: ['cloudfunctions/api/aiwatch.js', "'最老一批在库 ' + days + ' 天'", "'在库 ' + days + ' 天'"]
};
L.mutate(MUTS);
const { setClock } = require('./fixclock');
const { S, as } = require('./load');
const stub = require('wx-server-sdk');
const API = 'cloudfunctions/api/index.js';

function loadInner() {
  const file = path.join(L.ROOT, API);
  const src = L.src(API) + '\n;module.exports.__T = { agedSweep: agedSweep, apwSweep: apwSweep, runTimerSweeps: typeof runTimerSweeps === "function" ? runTimerSweeps : null };\n';
  const m = new Module(file, null); m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
  const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
  req.resolve = id => Module._resolveFilename(id, m);
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const H = 3600e3;
function reset(now) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = []; stub.__clearSent();
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('ub', 'boss', { orgUnit: '某分公司' }), U('tb', 'boss', { orgUnit: '贸易分公司' }), U('s', 'sales'), U('p', 'purchase'), U('a', 'admin'), U('k', 'keeper'), U('g', 'guest')];
  S.notices = []; S.orders = []; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = []; S.aiconfig = [];
}

const ymd = ago => new Date(Date.now() + 8 * H - ago * 24 * H).toISOString().slice(0, 10);   // 北京日 往前 ago 天
let seq = 0;
const inO = (spec, ago, w, x) => Object.assign({ _id: 'I' + (++seq), code: 'RK' + seq, mode: 'in', date: ymd(ago), items: [{ spec: spec, weight: w }] }, x || {});
const outO = (spec, ago, w, x) => Object.assign({ _id: 'O' + (++seq), code: 'CK' + seq, mode: 'out', wxStatus: 'done', date: ymd(ago), items: [{ spec: spec, weight: w }] }, x || {});
const SPEC = n => '三级螺纹 ' + n;
const ROLE5 = ['o-b', 'o-k', 'o-p', 'o-a'];
const agedOf = to => S.notices.filter(x => x.to === to && x.aiKind === 'aged');

(async () => {
  console.log('\n【d3607】J05 压库超过天数：真推送');
  const NOW = Date.parse('2026-10-24T10:00:00+08:00');
  setClock(new Date(NOW).toISOString());
  const api = loadInner(), T = api.__T;
  const sweep = () => T.agedSweep(Date.now());

  console.log('\n① 库龄边界：61 天推、60 天整不推、59 天不推');
  reset(NOW);
  S.orders = [inO(SPEC(20), 61, 10), inO(SPEC(22), 60, 10), inO(SPEC(25), 59, 10)];
  await sweep();
  const b = agedOf('o-b');
  ok(b.length === 1 && b[0].title === '压库：' + SPEC(20), '61 天推一条「压库：' + SPEC(20) + '」（' + b.map(x => x.title).join('｜') + '）');
  ok(!!b[0] && b[0].sub === '最老一批在库 61 天' && b[0].pushState === 'off' && b[0].aiKind === 'aged', '副行「最老一批在库 61 天」、类别 aged、不发订阅');
  ok(!S.notices.some(x => x.aiKind === 'aged' && /三级螺纹 (22|25)/.test(x.title)), '60 天整、59 天都不推（严格大于 60）');
  ok(ROLE5.every(t => agedOf(t).length === 1), '公司领导、库管、物采、运维各收一条');
  ok(agedOf('o-s').length === 0 && agedOf('o-g').length === 0, '业务经理、客户不收');
  ok(agedOf('o-ub').length === 0, '分公司领导不收（库存口径不放宽）');
  ok(agedOf('o-tb').length === 1, '贸易分公司领导同公司领导全口径，照收一条（10-03 令）');
  ok(stub.__sent().filter(x => /subscribeMessage/.test(x.api)).length === 0, '外发通知不开：一条订阅也不发');

  console.log('\n② 取最老一批、先进先出扣、未来单不算');
  reset(NOW);
  S.orders = [inO(SPEC(20), 80, 10), outO(SPEC(20), 70, 10), inO(SPEC(20), 5, 10)];   // 老批已出完，剩的是 5 天前的新批
  await sweep();
  ok(agedOf('o-b').length === 0, '老批已被先进先出扣完，剩余只有 5 天的新批 → 不推');
  reset(NOW);
  S.orders = [inO(SPEC(20), 80, 10), outO(SPEC(20), 70, 4), inO(SPEC(20), 5, 10)];   // 老批还剩 6 吨 → 最老一批 80 天
  await sweep();
  ok(agedOf('o-b').length === 1 && agedOf('o-b')[0].sub === '最老一批在库 80 天', '老批还有剩 → 按最老一批 80 天推（' + (agedOf('o-b')[0] && agedOf('o-b')[0].sub) + '）');
  reset(NOW);
  S.orders = [inO(SPEC(20), 80, 10), outO(SPEC(20), -3, 10)];   // 出库是 3 天后的未来单：库存在审批后才核减，现在还在库
  await sweep();
  ok(agedOf('o-b').length === 1, '未来日期的出库单不扣库存 → 仍在库、照推');
  reset(NOW);
  S.orders = [inO(SPEC(20), -3, 10)];   // 未来入库单不算在库
  await sweep();
  ok(S.notices.length === 0, '未来入库单不算在库 → 不推');
  reset(NOW);
  S.orders = [inO(SPEC(20), 90, 10, { voided: true })];
  await sweep();
  ok(S.notices.length === 0, '已作废的入库单不算 → 不推');
  reset(NOW);
  S.orders = [inO(SPEC(20), 90, 10, { date: '' })];
  await sweep();
  ok(S.notices.length === 0, '入库单没有日期 → 库龄算不出，不推、不凭空补日期');

  console.log('\n③ 关开关不推（只关自己，不影响别人）');
  reset(NOW);
  S.orders = [inO(SPEC(20), 70, 10)];
  S.ai_trade_config = [{ _id: 'WATCH_k', docKind: 'watch', openid: 'o-k', agedOn: false, pendingOn: true }, { _id: 'WATCH_p', docKind: 'watch', openid: 'o-p', agedOn: true }];
  await sweep();
  ok(agedOf('o-k').length === 0, '库管关了「压库」→ 不推');
  ok(agedOf('o-b').length === 1 && agedOf('o-p').length === 1 && agedOf('o-a').length === 1, '没关的人照收（开着的、从没设过的）');
  reset(NOW);
  S.orders = [inO(SPEC(20), 70, 10)];
  S.users.push(U('mv', 'keeper', { uid: 'o-mv-old', _openid: 'o-mv-new' }));   // 搬家账号：收件取 uid，watch 记的是当次登录 openid
  S.ai_trade_config = [{ _id: 'WATCH_mv', docKind: 'watch', userId: 'u-mv', openid: 'o-mv-new', agedOn: false }];
  await sweep();
  ok(agedOf('o-mv-old').length === 0 && agedOf('o-mv-new').length === 0, '搬家账号关了「压库」→ 按 userId 回查到收件 id，也不推');
  ok(agedOf('o-k').length === 1, '对照：同一轮没关的库管照收');

  console.log('\n④ 22～7 点不推');
  reset(NOW);
  S.orders = [inO(SPEC(20), 70, 10)];
  setClock('2026-10-24T22:00:00+08:00'); await sweep();
  ok(S.notices.length === 0, '北京 22:00 不推');
  setClock('2026-10-24T06:50:00+08:00'); await sweep();
  ok(S.notices.length === 0, '北京 6:50 不推');
  setClock('2026-10-24T07:00:00+08:00'); await sweep();
  ok(agedOf('o-b').length === 1, '北京 7:00 起可推');
  setClock(new Date(NOW).toISOString());

  console.log('\n⑤ 每人每天 3 条（与待批提醒共数）、老的先占');
  reset(NOW);
  S.orders = [inO(SPEC(16), 65, 10), inO(SPEC(18), 90, 10), inO(SPEC(20), 70, 10), inO(SPEC(22), 80, 10)];
  await sweep();
  ok(ROLE5.every(t => agedOf(t).length === 3), '4 个规格超龄，每人只收 3 条（第 4 条不推；' + agedOf('o-b').length + '）');
  ok(agedOf('o-b').map(x => x.title).sort().join() === [SPEC(18), SPEC(20), SPEC(22)].map(s => '压库：' + s).sort().join(), '库龄最大的三个先占额度（90、80、70 天）');
  reset(NOW);
  S.orders = [inO(SPEC(18), 90, 10), inO(SPEC(20), 70, 10)];
  S.notices.push({ _id: 'pre1', to: 'o-b', aiKind: 'apw', createdAt: NOW - 60e3, readAt: 0, title: 'FAKE' }, { _id: 'pre2', to: 'o-b', aiKind: 'apw', createdAt: NOW - 60e3, readAt: 0, title: 'FAKE' });
  await sweep();
  ok(agedOf('o-b').length === 1 && agedOf('o-b')[0].title === '压库：' + SPEC(18) && agedOf('o-k').length === 2, '今天已有 2 条待批提醒的人只剩 1 个名额（给最老的）；别人照 3 条');

  console.log('\n⑥ 同规格同一天不重复，隔天再提醒');
  reset(NOW);
  S.orders = [inO(SPEC(20), 70, 10)];
  await sweep(); await sweep(); await sweep();
  ok(agedOf('o-b').length === 1 && ROLE5.every(t => agedOf(t).length === 1), '同一天扫三遍，每人仍只一条');
  setClock('2026-10-25T10:00:00+08:00'); await sweep();
  ok(agedOf('o-b').length === 2 && agedOf('o-b')[1].sub === '最老一批在库 71 天', '第二天再提醒一条，库龄 71 天');
  setClock(new Date(NOW).toISOString());

  console.log('\n⑦ 通知下发与静态');
  reset(NOW);
  S.orders = [inO(SPEC(20), 70, 10)];
  await sweep();
  const q = await (async () => { as('o-b'); return api.main({ action: 'qNotices' }); })();
  const row = q && q.ok && (q.data.list || []).find(x => x.kind === 'aged');
  ok(!!row && row.sub === '最老一批在库 70 天' && row.ref === 'aged|60|' + require('../cloudfunctions/api/speckey.js').specKey(SPEC(20)) && row.to === undefined, 'qNotices 下发副行、类别 aged、规格档键，不带 to');
  ok(!!row && row.page === 'pages/inventory/index?hl=' + encodeURIComponent(SPEC(20)), '去看库存：通知带 page＝查库存那一页并带规格参数（' + (row && row.page) + '）');
  ok(/url: '\/pages\/inventory\/index'/.test(L.src('miniprogram/pages/aiask/aitoday.js')) && /q\.hl/.test(L.src('miniprogram/pages/inventory/index.js')), '该路由与问 AI 快捷钮的库存入口同一页，且目标页本来就认 hl 参数（目标页不改）');
  const nj = L.src('miniprogram/pages/notices/index.js');
  ok(/it\.kind === 'aged' && \/\^pages\\\/inventory\\\/index\//.test(nj) && /go\('navigateTo', '\/' \+ it\.page, \{ what: '库存页' \}\)/.test(nj) && /submitFlow\('markNoticeRead'/.test(nj.slice(nj.indexOf("it.kind === 'aged'"), nj.indexOf("it.kind === 'oos'") + 800)) && !/\bcall\('markNoticeRead'/.test(nj), '通知页点压库提醒：读成功标已读后去该 page（查库存页），不去别处');   // 10-24 F2-01：标已读改走 submitFlow 三态，并禁裸 call（只许改严）
  const idx = L.src(API), W = L.src('cloudfunctions/aitrade/watch.js');
  ok(/try \{ await agedSweep\(tNow\); \} catch/.test(idx) && idx.indexOf('agedSweep(tNow)') > idx.indexOf('apwSweep(tNow)'), '压库扫描挂进小时清扫，接在待批之后、自带 try/catch（不新开定时器）');
  ok(/AGED_DAYS = 60/.test(W) && require('../cloudfunctions/api/aiwatch.js').AGED_DAYS === 60, '提醒页写的 60 天与推送门槛同一个数');
  ok(!/setInterval|setTimeout|cron|triggers/.test(L.src('cloudfunctions/api/aiwatch.js')), '纯函数模块里没有定时器');
  ok(!/闻喜|wxtask/.test(L.src('cloudfunctions/api/aiwatch.js')), '不出现冻结区字样');
  L.done(__filename, MUTS);
})().catch(e => { console.log('失败 抛错 ' + (e && e.stack)); process.exit(1); });
