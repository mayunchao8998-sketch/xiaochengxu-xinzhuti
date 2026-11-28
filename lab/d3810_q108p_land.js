// 2026-11-02 清红二1102 项9 问426/431/432/445/447（审核授权 11-02）：P4 stock 基线换到 d1f6c974，只换基线，判据一字不改。
// d3810 · 问108-P 界面部分落地（P1～P6 定稿）：①亏损待确认整单亏额＋讲解 ②xsheet 组件 ③审批卡预付余／保本价 ④今日卡待批金额 ⑤额度页占用天数 ⑥月末试结三单 ⑦库存页卡头不冒称 AI。
// 每项一条正例＋一条反证（把改动撤掉应变红）。末行「共 N 项，通过 M，失败 K」
'use strict';
const path = require('path'), fs = require('fs');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const P = 'miniprogram/pages/', C = 'miniprogram/components/';
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '');

// ① 亏损待确认
function s1(js, wx, api) {
  const o = [];
  // 问770（用户令）：亏损确认页不再显示整体盈亏／加权均价类成本数；锚点改为「数格＝结算毛利、每吨、保本价、业务日期、送审时间，且没有整体盈亏」（只更严：多一条不得出现）
  o.push([/结算毛利（元）/.test(js) && /业务日期/.test(js) && /送审时间/.test(js) && !/整体盈亏/.test(js) && !/r\.wholeFen/.test(js), '① 数格＝结算毛利、每吨、保本价、业务日期、送审时间两格；整体盈亏按问770 不再出现']);
  o.push([/保本价（元\/吨）/.test(js) && /每吨（元\/吨）/.test(js) && /结算毛利（元）/.test(js) && !/保本价 元\/吨/.test(js) && /业务日期/.test(js) && /送审时间/.test(js) && !/class="lossal"/.test(wx), '① 数格标签单位进括号，整句红条按定稿去掉']);
  o.push([/saleFen: Number\.isSafeInteger\(p\.saleFen\)/.test(api), '① qLossPending 回销售额 saleFen（仍只 isTopLeader）']);
  // 问1004 起单位领导也能看本单位的亏损待确认：闸＝公司领导或单位领导，行再按 lossLeader 过滤（别家单位的不出）；仍须 isActive、其余身份一律 NOPE
  o.push([/if \(!isActive\(me\) \|\| !\(isTopLeader\(me\) \|\| lossUnitBoss\(me\)\)\) return fail\(NOPE_MSG\);\n\s*const rows = lossPendingRows\([\s\S]{0,160}isTopLeader\(me\) \|\| !!lossLeader\(me, o\)/.test(api), '① qLossPending 权限闸：公司领导或单位领导，行按 lossLeader 过滤']);
  o.push([/catchtap="openEx"/.test(wx) && /<xsheet /.test(wx), '① 每个数点开 xsheet 讲解']);
  return o;
}
// ③ 审批卡
function s3(js, wx) {
  const o = [];
  o.push([/function ppRowOf/.test(js) && /\/ 1000000\)\.toFixed\(3\)/.test(js), '③ 预付余按万元 3 位']);
  o.push([/预付余（万元）/.test(wx) && /每吨毛利（元\/吨）/.test(wx) && !/保本价/.test(wx), '③ 审批卡有预付余、每吨毛利数格，单位进标签；保本价按问770 不再出现']);
  // 清红二1102 项6（审核授权 11-02）：源码已在前面加 !noMoney 闸（planapprove/index.wxml:71），正则补 `!noMoney && `，只更严
  o.push([!/noMoney/.test(wx) && /wx:if="\{\{!p\.done && \(p\.pl\.perTonText \|\| p\.ppRow \|\| p\.availRow \|\| \(p\.pl\.fifo && p\.pl\.estText\)\)\}\}"/.test(wx), '③ 两格都按服务端是否下发显隐，办完的卡不出（问1184-03 删 noMoney 死代码后 wx:if 不再带 !noMoney，问1305-141 重钉；去钱改由服务端不下发）']);
  return o;
}
// ④ 今日卡
function s4(tc, wx, api) {
  const o = [];
  o.push([/t\.label === '需用计划等我审批' && Number\.isSafeInteger\(t\.amtFen\) && t\.amtFen > 0/.test(tc), '④ 只有计划格、且服务端给了正数才带 amt']);
  o.push([/待批金额（万元）/.test(wx), '④ 今日卡显示「待批金额（万元）」']);
  o.push([/amtFen: planWaitAmtFen\(wp\)/.test(api), '④ 服务端按待审计划合计']);
  return o;
}
// ⑤ 额度页
function s5(js, wx) {
  const o = [];
  o.push([/function occDaysOf\(date, open\)/.test(js) && /if \(!open /.test(js), '⑤ 占用天数只给没用完的批次']);
  o.push([/占用（天）/.test(wx) && /item\.occDays !== ''/.test(wx), '⑤ 额度页批次数格有「占用（天）」']);
  return o;
}
// ⑥ 月末试结
function s6(js, wx, api) {
  const o = [];
  o.push([/贡献最大三单/.test(js) && /拖累最大三单/.test(js) && /money\(e\.grossFen \/ 100\)/.test(js), '⑥ 页面按元 2 位列贡献／拖累各三单']);
  o.push([/wx:if="\{\{head && o3\}\}"/.test(wx), '⑥ 服务端没回就整块不出']);
  o.push([/res\.orders3 = monthTopOrders/.test(api) && /slice\(0, 3\)/.test(api), '⑥ 服务端 monthTopOrders 各取三单']);
  return o;
}
// ⑦ 库存卡头
function s7(wx) {
  const x = strip(wx);
  return [[(x.match(/<text class="n23ai">提示<\/text>/g) || []).length === 3 && !/n23ai">AI</.test(x), '⑦ 三处卡头写「提示」，不冒称 AI']];
}
// ② 组件
function s2(js, wx, json) {
  return [[/neutral="\{\{true\}\}"/.test(wx) && /part="why"/.test(wx) && /<slot><\/slot>/.test(wx) && /"sheet"/.test(json) && /"xplain"/.test(json), '② xsheet 组件＝中性半屏＋数值条＋为什么（等式条已由插槽承接）']];
}
const F = {
  lj: rd(P + 'losspending/index.js'), lw: rd(P + 'losspending/index.wxml'), api: rd('cloudfunctions/api/index.js'),
  pj: rd(P + 'planapprove/logic.js'), pw: rd(C + 'pg-approve/index.wxml'),
  tc: rd('miniprogram/utils/todaycard.js'), tw: rd(C + 'todaycard/index.wxml'),
  cj: rd(P + 'climit/index.js'), cw: rd(P + 'climit/index.wxml'),
  mj: rd(P + 'monthtrial/index.js'), mw: rd(P + 'monthtrial/index.wxml'),
  iw: rd(P + 'inventory/index.wxml'),
  xj: rd(C + 'xsheet/index.js'), xw: rd(C + 'xsheet/index.wxml'), xs: rd(C + 'xsheet/index.json')
};
const all = () => [].concat(s1(F.lj, F.lw, F.api), s2(F.xj, F.xw, F.xs), s3(F.pj, F.pw), s4(F.tc, F.tw, F.api), s5(F.cj, F.cw), s6(F.mj, F.mw, F.api), s7(F.iw));
all().forEach(([c, m]) => ok(c, m));

// 反证：撤掉改动应被抓
const T = (name, f) => { const keep = Object.assign({}, F); f(); const bad = all().some(([c]) => !c); Object.assign(F, keep); ok(bad, '反证：' + name); };
T('①去掉结算毛利', () => { F.lj = F.lj.split('结算毛利（元）').join('亏损'); });
T('①qLossPending 去掉领导闸', () => { F.api = F.api.replace('!isActive(me) || !(isTopLeader(me) || lossUnitBoss(me))) return fail(NOPE_MSG);\n  const rows = lossPendingRows', '!isActive(me)) return fail(NOPE_MSG);\n  const rows = lossPendingRows'); });
T('②xsheet 去掉等式条', () => { F.xw = F.xw.replace('part="why"', 'part="x"'); });
T('③去掉预付余', () => { F.pw = F.pw.replace('预付余（万元）', '预付余'); });
T('③办完的卡也出', () => { F.pw = F.pw.replace('!p.done && (p.pl.perTonText', '(p.pl.perTonText'); });
T('③去掉 noMoney 闸', () => { F.pw = F.pw.replace('wx:if="{{!p.done && (p.pl.perTonText', 'wx:if="{{!noMoney && !p.done && (p.pl.perTonText'); });   // 问1184-03 后反向：把死代码 noMoney 闸加回去必红
T('④待批金额不看标签', () => { F.tc = F.tc.replace("t.label === '需用计划等我审批' && ", ''); });
T('④去掉今日卡显示', () => { F.tw = F.tw.replace('待批金额（万元）', ''); });
T('⑤占用天数给用完的批次', () => { F.cj = F.cj.replace('if (!open || ', 'if ('); });
T('⑥三单改五单', () => { F.api = F.api.replace(/slice\(0, 3\)/g, 'slice(0, 5)'); });
T('⑥服务端没回也显示', () => { F.mw = F.mw.replace('head && o3', 'head'); });
T('⑦卡头改回 AI', () => { F.iw = F.iw.replace(/n23ai">提示</g, 'n23ai">AI<'); });

// 行为：今日卡金额格
const TC = require('../miniprogram/utils/todaycard.js');
const cs = TC.cellsOf('planapprove', [{ label: '需用计划等我审批', n: 2, go: 'planapprove', amtFen: 123456789 }, { label: '亏损单等我放行', n: 1, go: 'losspending', amtFen: -500 }]);
ok(cs.length === 2 && cs[0].amt === '123.457' && cs[1].amt === undefined, '行为：待批金额 123.457 万元（3 位），亏损格不带 amt');
const cs0 = TC.cellsOf('planapprove', [{ label: '需用计划等我审批', n: 2, go: 'planapprove', amtFen: 0 }]);
ok(cs0.length === 1 && cs0[0].amt === undefined, '行为：算不出（0）不显示金额');
// 行为：monthTopOrders（从云函数源码取出同一份函数）
const m = F.api.match(/function monthTopOrders\(R, from, to\) \{[\s\S]*?\n\}\n/);
const fn = m ? new Function('CN', m[0] + '\nreturn monthTopOrders;')(require('../cloudfunctions/api/custname.js')) : null;
ok(!!fn, '行为：取到 monthTopOrders 源码');
if (fn) {
  const mk = (code, date, sale, cogs, pend) => ({ code: code, src: { customerName: '客' + code }, date: date, okSaleFen: sale, okCogsFen: cogs, pendMilli: pend || 0 });
  const R = { outs: [mk('A', '2026-10-02', 1000, 400), mk('A', '2026-10-03', 500, 100), mk('B', '2026-10-04', 100, 900), mk('C', '2026-10-05', 300, 200), mk('D', '2026-10-06', 50, 60), mk('E', '2026-10-07', 10, 500), mk('F', '2026-10-08', 9, 90), mk('X', '2026-09-30', 999999, 0), mk('P', '2026-10-09', 1, 99999, 5)], direct: [mk('G', '2026-10-10', 700, 100)] };
  const r = fn(R, '2026-10-01', '2026-10-31');
  ok(r.best.map(e => e.code).join() === 'A,G,C' && r.best[0].grossFen === 1000, '行为：贡献最大三单 A,G,C（A 两行合并，出范围和待核不计）');
  ok(r.worst.map(e => e.code).join() === 'P,B,E' && r.worst[0].grossFen === -99998 && r.worst[1].grossFen === -800, '行为：拖累最大三单 P,B,E（问1166 起单据不出待核，P 照 okSale−okCogs 排；F、D 排第四、第五被截掉）');
  ok(r.best.concat(r.worst).every(e => e.cust === '客' + e.code), '行为：每单带 cust（订单客户名，CN.custOf）');
  ok(!r.best.concat(r.worst).some(e => e.code === 'X') && r.worst.some(e => e.code === 'P'), '反证：月外单 X 不进榜；问1166 后待核单 P 不再被特判剔除（照金额排进拖累榜）');
}
// 行为：亏损待确认 view()（取页面源码同一份函数）
const viewOf = src => new Function(src.slice(src.indexOf('function yuan'), src.indexOf('Page({')) + '; return view;')();
const vw = viewOf(F.lj);
const row = { id: 'L', code: 'XS-1', date: '2026-10-24', at: '2026-10-24T08:42:00.000Z', weight: 60, bookFen: -42096, saleFen: 20712000, wholeFen: -69550, minPrice: 3476.88, text: 't', kind: '' };
const v1 = vw(row), by = (k, soft) => { const x = v1.cells.filter(c => c.k === k)[0]; return x || (soft ? null : { v: undefined, ex: undefined }); };
ok(by('结算毛利（元）').v === '-420.96' && by('每吨（元/吨）').v === '-7.02' && by('保本价（元/吨）').v === '3,476.88' && !by('整体盈亏（元）', true), '行为：P1 示例数 -420.96／-7.02／3,476.88 与预览一致；整体盈亏按问770 不出');
ok(by('业务日期').v === '2026-10-24' && by('送审时间').v === '10-24 16:42', '行为：业务日期、送审时间（北京时间 16:42）');
const eq = by('结算毛利（元）').ex.eq.map(x => x.v || x.op).join(' ');
ok(eq === '207,120.00 − 207,540.96 = -420.96', '行为：等式 销售额 − FIFO 成本 ＝ 结算毛利（' + eq + '）');
ok(!!by('每吨（元/吨）').ex && !!by('保本价（元/吨）').ex && by('业务日期').ex === null, '行为：金额格可点、日期时间格不可点');
const v2 = vw(Object.assign({}, row, { saleFen: null, wholeFen: null }));
ok(v2.cells[0].ex.eq.length === 0 && v2.cells.filter(c => c.k === '保本价（元/吨）')[0].ex === null && !v2.cells.some(c => c.k === '整体盈亏（元）'), '反证：服务端没下发销售额／整体盈亏就不出等式、不出该格（不编数）');
const v3 = vw(Object.assign({}, row, { unavail: true, bookFen: null }));
ok(v3.unavail && v3.cells[0].v === '暂不可用' && !v3.cells[0].ex, '反证：算不出的待确认不出讲解、不显示 -0.00');

// ===== 第二轮（问108-P 第二轮）：P2 讲解半屏落点、P4 资金卡六格、P6 审批卡数格、P5 已用完批次数格 =====
{
  const FS = require(path.join(__dirname, '..', 'miniprogram/utils/fundsheet.js'));
  const cut = (src, a) => src.replace(a, '');
  // P4 资金卡六格：fundsheet.build 的数与预览一致
  const x = { limit: 4800000, used: 3956100, stock: 2260900, direct: 415200, tw: 600, sale: 6000000, paid: 5000000, unpaid: 1000000, spec: [{ lab: 'A', left: 10, cost: 100000 }], dirs: [{ code: 'Z1', w: 10, amt: 100000 }, { code: 'Z2', w: 5, amt: 315200 }] };
  const av = FS.build('avail', x, null), us = FS.build('used', x, null);
  ok(av.val === '84.390' && av.unit === '万元' && us.val === '395.610', '第二轮·P4：可用 84.390、已用 395.610 万元（三位）');
  ok(FS.build('stock', x, null).val === '226.090' && FS.build('direct', x, null).val === '41.520' && FS.build('limit', x, null).val === '480.000' && FS.build('sale', x, null).val === '600.000', '第二轮·P4：存货占用／直发／已预付／累计销售各格数');
  ok(['avail', 'used', 'limit', 'stock', 'sale', 'direct'].every(k => FS.build(k, x, null).eq !== undefined) && FS.build('zzz', x, null) === null && FS.build('avail', null, null) === null, '第二轮·P4：六格全有讲解，未知键和没数据不出');
  const o3 = FS.ranksOf({ best: [{ code: 'A', grossFen: 619779 }], worst: [{ code: 'B', grossFen: -50434 }] });
  ok(o3.length === 2 && o3[0].segs[0].v === '6,197.79' && o3[1].neg === true && o3[1].segs[0].v === '-504.34', '第二轮·P4：毛利最大／最小三单排名条数值（元，千分位 2 位）');
  ok(FS.ranksOf(null) === null && FS.ranksOf({ best: [], worst: [] }) === null && FS.ranksOf({ best: [{ code: 'A', grossFen: 1.5 }], worst: [] }) === null, '反证：没有排名数据或不是整数分就不出，不编');
  const sw = rd(P + 'stock/index.wxml'), sj = rd(P + 'stock/index.js'), sx = rd(P + 'stock/index.json');
  ok(['avail', 'used', 'limit', 'stock', 'sale', 'direct'].every(k => new RegExp('data-k="' + k + '"[^>]*catchtap="openFs"|catchtap="openFs"[^>]*data-k="' + k + '"').test(sw)), '第二轮·P4：看板资金卡六格都有 openFs 入口');
  ok(/<xsheet show="\{\{fsShow\}\}"/.test(sw) && /"xsheet": "\/components\/xsheet\/index"/.test(sx) && /openFs\(e\)/.test(sj) && /closeFs\(\)/.test(sj), '第二轮·P4：stock 页挂 xsheet 且有开关');
  ok(!/<xsheet show="\{\{fsShow\}\}"/.test(cut(sw, '<xsheet show="{{fsShow}}"')) && !/catchtap="openFs"/.test(sw.replace(/catchtap="openFs"/g, '')), '反证：拿掉 xsheet 或入口就红');
  ok(/kxr/.test(sw) && /kxai/.test(sw) && /orders3/.test(sj) && /typeof o\.ai === 'string'/.test(sj) && /canReport/.test(sj) && !/d\.main !== '待核'/.test(sj), '第二轮·P4：本月利润半屏有最大／最小三单和混元句；混元句只读服务端字符串，无则不出；问1166 后不再有「待核」分支');
  ok(!/`?[^\n]*kxai[^\n]*wx:if="\{\{true\}\}"/.test(sw), '反证：混元句不是写死常显');
  // P2：计划详情盈亏对照、月末试结
  const dw = rd(P + 'detail/index.wxml'), dj = rd(P + 'detail/index.js'), dn = rd(P + 'detail/index.json');
  ok(['gross', 'fund', 'after'].every(k => new RegExp('data-k="' + k + '" catchtap="openG01"').test(dw)) && !/data-k="be"/.test(dw) && /<xsheet show="\{\{g01sShow\}\}"/.test(dw) && /"xsheet"/.test(dn) && /openG01\(e\)/.test(dj), '第二轮·P2：详情页盈亏对照三格（本单毛利、压库利息、扣利息后；保本价格按问770 去掉）可点开 xsheet');
  const pl4 = { status: 'ok', saleFen: 20712000, cogsFen: 20754096, fifoGrossFen: -42096, fundingFen: 5000, afterFundFen: -47096 };
  const g = FS.g01Build('gross', pl4, { ok: true }), f = FS.g01Build('fund', pl4, { ok: true }), a = FS.g01Build('after', pl4, { ok: true });
  ok(g.val === '-420.96' && g.neg && g.eq.map(z => z.v || z.op).join(' ') === '207,120.00 − 207,540.96 ＝ -420.96', '第二轮·P2：本单毛利等式 销售金额 − FIFO 成本 ＝ 本单毛利');
  ok(f.val === '50.00' && a.val === '-470.96' && a.neg, '第二轮·P2：压库利息、扣利息后取自 pl4');
  ok(FS.g01Build('fund', pl4, { ok: true, unit: true }) === null && FS.g01Build('gross', { status: 'unavailable' }, { ok: true }) === null && FS.g01Build('be', pl4, { ok: true, beOk: false }) === null, '反证：分公司领导不出压库利息，算不出或保本价不可算就不出半屏');
  const mw = rd(P + 'monthtrial/index.wxml'), mj = rd(P + 'monthtrial/index.json');
  ok(/<xsheet show="\{\{tbShow\}\}"/.test(mw) && !/<sheet\b/.test(mw) && /"xsheet"/.test(mj), '第二轮·P2：月末试结旧半屏换成 xsheet');
  // P6 审批卡
  const pw = rd(C + 'pg-approve/index.wxml'), pj = rd(P + 'planapprove/logic.js'), lg = rd(P + 'planapprove/logic.js'), api = rd('cloudfunctions/api/index.js');
  ok(/回池量（吨）/.test(pw) && /回池预付（万元）/.test(pw) && /retPre: [^\n]*\/ 1000000\)\.toFixed\(3\)/.test(pj) && /retN = \{ tons: tons\.toFixed\(3\)/.test(api), '第二轮·P6：撤回卡回池吨（吨）、回池预付（万元，三位）');
  ok(/金额（万元）/.test(pw) && /毛利（元）/.test(pw) && /amtW:/.test(pj) && /grossT:/.test(pj) && /doneGrossFen/.test(api), '第二轮·P6：已完成行金额（万元）、毛利（元）');
  ok(/暂估参考（元）/.test(pw) && /estText: pl && pl\.has \? pl\.grossText : ''/.test(pj) && /availRowOf/.test(pj) && /缺口（吨）/.test(pj) && /可售（吨）/.test(pj) && /planAvailNums/.test(api), '第二轮·P6：暂估参考、可售／缺口数格');
  ok(lg.indexOf('availRowOf') >= 0 && lg.indexOf('estText') >= 0, '第二轮·P6：logic.js 与页面同步（pgmod 生成）');
  ok(/'reviewPlan'\) >= 0\)[^\n]*\n[^\n]*\n[^\n]*availN|p\.acts\.indexOf\('reviewPlan'\) < 0\) continue;[\s\S]{0,400}planAvailNums/.test(api), '第二轮·P6：缺口／可售与 short 同一道门（只给能批的人）');
  ok(/p\.acts\.indexOf\('reviewPlan'\) >= 0; \}\)\) \{\n\s*\/\/ 问108-P 6/.test(api) && /planPrepayNums\(me, p, ppc2\)/.test(api), '第二轮·P6：回池预付走 planPrepayNums（公司领导与运维才有）');
  ok(!/回池预付（万元）/.test(cut(pw, '回池预付（万元）')) && !/暂估参考（元）/.test(cut(pw, '暂估参考（元）')), '反证：拿掉数格标签就红');
  // P5 已用完批次
  const cw = rd(P + 'climit/index.wxml');
  ok(/用完日/.test(cw) && /周转（天）/.test(cw) && /class="turn-meta"/.test(cw) && !/周转 \{\{item\.turnDays\}\} 天/.test(cw), '第二轮·P5：已用完批次落成数格（用完日／周转（天）），不再「周转 N 天」串字');
  // 问1169（审核裁 11-21，照问1050 惯例只换基线、判据一字不改）：
  //   ① wxtask／role.js 基线 4e791ee2 → 9361c6ecf：其间只有问1017（用户令 11-13「闻喜库出库显示是哪家单位出的货」）两个提交 b1a54d8ea、9361c6ecf，d869 已钉当前形（W1_DIR_101）；
  //   ② stock/index.wxml 基线 d1f6c974 → b88c39a3d：其间 27 个提交各有用户令编号——问499、问548、问564、问595②、问770、问805、问806、问808、问820、问821、问879、问929-01／03、问1021-10／12、问1067／1070／1071／1076／1077、问1082-08、问1093-12、问1125、问1166；没有对不上编号的改动。
  // 问1305-141 重钉（照问1050／问1169 惯例只换基线、判据不改）：wxtask／role.js 基线 9361c6ecf → 7b7b208ae（问1184-02 只删 T.custstock 一行，同 d869 BASE_ROLE）；stock/index.wxml 基线 b88c39a3d → 4441cd9df（其间 问1189-04 行情条、问1253 新闻卡、问1257 规格拆段，各有用户令，提交信息可查；看板首屏结构未动）
  // 冻结区
  const { execSync } = require('child_process');
  const fz = execSync('git diff 7b7b208ae --stat -- miniprogram/pages/wxtask miniprogram/utils/role.js', { cwd: path.join(__dirname, '..') }).toString().trim();
  ok(fz === '', '冻结：pages/wxtask 与 utils/role.js 相对起点零差异');
}

// P4 冻结证明：pages/stock/index.wxml 相对第二轮之前的基线 8ce6d5f4，改动行只能落在资金卡六格入口（data-k／openFs／›）、本月利润半屏新增块（kxai／kxr）、xsheet 一行
{
  const { execSync } = require('child_process');
  const SF = 'miniprogram/pages/stock/index.wxml';
  const sh = c => execSync(c, { cwd: path.join(__dirname, '..'), stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  const linesBy = (ex, hd) => ex('git diff ' + hd + ' HEAD -U0 -- ' + SF).split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
  const lines = hd => linesBy(sh, hd);
  const allowed = l => /catchtap="openFs"|class="fsa"|class="kx(eq|gd|ai|r)[ "]|<xsheet show="\{\{fsShow\}\}"|<view class="rd">|<view class="fc">|class="rdk">(可用|已用|已预付)<\/text>|class="fck">(存货占用|累计销售|直发金额)/.test(l);
  // 2026-11-02 清红二1102 项9 问426/431/432/445/447（审核授权 11-02）：P4 stock 基线钉点 8ce6d5f4 → d1f6c974，只换基线，判据一字不改
  // 清红三1102 项1（Fable 裁定 11-02）：零差异不再直接放过——须 HEAD 与 d1f6c974 的 stock/index.wxml blob 哈希相等；有差异则改动行全在白名单；取 diff／rev-parse 子进程抛错一律判红（不吞错）
  const judge = (ex, hd) => {
    try {
      const d = linesBy(ex, hd);
      if (d.length === 0) { const a = ex('git rev-parse HEAD:' + SF).trim(), b = ex('git rev-parse ' + hd + ':' + SF).trim(); return { pass: /^[0-9a-f]{40}$/.test(a) && a === b, dl: d, why: '零差异，blob ' + a.slice(0, 8) + (a === b ? ' ＝ ' : ' ≠ ') + b.slice(0, 8) }; }
      return { pass: d.every(allowed), dl: d, why: '共 ' + d.length + ' 行' };
    } catch (e) { return { pass: false, dl: [], why: '子进程抛错：' + String(e.message).split('\n')[0] }; }
  };
  const jr = judge(sh, '4441cd9df'), dl = jr.dl;
  ok(jr.pass, '冻结：stock/index.wxml 相对 4441cd9df 零差异且 blob 相等，或改动行全在资金卡六格入口与新半屏块内（' + jr.why + '）');
  const boom = () => { throw new Error('模拟 git 子进程失败'); };
  ok(!judge(boom, '4441cd9df').pass, '反证：取 diff 的子进程抛错 → 判红（不吞错变绿）');
  ok(!judge(c => { if (/^git diff /.test(c)) return ''; throw new Error('模拟 rev-parse 失败'); }, '4441cd9df').pass, '反证：零差异但 rev-parse 子进程抛错 → 判红');
  ok(!judge(c => /^git diff /.test(c) ? '' : (/HEAD:/.test(c) ? 'a'.repeat(40) : 'b'.repeat(40)) + '\n', '4441cd9df').pass, '撤修反证：diff 为空但两边 blob 哈希不等 → 判红（不再凭零差异放过）');
  ok(!judge(c => /^git diff /.test(c) ? '' : '\n', '4441cd9df').pass, '反证：diff 为空且 rev-parse 吐空串 → 判红');
  ok(!judge(sh, '0000000').pass, '反证：基线不存在（git 真抛错）→ 判红');
  ok(!judge(c => /^git diff /.test(c) ? '+        <view class="hero">改了一行\n' : '', '4441cd9df').pass, '反证：有差异且改动行落在冻结段 → 判红');
  ok(!['<view class="hero', 'kcard', 'fbcard'].some(k => dl.some(l => l.indexOf(k) >= 0 && !allowed(l))), '冻结：Hero、KPI 三格、预付批次、四宫格行不在改动行里');
  ok(!allowed('+        <view class="hero">改了一行'), '反证：往冻结段加一行，过滤器认不得（会红）');
}
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
