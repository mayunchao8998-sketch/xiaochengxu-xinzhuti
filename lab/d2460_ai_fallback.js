// d2460 · 2026-10-17 训练第 31 轮：问 AI 的四项程序兜底
//  ① 问法路由（没调工具／调错工具时补调首选工具；不在本岗位工具表里不补）
//  ② 工具全空时回答没承认的，最前补「没查到」，无出处的业务数整句删
//  ③ 核数拦下重答带原因（哪几个数没出处）
//  ④ 盈利与价格类答后兜底（结论词、按先进先出算、库管不报货值金额、先款后货禁词、编造日期）
// 反证：用 D2460_MUT=<k> 重跑本文件（child），撤掉对应兜底，必须有断言变红
process.env.AI_PREROUTE = '0';   // 问197-3：本演练的假模型按两轮脚本编排，钉在原流程；预取流程另由 d4551 专测
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2460_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', ASST = 'cloudfunctions/ai/assistant.js', PFX = 'cloudfunctions/ai/postfix.js';
const MUTS = {
  route_off: [SRV, 'const rt = asst.routeFor(', 'const rt = null && asst.routeFor('],
  route_perm: [ASST, "if (allowed.indexOf(r.tool) < 0) return null;", ''],
  route_substitute: [ASST, "if (allowed.indexOf(r.tool) < 0) return null;", "if (allowed.indexOf(r.tool) < 0) return { id: r.id, tool: 'getStock', args: {} };"],
  export_word: [SRV, "if (!history.length && !exWanted(q)) {", 'if (false) {'],   // 2026-10-24 问088 L342（3a61c44e）：入口判导出改走 exWanted（点了「换成……」按指定类型，否则仍是 EXPORT_RE），锚点跟着改
  empty_off: [SRV, 'text = asst.emptyFix(text, outs, q, today());', ''],
  empty_nostrip: [ASST, "if (hits.length) t = splitKeep(text)", "if (false) t = splitKeep(text)"],
  retry_reason: [SRV, 'asst.retryNote(bad.filter(x => !inFab(fabH1, x)))', "''"],   // 问999：锚点跟现行写法（编数类的数归 nocall.fabNote，其余归 retryNote）
  pf_off: [SRV, 'text = PF.profitFix(text,', 'text = ((t) => t)(text,'],
  pf_concl: [PFX, 'if (sign && /赚|亏', 'if (false && sign && /赚|亏'],
  pf_fifo: [PFX, "if (/成本/.test(t) && /毛利/.test(t) && !/先进先出/.test(t)) {", 'if (false) {'],
  pf_keeper: [PFX, "if (/keeper|库管/.test(String(c.role || ''))) t =", "if (false) t ="],
  pf_forbid: [PFX, 'if (!FW.test(sen)) return sen;', 'return sen;'],
  pf_date: [PFX, 'const d = A.dropUnsourcedDates(t, ev, c.today, { scrub: true });', 'const d = t;']
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    let t2 = t.split(m[1]).join(m[2]);
    // 第 40 轮：模型顺手调 exportFile 的情形，现在先被入口「问句没要导出」挡掉；本条兜底的反证要先撤掉这一道才看得出
    // 问999：pf_fifo 的附加撤修点只剩 postfix.js 里仍在用的两处补口径（332 行起、666 行起 finalFit）；问379 清按题补丁已删去的几处旧锚点随之去掉，缺锚点一律报错不再悄悄不生效
    if (MUT === 'pf_fifo') {
      for (const [a, b] of [
        ["if (!/先进先出/.test(t) && !guideSeries(c) && !require('./policy.js').carries(t) && /成本|毛利|进价|采购价|均价|货值|账面/.test(t) && !/额度|预付/.test(q)) {", "if (false) {"],
        ["if (!pureRef && !guideSeries(c) && !/keeper|库管/.test(role) && !/先进先出/.test(t) && !require('./policy.js').carries(t)", "if (false && !pureRef && !guideSeries(c) && !/keeper|库管/.test(role) && !/先进先出/.test(t) && !require('./policy.js').carries(t)"]]) {
        if (t2.indexOf(a) < 0) { console.log('撤修锚点没找到 pf_fifo 附加 ' + a.slice(0, 40)); process.exit(3); }
        t2 = t2.split(a).join(b);
      }
    }
    if (MUT === 'export_word') t2 = t2.split("if (name === 'exportFile' && !history.length").join("if (false && name === 'exportFile' && !history.length");
    // 第 55 轮：postfix.denyFix 按岗位查表拦库管越权，与老的库管删钱数句同功能，撤老兜底的反证要先把它也撤掉才看得出
    if (MUT === 'pf_keeper') t2 = t2.split('t = denyFix(t, c);').join('t = t;');
    if (MUT === 'pf_date') t2 = t2.split("if (t2.trim() && t2.length < t.length) t = t2;").join("");
    return t2;
  };
}
const { ai, as, seed, fake, S, asst } = require('./d2050_common');
const PF = require('../cloudfunctions/ai/postfix.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  seed(s => { s.users.push({ _id: 'pU', _openid: 'o-pU', name: '物采', role: 'purchase', status: 'active', phoneVerified: true }); });
  const rec = {};
  const say = t => ({ say: t });
  const run = async (openid, q, script, history) => {
    fake(script, rec); as(openid);
    const r = await ai.main({ action: 'assistant', question: q, history: history || [] });
    const lg = S.ailogs[S.ailogs.length - 1] || {};
    return { d: r.data || {}, tools: (lg.toolArgs || []).map(x => x.tool), denied: (lg.toolArgs || []).some(x => x.denied), args: lg.toolArgs || [], n: rec.n, users: rec.userMsgs || [] };
  };
  // 记下每次发给模型的最后一条 user 句，用来看重答带没带原因
  const wrap = fakeFn => fakeFn;
  const withUsers = async (openid, q, script) => {
    const us = [];
    const sc = script.map(st => ({ fn: p => { const u = p.messages.filter(m => m.role === 'user'); us.push(String(u[u.length - 1].content)); return st.fn ? st.fn(p) : st; } }));
    const x = await run(openid, q, sc);
    x.users = us; return x;
  };

  // ---------- ① 路由 ----------
  const ALL = Object.keys(asst.TOOLS);
  const CASES = {
    getArrivals: ['今天到了几车货', '今天到货多少', '昨天进了几车'],
    getCustOverview: ['天津独有建材有限公司最近有没有提货，提了多少', '甲客户有限公司这个月提了多少', '甲客户有限公司提货情况怎么样'],
    getSales: ['这个月卖了多少吨', '甲客户有限公司成交了多少', '业务乙卖出去多少'],
    getMySales: ['我名下这个月卖了多少', '我卖了多少吨', '我的销售怎么样'],
    getMyPlans: ['我的计划到哪一步了', '我提的计划卡在哪了', '我的计划'],
    getBizSummary: ['全公司这个月怎么样', '这个月经营概况', '这个月进了多少货、发了多少'],
    getMargin: ['这个月赚了多少', '咱们单位毛利多少', '毛利率多少'],
    getOutbound: ['这个月出了几车', '近一个月拉走多少吨', '这周发给谁了'],
    getPrices: ['螺纹 18 多少钱', '今天挂牌价', '现在的报价是多少'],
    getMillStock: ['建龙厂 Φ25×9000 眼下还有货没', '厂里还有货吗', '钢厂有没有货']
  };
  let routeMiss = [];
  Object.keys(CASES).forEach(tool => CASES[tool].forEach(q => { const r = asst.routeFor(q, ALL, [], {}); if (!r || r.tool !== tool) routeMiss.push(tool + ' ← ' + q + ' → ' + (r && r.tool)); }));
  ok(routeMiss.length === 0 && Object.keys(CASES).every(k => CASES[k].length >= 3), '1a 十类问法各 3 种说法都路由到对的首选工具（' + (routeMiss.join('；') || '全中') + '）');
  ok(!asst.routeFor('导出这个月出库表格', ALL, [], {}) || asst.routeFor('导出这个月出库表格', ALL, [], {}).tool !== 'exportFile', '1b 路由表里没有 exportFile（只有问句说了导出/表格/下载，模型自己调才算数）');
  ok(asst.routeFor('今天到了几车', ALL, ['getArrivals'], {}) === null && asst.routeFor('今天到了几车', ALL, ['getArrivals'], { denied: true }) === null, '1c 已调了首选集里的工具、或已撞权限拒绝：不补调');
  // 10-18 审核：清单 8 快路径把「今天到了几车」直接程序答、不进模型，1d/1h/4g 换成快路径不认的问法，才测得到模型兜底；先钉死它确实不走快路径
  { const FP = require('../cloudfunctions/ai/fastpath.js'); ok(!FP.match('今天一共到了几车', ALL, false) && !!FP.match('今天到了几车', ALL, false) && (asst.routeFor('今天一共到了几车', ALL, [], {}) || {}).tool === 'getArrivals', '1d0 兜底用例问法不命中快路径、仍路由到 getArrivals（原问法确由快路径直答）'); }
  // 线上：没调工具
  const a = await run('o-bT', '今天一共到了几车', [say('好的。'), say('今天没有到货。')]);
  ok(a.tools.indexOf('getArrivals') >= 0 && a.n >= 2, '1d 模型没调工具：程序补调 getArrivals 并让模型重答（工具：' + a.tools.join(',') + '，模型轮数 ' + a.n + '）');
  // 调错工具
  const b = await run('o-bT', '今天到了几车', [{ call: 'getStock', args: {} }, say('在库不少。'), say('今天没有到货。')]);
  ok(b.tools.indexOf('getArrivals') >= 0, '1e 模型调了首选集外的 getStock：补调 getArrivals（工具：' + b.tools.join(',') + '）');
  // 带客户名
  const c = await run('o-sA', '甲客户有限公司最近提了多少', [say('好的。'), say('没查到。')]);
  ok(c.args.some(x => x.tool === 'getCustOverview' && x.args && x.args.party === '甲客户有限公司'), '1f 问某客户提货：补调 getCustOverview 且参数带客户名（' + JSON.stringify(c.args) + '）');
  // 本人问我卖了：业务经理走 getMySales
  const c2 = await run('o-sA', '我名下这个月卖了多少吨', [say('好的。'), say('没查到。')]);
  ok(c2.tools.indexOf('getMySales') >= 0, '1g 业务经理问「我名下卖了多少」：补调 getMySales（' + c2.tools.join(',') + '）');
  // 已调对的：不重复
  // 问1089-04：工具查成功但是空表，程序直接用工具原话答（empty-direct，不再请模型重答）；1h／4g 要测的是「模型已调对工具、之后还有一轮模型答」，所以先垫一张今天的入库单让工具有数
  const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const arrIn = { _id: 'in-today-1h', code: 'RK-1H', mode: 'in', voided: false, date: TODAY, party: '山西建龙实业', truck: '晋M00009', totalWeight: 25, items: [{ spec: 'Φ16×9000', weight: 25, pieces: 10 }] };
  S.orders.push(arrIn);
  const d1 = await run('o-bT', '今天一共到了几车', [{ call: 'getArrivals', args: {} }, say('今天到货 1 车、25.000 吨。')]);
  ok(d1.tools.length === 1 && d1.n === 2, '1h 模型已调 getArrivals：不补调（工具 ' + d1.tools.join(',') + '，轮数 ' + d1.n + '）');
  S.orders.splice(S.orders.indexOf(arrIn), 1);   // 垫的单用完即撤，别串到后面要「工具全空」的断言
  // 没有路由类别：不动
  const e1 = await run('o-bT', '聊两句', [say('你好。')]);
  ok(e1.tools.length === 0 && e1.n === 1, '1i 问句不属于任何类别：不补调、只一轮');
  // 越权：物采问出库，不在其工具表里 → 不补调、不改调别的
  const pOut = asst.toolsFor('purchase').map(t => t.name);
  const f1 = await run('o-pU', '近一个月发给各客户的车都拉走多少吨', [say('这一项我看不了。')]);
  ok(pOut.indexOf('getOutbound') < 0 && f1.tools.length === 0 && !f1.denied && f1.n === 1, '1j 物采问出库：getOutbound 不在其工具表，不补调、不改调别的、没撞权限（工具 ' + f1.tools.join(',') + '，denied=' + f1.denied + '，轮数 ' + f1.n + '）');
  ok(asst.routeFor('近一个月发给各客户的车都拉走多少吨', pOut, [], {}) === null, '1k routeFor 对物采的 toolsFor 表直接返回 null');
  // 没说导出却调了导出：不算
  const g1 = await run('o-bT', '今天到了几车', [{ call: 'exportFile', args: { kind: 'flow' } }, say('好的。'), say('今天没有到货。')]);
  ok(g1.tools.indexOf('exportFile') < 0 && g1.tools.indexOf('getArrivals') >= 0, '1l 问句没说导出/表格/下载而模型调了 exportFile：不算，改补首选工具（' + g1.tools.join(',') + '）');

  const g2 = await run('o-bT', '今天出了几车，整理个台账文件看看', [{ call: 'exportFile', args: { kind: 'flow' } }, say('好的。'), say('今天没有出库。')]);
  ok(g2.tools.indexOf('exportFile') < 0 && g2.tools.indexOf('getOutbound') >= 0, '1m 「出了几车」模型调了 exportFile：回答里不混入 exportFile，改补 getOutbound（' + g2.tools.join(',') + '）');
  // 问句带「导出」：exportFile 照留
  const g3 = await run('o-bT', '把今天出了几车导出成表格', [{ call: 'exportFile', args: { kind: 'flow' } }, say('好的。')]);
  ok(g3.tools.indexOf('exportFile') >= 0, '1n 问句带「导出」：exportFile 保留（' + g3.tools.join(',') + '）');

  // ---------- ② 查不到承认 ----------
  const h = await run('o-bT', '今天到了几车', [{ call: 'getArrivals', args: { date: '2026-01-02' } }, say('今天到了 5 车，共 120 吨。'), say('到了 5 车，共 120 吨。')]);
  ok(/^没查到/.test(String(h.d.text)) && !/5 车|120/.test(String(h.d.text)), '2a 工具全空而回答报了数没承认：最前补「没查到」，无出处的数整句删（' + String(h.d.text).slice(0, 60) + '）');
  ok(asst.emptyFix('今天没查到到货记录。', [{ tool: 'getArrivals', result: { text: '今天没有到货', table: [] } }], '今天到了几车', '2026-09-20') === '今天没查到到货记录。', '2b 回答已承认：原样不动');
  ok(asst.emptyFix('到了 5 车。', [{ tool: 'getArrivals', result: { text: '今天到了 5 车', table: [{ a: 1 }], data: { n: 5 } } }], '今天到了几车', '2026-09-20') === '到了 5 车。', '2c 工具有数据：不动');
  const e2 = asst.emptyFix('这个月卖了 120 吨，共 5 车。\n可以看看别的规格。', [{ tool: 'getSales', result: { text: '没有符合条件的成交', table: [] } }], '这个月卖了多少', '2026-09-20');
  ok(/^没查到/.test(e2) && !/120|5 车/.test(e2) && /别的规格/.test(e2), '2e 工具全空：补「没查到」放第一句，无出处的业务数整句删，其余句留（' + e2.replace(/\n/g, '|') + '）');
  ok(asst.emptyFix('这个月没卖。', [{ tool: 'x', denied: true }], 'q', '2026-09-20') !== '', '2d 工具被拒也算取不到（不报错）');

  // ---------- ③ 核数拦下重答带原因 ----------
  // 问502：「本周毛利情况」名词式问法已进毛利路由（会先补调 getMargin 再重问，轮数不同），本组改用不进任何路由的问句，断言一字不松
  const i1 = await withUsers('o-bT', '本周情况怎么样', [say('毛利 8888 元。'), say('毛利 8888 元。')]);
  ok(i1.users.length >= 2 && /上一稿编了数/.test(i1.users[1]) && /「毛利 8,?888 元。」里的 8,?888 没有成本出处/.test(i1.users[1]) && /不许报毛利/.test(i1.users[1]), '3a 首答被核数拦下：重答的问句带「哪些数没出处、为什么」（问999：提示由笼统的「找不到出处」改为问197 违反原则重写的具体句，带原句、数和原因，只会更严；' + (i1.users[1] || '').slice(-80) + '）');
  const i2b = await withUsers('o-bT', '本周情况怎么样', [say('发了 777 车。'), say('发了 777 车。')]);
  ok(i2b.users.length >= 2 && /找不到出处/.test(i2b.users[1]) && /777/.test(i2b.users[1]), '3a2 首答里的数不属编数五类、被核数拦下：重答的问句带「哪些数没出处」（retryNote 一路；问999 补，3a 已改走 fabNote 一路）（' + (i2b.users[1] || '').slice(-80).replace(/\n/g, '|') + '）');
  ok(!/找不到出处/.test(i1.users[0] || ''), '3b 首答问句不带原因');
  const i2 = await run('o-bT', '本周情况怎么样', [say('毛利 8888 元。'), say('毛利 8888 元。')]);
  ok(i2.n === 2, '3c 重答仍不过：只重答一次（轮数 ' + i2.n + '），之后走原有兜底，不再来第三轮');

  // ---------- ④ 盈利与价格后处理 ----------
  const D = { 期间: '本周', 毛利元: 31800, 营收元: 417600, 先进先出成本元: 385800 };
  const p = t => PF.profitFix(t, { role: '公司领导', q: '这礼拜赚了多少', data: D, today: '2026-10-16' });
  const p1 = p('毛利 3.180 万元，本周的数。\n下一步：要不要按客户拆开看。');
  ok(/^[^。]*毛利[^。]*赚/.test(p1), '4a 第一句没有结论词：按资料毛利符号补「是赚的」，不丢第一句原词（' + p1.split('\n')[0] + '）');
  const p1b = PF.profitFix('毛利 0.800 万元。', { role: '公司领导', q: '那单赚了还是亏了', data: { 毛利元: -800 }, today: '2026-10-16' });
  ok(/亏/.test(p1b.split(/[。]/)[0]), '4a2 毛利为负补「是亏的」（' + p1b + '）');
  ok(p('不能这么算，按资料来。').indexOf('是赚的') < 0 && p('看不了这一项。').indexOf('是赚的') < 0, '4a3 第一句已有结论词、或是拒答：不补');
  const p2 = p('毛利 3.180 万元，成本 38.580 万元。\n下一步：拆开看。');
  ok(/按先进先出算/.test(p2), '4b 讲了成本和毛利没写口径：补「按先进先出算」');
  ok(p('毛利 3.180 万元，成本 38.580 万元，按先进先出算。').split('按先进先出算').length === 2, '4b2 已写口径：不重复补');
  const p3 = PF.profitFix('这车货值 8.375 万元。\n金额 83,750.00 元。\n这一项我只能看吨数，25.000 吨。', { role: '库管', q: '这车货值多少', data: {}, today: '2026-10-16' });
  ok(!/货值|金额/.test(p3) && /25\.000/.test(p3), '4c 库管答案：含货值、金额的句删，其余留（' + p3.replace(/\n/g, '|') + '）');
  const p3b = PF.profitFix('这车货值 8.375 万元。', { role: '公司领导', q: '这车货值多少', data: {}, today: '2026-10-16' });
  ok(/货值/.test(p3b), '4c2 非库管不删货值');
  const p4 = p('客户回款后再发。\n先款后货，款到才发，不做回款类。\n毛利 3.180 万元。');
  ok(!/回款/.test(p4) && /先款后货/.test(p4), '4d 删含「回款」的句；带「先款后货」的句只去禁词小句，口径留着（' + p4.replace(/\n/g, '|') + '）');
  const p5 = p('10-12 那天卖了 120 吨。\n本周毛利 3.180 万元，2026-10-16 查的。');
  ok(!/10-12/.test(p5) && /2026-10-16/.test(p5), '4e 编造日期整句删，今天的日期留（' + p5.replace(/\n/g, '|') + '）');
  // 线上整链：boss 问赚亏，调了工具后模型报了回款句和编造日期
  seed(s => { s.users.push({ _id: 'pU', _openid: 'o-pU', name: '物采', role: 'purchase', status: 'active', phoneVerified: true }); });
  // 问1089-04：工具查成功但是空表时程序直答（empty-direct），模型的话不进来；要测 profitFix 就得让毛利工具有数——出库单标已发（wxStatus done）、入库批已定价，本周毛利非空
  S.orders.find(o => o._id === 'o1').wxStatus = 'done';
  const j = await run('o-bT', '本周赚了多少', [{ call: 'getMargin', args: {} }, say('客户回款后再算。\n本周按先进先出算，毛利见表。')]);
  ok(!/回款/.test(String(j.d.text)), '4f 线上整链：盈利类答案过 profitFix，回款句被删（' + String(j.d.text).slice(0, 60).replace(/\n/g, '|') + '）');
  if (!S.orders.some(o => o._id === arrIn._id)) S.orders.push(arrIn);   // 4f 之前重 seed 过，再垫一次
  const k = await run('o-bT', '今天一共到了几车', [{ call: 'getArrivals', args: {} }, say('今天到货 1 车、25.000 吨。回款见下周。')]);
  ok(/回款/.test(String(k.d.text)), '4g 非盈利价格类问句不过 profitFix（边界不外扩）');

  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证（撤掉各自的兜底，必须有断言变红）---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2460_MUT: kk }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红：' + (r.stdout.split('\n').filter(l => /❌/.test(l)).map(l => l.replace(/^\s*❌\s*/, '')).join('；')).slice(0, 120) : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  // 2026-10-19 问085-t1 补严：反证条数只许增不许减（删掉一条反证不能靠「全红」蒙过去）
  const MIN_MUT = 13;
  if (names.length < MIN_MUT) console.log('❌ d2460 反证只剩 ' + names.length + ' 条，少于下限 ' + MIN_MUT + '（反证不许删）');
  const allRed = red === names.length && names.length >= MIN_MUT;
  console.log((allRed ? '✅' : '❌') + ' d2460 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(allRed ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
