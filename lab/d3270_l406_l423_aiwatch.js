// d3270 · 2026-10-19 问088 L406 盯审批超时提醒／L423 缺货信号（站内主动提醒，外发不开）
// L406-1 通知：待审批超过门槛（缺省 24 小时）给审批人落一行「计划 X 审批超时」＋副行「已等待 N 小时　待你审批」，进未读和待办
// L406-2 任务中心：该我办的待审卡多一格「已等待（小时）」＋「超时」胶囊；没超时不出
// L423-1 通知：同规格、同一北京日两家以上客户询价 → 一行「缺货信号：规格」＋「同日多家客户询价」，物采和这几家客户的业务经理收
// L423-2／3 半屏：物采看全部询价客户；业务经理只看自己名下的客户（我的客户（家））；数由服务端现算
// 共同：每人每天主动提醒最多 3 条（两类共数）；北京 22 点到次日 7 点不写；不发订阅（外发通知不开）
const L = require('./lib_d313x');
const { ok } = L;
const path = require('path'), vm = require('vm'), Module = require('module');
const MUTS = {
  cap: ['cloudfunctions/api/aiwatch.js', 'const CAP = 3, H', 'const CAP = 99, H'],
  quiet: ['cloudfunctions/api/aiwatch.js', 'return hour >= 22 || hour < 7;', 'return false;'],
  threshold: ['cloudfunctions/api/aiwatch.js', 'if (waitH < N) return null;', ''],
  salesMine: ['cloudfunctions/api/aiwatch.js', "const rows = mine ? grp.custs.map(c => { const q = minePart(c, openid); return q ? Object.assign({}, c, { milli: q.milli, at: q.at, code: q.code, pid: q.pid }) : null; }).filter(Boolean) : grp.custs.slice();", 'const rows = grp.custs.slice();'],
  oosMin: ['cloudfunctions/api/aiwatch.js', 'const OOS_MIN = 2;', 'const OOS_MIN = 1;'],
  hook: ['cloudfunctions/api/index.js', "  try { await apwSweep(tNow); } catch (err) { console.error('[L406] 盯审批没跑成', err && err.message); }   // 2026-10-19 问088 L406\n", ''],
  subOut: ['cloudfunctions/api/index.js', "...(r.aiKind ? { sub: String(r.sub || ''), kind: String(r.aiKind), ref: String(r.aiRef || '') } : {})", '...({})'],
  subAll: ['cloudfunctions/api/index.js', "...(r.aiKind ? { sub: String(r.sub || ''), kind: String(r.aiKind), ref: String(r.aiRef || '') } : {})", "...({ sub: String(r.sub || ''), kind: String(r.aiKind || ''), ref: String(r.aiRef || '') })"],
  oosTodo: ['cloudfunctions/api/index.js', "else if ((x.kind === 'oos' || x.kind === 'oosOff') && !x.read", "else if (false && (x.kind === 'oos' || x.kind === 'oosOff') && !x.read"],
  waitField: ['cloudfunctions/api/taskindex.js', ' if (Number.isInteger(row.waitH) && row.waitH > 0) out.waitH = row.waitH;', ''],
  waitAll: ['cloudfunctions/api/taskindex.js', ' if (Number.isInteger(row.waitH) && row.waitH > 0) out.waitH = row.waitH;', " out.waitH = row.waitH === undefined ? '' : row.waitH;"],
  oosComp: ['miniprogram/pages/notices/index.wxml', '<oos-sheet show="{{oosShow}}"', '<view show="{{oosShow}}"'],
  tcCell: ['miniprogram/pages/taskcenter/index.js', "if (waitOf(r)) c.push({ k: '已等待（小时）'", "if (false) c.push({ k: '已等待（小时）'"],
  ntSub: ['miniprogram/pages/notices/index.wxml', '<view class="t2" wx:if="{{r.sub}}"><text class="sb">{{r.sub}}</text></view>', ''],
  oosSheet: ['miniprogram/pages/notices/index.js', "if (it.kind === 'oos') { end(); return this.oosOpen(it); }", '']
};
L.mutate(MUTS);
const { setClock } = require('./fixclock');
const { S, as } = require('./load');
const stub = require('wx-server-sdk');
const API = 'cloudfunctions/api/index.js';

function loadInner() {
  const file = path.join(L.ROOT, API);
  const src = L.src(API) + '\n;module.exports.__T = { apwSweep: apwSweep, oosSweep: oosSweep, runTimerSweeps: typeof runTimerSweeps === "function" ? runTimerSweeps : null };\n';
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
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('s', 'sales'), U('s2', 'sales'), U('p', 'purchase'), U('a', 'admin'), U('k', 'keeper')];
  const pend = (id, code, hrs) => ({ _id: id, schemeCode: code, status: 'pending', stCode: 'pending_approval', stAt: new Date(now - hrs * H).toISOString(),
    rev: 1, orgUnit: '', customerName: 'FAKE_甲', salesOpenid: 'o-s', rows: [{ spec: 'FAKE规格九', weight: 1 }], createTime: new Date(now - hrs * H).toISOString() });
  S.plans = [pend('P1', 'JH-1012-03', 26), pend('P2', 'JH-1012-04', 5)];
  S.notices = []; S.orders = []; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = []; S.aiconfig = [];
}
const mine = to => S.notices.filter(x => x.to === to);

(async () => {
  console.log('\n【d3270】问088 L406 盯审批／L423 缺货信号');
  const NOW = Date.parse('2026-10-19T09:30:00+08:00');
  setClock(new Date(NOW).toISOString());
  const api = loadInner(), T = api.__T;
  const call = (who, ev) => { as(who); return api.main(ev); };

  console.log('\n① L406 门槛、副行、不外推');
  reset(NOW);
  await T.apwSweep(Date.now());
  const b1 = mine('o-b');
  ok(b1.length === 1 && b1[0].bizId === 'P1' && b1[0].title === '计划 JH-1012-03 审批超时', 'L406-1 超 24 小时的只落一行「计划 JH-1012-03 审批超时」；5 小时的不落（' + b1.length + '）');
  ok(b1[0] && b1[0].sub === '已等待 26 小时　待你审批' && b1[0].aiKind === 'apw' && b1[0].pushState === 'off', 'L406-1 副行「已等待 26 小时　待你审批」、类别 apw、不发订阅');
  ok(stub.__sent().filter(x => /subscribeMessage/.test(x.api)).length === 0, '外发通知不开：一条订阅也不发');
  await T.apwSweep(Date.now());
  ok(mine('o-b').length === 1, '同一轮再扫一遍不重复落行');
  ok(mine('o-s').length === 0 && mine('o-p').length === 0, '只给审批人（领导），业务经理、物采不收');
  S.notices.push({ _id: 'plain1', to: 'o-b', title: 'FAKE_账号类', createdAt: Date.now() - 1000, readAt: Date.now() - 500 });
  const q = await call('o-b', { action: 'qNotices' });
  const row = q && q.ok && (q.data.list || []).find(x => x.bizId === 'P1');
  ok(!!row && row.sub === '已等待 26 小时　待你审批' && row.kind === 'apw' && row.changed === false && row.read === false, 'L406-1 qNotices 下发副行和类别，环节未变＝待办、未读');
  ok(!!row && row.to === undefined && row.stateAtSend === undefined && row.aiKind === undefined, '下发不带 to／stateAtSend／aiKind');
  const plain = q && q.ok && (q.data.list || []).find(x => x.id === 'plain1');
  ok(!!plain && !('sub' in plain) && !('kind' in plain) && !('ref' in plain), '普通通知行不多带 sub／kind／ref 键（' + (plain && Object.keys(plain).sort().join()) + '）');
  const c = await call('o-b', { action: 'qNoticeCount', withTodo: true });
  ok(c && c.ok && c.data.unread === 1 && c.data.todo === 1, 'L406-1 未读、待办各 +1（' + JSON.stringify(c && c.data) + '）');

  console.log('\n② L406-2 任务中心「已等待（小时）」');
  const t = await call('o-b', { action: 'qTaskIndex' });
  const rows = (t && t.ok && t.data && t.data.groups && t.data.groups.mine && t.data.groups.mine.rows) || [];
  const r1 = rows.find(x => x.objectId === 'P1'), r2 = rows.find(x => x.objectId === 'P2');
  ok(!!r1 && r1.waitH === 26, 'L406-2 超时的待审卡带 waitH=26（' + (r1 && r1.waitH) + '）');
  ok(!!r2 && !('waitH' in r2), 'L406-2 没超时的卡不带 waitH 键（其他卡键不变）');
  const tcJs = L.src('miniprogram/pages/taskcenter/index.js'), tcW = L.src('miniprogram/pages/taskcenter/index.wxml');
  ok(/if \(waitOf\(r\)\) c\.push\(\{ k: '已等待（小时）'/.test(tcJs) && /已等待（小时）/.test(tcW) && (tcW.match(/>超时</g) || []).length === 2, 'L406-2 前端：首卡数格多一格、紧凑卡也出；两种卡都有「超时」胶囊');
  ok(/\.lite \.ovp\{/.test(L.src('miniprogram/pages/taskcenter/index.wxss')), 'L406-2 .lite 降级帧');

  console.log('\n③ 每天 3 条、22～7 点不写');
  reset(NOW);
  S.plans = ['A', 'B', 'C', 'D', 'E'].map((k, i) => ({ _id: 'Q' + k, schemeCode: 'JH-Q' + k, status: 'pending', stCode: 'pending_approval', stAt: new Date(NOW - (30 + i) * H).toISOString(), rev: 1, orgUnit: '', rows: [] }));
  await T.apwSweep(Date.now());
  ok(mine('o-b').length === 3, '每人每天最多 3 条（5 张超时只落 3 条，' + mine('o-b').length + '）');
  ok(mine('o-b').map(x => x.bizId).sort().join(',') === 'QC,QD,QE', '等得最久的先占额度');
  reset(NOW);
  setClock('2026-10-19T23:10:00+08:00');
  await T.apwSweep(Date.now());
  ok(mine('o-b').length === 0, '北京 23 点不写');
  setClock('2026-10-19T06:50:00+08:00');
  await T.apwSweep(Date.now());
  ok(mine('o-b').length === 0, '北京 6:50 不写');
  setClock(new Date(NOW).toISOString());

  console.log('\n④ L423 缺货信号');
  reset(NOW);
  const day = '2026-10-19';
  const inq = (id, cust, sales, tons, hm) => ({ _id: id, schemeCode: 'JH-' + id, status: 'pending', rev: 1, orgUnit: '', customerName: cust, salesOpenid: sales,
    rows: [{ spec: '三级螺纹 25', weight: tons }], createTime: day + 'T' + hm + ':00+08:00', stCode: 'pending_approval', stAt: day + 'T' + hm + ':00+08:00' });
  S.plans = [inq('X1', 'FAKE_钢构', 'o-s', 20, '09:10'), inq('X2', 'FAKE_建工', 'o-s', 16, '10:25'), inq('X3', 'FAKE_路桥', 'o-s2', 10, '11:02'),
    Object.assign(inq('X4', 'FAKE_昨天', 'o-s', 5, '08:00'), { createTime: '2026-10-18T08:00:00+08:00' }),
    inq('Y1', 'FAKE_单家', 'o-s', 3, '09:00')];
  S.plans[4].rows[0].spec = 'FAKE盘螺 8';
  await T.oosSweep(Date.now());
  const pRow = mine('o-p');
  ok(pRow.length === 1 && pRow[0].title === '缺货信号：三级螺纹 25' && pRow[0].sub === '同日多家客户询价' && pRow[0].aiKind === 'oos', 'L423-1 物采收一行「缺货信号：三级螺纹 25」「同日多家客户询价」');
  ok(mine('o-s').length === 1 && mine('o-s2').length === 1 && mine('o-b').length === 0 && mine('o-k').length === 0, 'L423-1 相关业务经理各收一行；领导、库管不收');
  ok(!S.notices.some(x => /盘螺/.test(x.title)), '只一家客户询价的规格不出信号');
  await T.oosSweep(Date.now());
  ok(mine('o-p').length === 1, '同日再扫不重复');
  const qp = await call('o-p', { action: 'qNotices' });
  const pr = qp && qp.ok && qp.data.list.find(x => x.kind === 'oos');
  ok(!!pr && pr.ref === pRow[0].aiRef && pr.sub === '同日多家客户询价', 'L423-1 qNotices 下发信号键和副行');
  const cp = await call('o-p', { action: 'qNoticeCount', withTodo: true });
  ok(cp && cp.ok && cp.data.unread === 1 && cp.data.todo === 1, 'L423-1 未读、待办各 +1（' + JSON.stringify(cp && cp.data) + '）');
  const sp = await call('o-p', { action: 'qOosSignal', ref: pr && pr.ref });
  const v = sp && sp.ok && sp.data;
  ok(!!v && v.nLabel === '询价客户（家）' && v.n === 3 && v.tons === '46.000' && /^\d+\.\d{3}$/.test(v.avail), 'L423-2 物采半屏：询价客户 3 家、合计 46.000 吨、在库可用 3 位小数（' + JSON.stringify(v && { n: v.n, tons: v.tons, avail: v.avail }) + '）');
  ok(!!v && v.rows.map(x => x.name + ',' + x.tons + ',' + x.at).join('|') === 'FAKE_钢构,20.000,09:10|FAKE_建工,16.000,10:25|FAKE_路桥,10.000,11:02', 'L423-2 客户表按时间排、吨 3 位、时刻 HH:MM');
  const ss = await call('o-s', { action: 'qOosSignal', ref: pr && pr.ref });
  const sv = ss && ss.ok && ss.data;
  ok(!!sv && sv.nLabel === '我的客户（家）' && sv.n === 2 && sv.tons === '36.000' && !sv.rows.some(x => x.name === 'FAKE_路桥'), 'L423-3 业务经理只看自己名下：我的客户 2 家、36.000 吨、不见别人的客户');
  const sk = await call('o-k', { action: 'qOosSignal', ref: pr && pr.ref });
  ok(sk && sk.ok === false, '库管调 qOosSignal 拒');
  const bad = await call('o-p', { action: 'qOosSignal', ref: 'x|y' });
  ok(bad && bad.ok === false, '信号键不合格式拒');

  console.log('\n⑤ 两类共数 3 条');
  reset(NOW);
  S.plans = ['A', 'B', 'C'].map((k, i) => ({ _id: 'Q' + k, schemeCode: 'JH-Q' + k, status: 'pending', stCode: 'pending_approval', stAt: new Date(NOW - (30 + i) * H).toISOString(), rev: 1, orgUnit: '', rows: [] }));
  S.users.push(U('bp', 'purchase'));
  await T.apwSweep(Date.now());
  S.notices.push({ _id: 'pre1', to: 'o-p', aiKind: 'apw', createdAt: NOW - 60e3, readAt: 0, title: 'FAKE' }, { _id: 'pre2', to: 'o-p', aiKind: 'apw', createdAt: NOW - 60e3, readAt: 0, title: 'FAKE' }, { _id: 'pre3', to: 'o-p', aiKind: 'apw', createdAt: NOW - 60e3, readAt: 0, title: 'FAKE' });
  S.plans.push(inq('X1', 'FAKE_钢构', 'o-s', 20, '09:10'), inq('X2', 'FAKE_建工', 'o-s', 16, '10:25'));
  await T.oosSweep(Date.now());
  ok(mine('o-p').filter(x => x.aiKind === 'oos').length === 0 && mine('o-bp').filter(x => x.aiKind === 'oos').length === 1, '今天已满 3 条的人不再收缺货信号；没满的照收');

  console.log('\n⑥ 静态：挂进定时、通知页前端、不碰冻结区');
  const idx = L.src(API);
  ok(/try \{ await apwSweep\(tNow\); \}/.test(idx) && /try \{ await oosSweep\(tNow\); \}/.test(idx), '两个扫描挂进定时，各自 try/catch');
  ok(/case 'qOosSignal':\s+return await actQOosSignal\(me, event\);/.test(idx), 'qOosSignal 进分发');
  const nw = L.src('miniprogram/pages/notices/index.wxml'), nj = L.src('miniprogram/pages/notices/index.js'), cw = L.src('miniprogram/pages/notices/oos-sheet/index.wxml');
  const cTexts = (cw.replace(/<!--[\s\S]*?-->/g, '').match(/>([^<{}]+)</g) || []).map(x => x.slice(1, -1).trim()).filter(Boolean);
  ok(cTexts.length > 0 && cTexts.every(t => ['今日询价', '合计（吨）', '在库可用（吨）', '客户', '询价（吨）', '时间', '出处', '缺货已解除', '到货（吨）', '询价客户（家）', '去回复'].indexOf(t) >= 0), 'L423-2 半屏文字只有图上那几句，不加说明性灰字（' + cTexts.join('、') + '）');
  ok(/<oos-sheet show="\{\{oosShow\}\}" lite="\{\{lite\}\}" off="\{\{oosOff\}\}" oos="\{\{oos\}\}"/.test(nw) && /"oos-sheet": "\/pages\/notices\/oos-sheet\/index"/.test(L.src('miniprogram/pages/notices/index.json')), 'L423-2 通知页挂缺货信号半屏组件');
  ok(/<view class="t2" wx:if="\{\{r\.sub\}\}"><text class="sb">\{\{r\.sub\}\}<\/text>/.test(nw) && /<view class="nc" wx:if="\{\{r\.cells\.length\}\}">/.test(nw), 'L406-1／L423-1 通知行出副行（问112 裸行版式）且保到货提醒数格');
  ok(/if \(it\.kind === 'oos'\) \{ end\(\); return this\.oosOpen\(it\); \}/.test(nj) && /call\('qOosSignal'/.test(nj), 'L423-2 点缺货信号开半屏、走服务端现算');
  ok(/oos \? \(x\.read \? '' : '新'\)/.test(nj), 'L423-1 没看过出「新」');
  ok(/在库可用（吨）/.test(cw) && /合计（吨）/.test(cw) && /出处 <text class="zf"><\/text>/.test(cw) && /今日询价/.test(cw), 'L423-2 半屏数格、出处、今日询价胶囊');
  ok(/\.lite \.otb\s*\{/.test(L.src('miniprogram/pages/notices/oos-sheet/index.wxss')) && /class="oos \{\{lite \? 'lite' : ''\}\} \{\{mo\}\}"/.test(cw), 'L423 .lite 降级帧');
  ok(!/闻喜/.test(L.src('cloudfunctions/api/aiwatch.js')), '新模块不出现冻结区字样');
  L.done(__filename, MUTS);
})().catch(e => { console.log('失败 抛错 ' + (e && e.stack)); process.exit(1); });
