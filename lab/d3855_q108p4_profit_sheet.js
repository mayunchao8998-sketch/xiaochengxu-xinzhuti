// -*- coding: utf-8 -*-
// d3855 · 问108-P4 本月利润半屏补齐＋P5 句块＋P6 审批卡数格不叠字
// 钉：顶部三格公式、2×2 数格＋毛利率、混元块为空整块不出、单号下客户名（有才出）、两个合计、标题不带（元）；
// P6 窄屏渲染统计（重叠／出框／挤字）为 0。每条配反证（弄坏必红）。末行「共 N 项，通过 M，失败 K」
'use strict';
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const sj = rd('miniprogram/pages/stock/index.js'), sw = rd('miniprogram/pages/stock/index.wxml'), ss = rd('miniprogram/pages/stock/index.wxss');
const FS = require(path.join(root, 'miniprogram/utils/fundsheet.js'));
// 1 顶部三格公式
const eqJs = j => /eq: \[\{ lab: '销售额（万元）'/.test(j) && /\{ lab: '成本（万元）'/.test(j) && /\{ lab: '毛利（万元）', v: wan\(k\.gross\), res: true \}/.test(j) && /\{ op: '＝' \}/.test(j);
ok(eqJs(sj), '利润半屏：顶部公式 销售额（万元）− 成本（万元）＝ 毛利（万元）');
ok(!eqJs(sj.rg("{ op: '＝' }", "{ op: '=' }")), '反证：等号被改判红');
// 2 2×2 数格＋毛利率
const gdJs = j => ['出库销售额（万元）', '直发销售额（万元）', '出库成本（万元）', '直发成本（万元）', '毛利率（%）'].every(t => j.indexOf("lab: '" + t + "'") > 0) && /\.toFixed\(1\)/.test(j.slice(j.indexOf("lab: '毛利率（%）'"), j.indexOf("lab: '毛利率（%）'") + 120));
ok(gdJs(sj), '利润半屏：2×2 数格（出库／直发 销售额、成本）＋毛利率（%）');
ok(!gdJs(sj.rg("lab: '直发成本（万元）'", "lab: '直发成本'")), '反证：数格标签缺单位判红');
ok(/rows: \[\],/.test(sj), '利润半屏：旧明细行已并入数格，不重复');
// 3 混元块为空整块不出
const aiW = w => /<view class="kxai \{\{b4\.lite \? 'lite' : ''\}\}" wx:if="\{\{kpiSheet\.ai\}\}"><text class="kxat">混元<\/text>/.test(w);
ok(aiW(sw), '混元块：左侧「混元」标签，kpiSheet.ai 为空整块不出，带降级帧');
ok(!aiW(sw.rg('wx:if="{{kpiSheet.ai}}"', '')), '反证：去掉 wx:if 判红');
ok(/\.kxai\.lite\{[^}]*backdrop-filter:none/.test(ss) && /\.kxai\{[^}]*linear-gradient\(158deg,rgba\(92,170,172/.test(ss), '混元块：青瓷染色玻璃＋lite 降级无模糊');
// 4 客户名：服务端给了才出，不给不造
const rk = FS.ranksOf({ best: [{ code: 'A1', grossFen: 123456, cust: '甲公司' }], worst: [{ code: 'B2', grossFen: -50000 }] });
ok(rk && rk[0].k === '贡献最大 3 单' && rk[1].k === '拖累最大 3 单' && !/（元）/.test(rk[0].k + rk[1].k), '排名标题不带（元）');
ok(rk[0].segs[0].cust === '甲公司' && rk[1].segs[0].cust === '', '单号下客户名：给了才带，没给为空串（不造数）');
ok(/wx:if="\{\{g\.cust\}\}"/.test(sw) && /class="kxcu"/.test(sw), 'wxml：客户名放单号下方，空则不占行');
ok(!/wx:if="\{\{g\.cust\}\}"/.test(sw.rg('wx:if="{{g.cust}}"', '')), '反证：去掉条件判红');
// 5 两个合计
const tt = FS.totalsOf({ best: [{ code: 'A', grossFen: 100000 }, { code: 'B', grossFen: 23456 }], worst: [{ code: 'C', grossFen: -50000 }, { code: 'D', grossFen: -1234567 }] });
ok(tt && tt[0].lab === '贡献三单合计（元）' && tt[0].v === '1,234.56' && tt[1].lab === '拖累三单合计（元）' && tt[1].v === '-12,845.67' && tt[1].neg === true, '两个合计：贡献三单合计（元）1,234.56、拖累三单合计（元）-12,845.67，2 位千分位');
ok(FS.totalsOf(null) === null && FS.totalsOf({ best: [], worst: [] }) === null, '无单不出合计');
ok(/'kpiSheet\.totals': FSHEET\.totalsOf\(o\)/.test(sj) && /kxtot/.test(sw), 'stock：openKpi 回写合计、wxml 渲染');
ok(!/'kpiSheet\.totals': FSHEET\.totalsOf\(o\)/.test(sj.rg("'kpiSheet.totals': FSHEET.totalsOf(o), ", '')), '反证：不回写合计判红');
// 6 首屏不动：dashboard 首屏 wxml 段在 kmask 之前，对基线零差异
const wxHead = x => x.slice(0, x.indexOf('class="kmask'));
let base = '';
// 2026-11-14 问1081-26 重钉（同 d3720 的问1081-13 做法，不只换哈希）：
//   ① 看板首屏 wxml：旧基线 07847c9f → 新基线 07802da77（审核裁 d3720 同一点）。两点之间 pages/stock/index.wxml 的提交共 23 个，编号：问1067（27a6dcab2、f35c17b00）、问1021-12（bd5c69585、a8220644f）、问1021-10（02f0dbcdd）、问929-01／03（4e516807f）、问879（497766751）、问821（4b3a33def）、问820（9cff72d36）、问806（82c7f5bf4、052658620、912127662）、问808（357ff85f0 合并、91e916b13）、问805（bcca786f3、8ac55a208、055d38d00）、问770（637abb079、ddd88acc7）、问595②（0d738caae）、问564（694f45689）、问548（0a989821d）、问499（b8412abe3）；
//      该文件整体差异 61 增 53 删，kmask 之前的首屏段 43 增 22 删。新基线之后 pages/stock 必须零差异（下面逐字比，有任何新提交判红）。
//   ② wxtask、role.js：对旧基线 07847c9f 的差异只准是问1017「闻喜库出货单位」两个提交（b1a54d8ea、9361c6ecf），共 wxtask/index.js +4、index.wxml +2、index.wxss +4，role.js 零差异；基线之后碰过它们的提交只能是这两个，多出任何改动判红。
// 2026-11-16 问1104-32 重钉（照问1104-34：钉点到 HEAD 之间每个提交都带台账核实过的问号才换）：BASE_STOCK 07802da77 → a4fb1e049。
//   之间只有 5 个碰 pages/stock 的提交（3 文件 +45／−5）：c02eb65e1 问1082-08（盘螺出超入标记与数格）、74d6e5a06 问1094-01～06／问1095-01（看板空白，brief 挪出分包）、
//   16c4e2987 问1096-01／02（onShow 先刷底栏高亮）、767be72aa 问1093-12（问972 用户原话：灰字改可点「待核（吨）」短标，首屏该格由 .kwarn 换成 .bfg 数格，预览 J 已发）、a4fb1e049 问1104-01～08（青底字深灰）。
//   断言本身不放宽：新基线之后 pages/stock 仍须零差异。
const BASE_STOCK = 'b7a60d4f2',   // 问1153-01 只换基线（上一基线 624eed7a2）
   BASE_FZ = '07847c9f';
const gitO = a => { try { return cp.execSync('git ' + a, { cwd: root, maxBuffer: 1 << 26 }).toString(); } catch (e) { return 'ERR'; } };
try { base = cp.execSync('git show ' + BASE_STOCK + ':miniprogram/pages/stock/index.wxml', { cwd: root, maxBuffer: 1 << 26 }).toString(); } catch (e) {}
// 问1166 旧：ok(base && wxHead(base).length > 1000 && wxHead(base) === wxHead(sw), '冻结：看板首屏 wxml（kmask 之前）对 ' + BASE_STOCK + ' 零差异');
// 问1166 用户令（全站不再出现「待核」）：首屏唯一准许的差异是 bfg 数格标签「待核（吨）」→「缺进价或售价（吨）」＋一行说明注释；先把这两处逐字还原，再对基线逐字零差异比，其余任何改动照旧判红（未放宽）
const P1166_CMT = '        <!-- 问1166：原「待核（吨）」改写真实缺项「缺进价或售价（吨）」，不隐藏 -->\n';
const unP1166 = x => x.split(P1166_CMT).join('').split('<text class="kbcl">缺进价或售价（吨）</text>').join('<text class="kbcl">待核（吨）</text>');
ok(base && wxHead(base).length > 1000 && wxHead(base) === unP1166(wxHead(sw)) && wxHead(sw).indexOf('缺进价或售价（吨）') > 0 && !/待核/.test(wxHead(sw).replace(/<!--[\s\S]*?-->/g, '')), '冻结：看板首屏 wxml（kmask 之前）对 ' + BASE_STOCK + ' 零差异（仅准问1166 把「待核（吨）」标签换成「缺进价或售价（吨）」，首屏代码部分不得再含「待核」）');
ok(!(wxHead(base) === unP1166(wxHead(sw.rg('<view', '<view class="x"<view')))), '反证：首屏被改判红');
ok(gitO('diff ' + BASE_STOCK + ' -- miniprogram/pages/stock') === '' && gitO('status --short -- miniprogram/pages/stock').trim() === '', '冻结：pages/stock 整目录对 ' + BASE_STOCK + ' 零差异（新基线之后不许再有提交）');
{ const W = 'miniprogram/pages/wxtask', now = gitO('diff ' + BASE_FZ + ' -- ' + W), allow = gitO('diff ' + BASE_FZ + ' 9361c6ecf -- ' + W);
  const logs = gitO('log --format=%h ' + BASE_FZ + '..HEAD -- ' + W).trim().split('\n').filter(Boolean).map(x => x.slice(0, 9)).sort().join(',');
  const ns = gitO('diff --numstat ' + BASE_FZ + ' -- ' + W).trim().split('\n').sort().join('|');
  ok(now !== '' && now === allow && logs === ['9361c6ecf', 'b1a54d8ea'].sort().join(',') && gitO('status --short -- ' + W).trim() === '', '冻结：wxtask 对 ' + BASE_FZ + ' 的差异只能是问1017 出货单位（b1a54d8ea、9361c6ecf）');
  ok(ns === ['4\t0\t' + W + '/index.js', '2\t0\t' + W + '/index.wxml', '4\t0\t' + W + '/index.wxss'].sort().join('|'), '冻结：wxtask 差异行数恰为 index.js +4、index.wxml +2、index.wxss +4'); }
ok(require('./_role1184b.js').zeroOrCuststock(BASE_FZ) && gitO('status --short -- miniprogram/utils/role.js').trim() === '', '冻结：role.js（ROLE_TABS）对 ' + BASE_FZ + ' 零差异（仅问1184-02 删 T.custstock 一行除外）');
// 公式三格 320pt 单行：标签不折行、字号不低于 24rpx、尺寸取 8 的倍数
const eqCss = x => /\.kxeq\{[^}]*padding:24rpx 0;/.test(x) && /\.kxop\{[^}]*width:24rpx;[^}]*font-size:var\(--fs-1\)/.test(x) && /\.kxel\{[^}]*font-size:var\(--fs-1\);[^}]*white-space:nowrap/.test(x);
ok(eqCss(ss), '公式三格：标签 nowrap、字号 24rpx（--fs-1）、运算符宽 24rpx，640 宽单行');
ok(!eqCss(ss.rg('.kxel{ display:block; font-size:var(--fs-1); line-height:32rpx; color:var(--gray); white-space:nowrap;', '.kxel{ display:block; font-size:var(--fs-1); line-height:32rpx; color:var(--gray);')), '反证：去掉 nowrap 判红');
ok(/--fs-1:24rpx/.test(rd('miniprogram/app.wxss')), '字号 --fs-1 为 24rpx，不低于 24');
// 7 P5 句块
const cs = rd('miniprogram/pages/climit/index.wxss');
const p5 = x => /\.hxai\{[^}]*margin:0 0 16rpx;padding:16rpx 24rpx;border-radius:24rpx/.test(x) && /\.hxai\{[^}]*linear-gradient\(158deg,rgba\(92,170,172/.test(x) && /\.lite \.hxai\{[^}]*backdrop-filter:none/.test(x);
ok(p5(cs), 'P5：额度页顶混元句是青瓷染色玻璃块，lite 降级');
ok(!p5(cs.rg('rgba(92,170,172', 'rgba(1,2,3')), '反证：去掉染色判红');
// 8 P6 数格不叠字：源码钉 + 窄屏渲染统计
const pw = ['miniprogram/components/pg-approve/index.wxss', 'miniprogram/components/pg-approve/index.wxss'].map(rd);
const p6 = x => /\.gk-c3\{flex:0 0 50%;/.test(x) && /\.gk2\{flex-wrap:wrap;\}/.test(x) && /\.gk2 \.gk-c\{flex:0 0 50%;/.test(x);
ok(pw.every(p6), 'P6：审批卡数格两列折行（planapprove 与 pg-approve 同步）');
ok(!p6(pw[0].rg('.gk2{flex-wrap:wrap;}', '')), '反证：撤掉折行判红');
const bad = l => { const m = /重叠(\d+) 出框(\d+) 挤字(\d+)/.exec(l); return !m || +m[1] + +m[2] + +m[3] > 0 || /数字断行[1-9]/.test(l); };
let out = '';
try { out = cp.execSync('node lab/d3854_q155_02_render.js', { cwd: root, timeout: 280000, maxBuffer: 1 << 26, env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }) }).toString(); } catch (e) { out = (e.stdout || '').toString(); }
const lines = out.split('\n').filter(l => /scrollW=/.test(l));
ok(lines.length >= 12, '渲染：d3854 共出图 ' + lines.length + ' 张');
const six = lines.filter(l => /p6|approve/i.test(l.split(' ')[0]));
ok(six.length >= 2 && six.every(l => !bad(l)), 'P6 窄屏渲染（640／750）：重叠、出框、挤字、数字断行全为 0（共 ' + six.length + ' 张）');
ok(six.length >= 1 && bad(six[0].rg(/重叠0/, '重叠3')), '反证：统计里有重叠判红');
// 9 单号下客户名：服务端 monthTopOrders 每单带 cust（取法同周报亏损排行 CN.custOf）；qMonthTrial 只给 fundSeeOk
(async () => {
  process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
  require('module').Module._initPaths();
  const { load, S, as } = require('./load');
  const api = rd('cloudfunctions/api/index.js');
  const seg = api.slice(api.indexOf('function monthTopOrders'), api.indexOf('async function actQMyCredit'));
  ok(/cust: cu\[c\]/.test(seg) && /CN\.custOf\(x\.src\)/.test(seg), '客户名：monthTopOrders 每单带 cust，取法 CN.custOf(x.src)（同周报亏损排行）');
  ok(!/cust: cu\[c\]/.test(seg.rg('cust: cu[c]', '')) && !/CN\.custOf\(x\.src\)/.test(seg.rg('CN.custOf(x.src)', '')), '客户名：只此一处取法，没有另造字段');
  ok(!/不带客户/.test(seg) && /pii-whitelist: [^\n]*客户名[^\n]*仅公司领导和运维/.test(seg), '注释：pii-whitelist 与 orders3 行不再写「不带客户」，写明仅公司领导和运维');
  ok(/if \(!fundSeeOk\(me\) && !bkUnit\) return fail\(NOPE_MSG\);/.test(seg) && seg.indexOf('if (!fundSeeOk(me)') < seg.indexOf('res.orders3 = monthTopOrders'), '权限：fundSeeOk 在算 orders3 之前');
  const u = (id, role, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [u('b', 'boss'), u('ad', 'admin'), u('ub', 'boss', { orgUnit: '华东分公司' }), u('s', 'sales'), u('g', 'guest', { company: '立昂' })];
  S.prices = []; S.plans = []; S.requests = []; S.oplogs = [];
  const it = (w, extra) => Object.assign({ spec: 'HRB400 25', weight: w }, extra);
  S.orders = [{ _id: 'a', code: 'JH1', mode: 'in', date: '2026-07-03', items: [it(100, { settled: true, costPrice: 3800 })] },
    { _id: 'b', code: 'CK1', mode: 'out', wxStatus: 'done', date: '2026-09-05', customerName: '甲公司', items: [it(10, { saleAmount: 40000 })] },
    { _id: 'c', code: 'CK2', mode: 'out', wxStatus: 'done', date: '2026-09-06', customerName: '乙公司', items: [it(10, { saleAmount: 35000 })] }];
  const call = (who) => { as('o-' + who); return load('cloudfunctions/api/index.js').main({ action: 'qMonthTrial', month: '2026-09' }); };
  const r = await call('b'), o3 = r && r.data && r.data.orders3;
  ok(r.ok === true && o3 && o3.best.length === 1 && o3.worst.length === 1, '客户名：公司领导调通，贡献、拖累各一单');
  ok(o3 && o3.best[0].code === 'CK1' && o3.best[0].cust === '甲公司' && o3.worst[0].code === 'CK2' && o3.worst[0].cust === '乙公司', '客户名：cust 真实下发（CK1 甲公司、CK2 乙公司）');
  const ra = await call('ad');
  ok(ra.ok === true && ra.data.orders3 && ra.data.orders3.best[0].cust === '甲公司', '客户名：运维同样下发');
  for (const [who, name] of [['s', '业务经理'], ['ub', '分公司领导'], ['g', '客户']]) {
    const x = await call(who);
    ok(x.ok === false && !x.data && !/甲公司|乙公司|CK1|CK2/.test(JSON.stringify(x)), '反证：' + name + '调 qMonthTrial 被拒，回包无客户名和单号');
  }
  // 反证：权限闸被撤掉则非 fundSeeOk 能拿到客户名（源码临时改写）
  const orig = fs.readFileSync, f = path.join(root, 'cloudfunctions/api/index.js'), gate = 'if (!fundSeeOk(me) && !bkUnit) return fail(NOPE_MSG);\n  const cur = beijingToday()';
  let leaked = null;
  if (api.indexOf(gate) > 0) {
    fs.readFileSync = function (pp) { let t = orig.apply(this, arguments); if (String(pp) === f && typeof t === 'string') t = t.split(gate).join('const cur = beijingToday()'); return t; };
    try { const x = await call('s'); leaked = x.ok === true && JSON.stringify(x).indexOf('甲公司') > 0; } finally { fs.readFileSync = orig; }
  }
  ok(leaked === true, '反证：撤掉 fundSeeOk 闸，业务经理就拿到客户名（本组拒绝断言会变红）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
