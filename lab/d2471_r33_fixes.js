// d2471 · 2026-10-17 训练第 33 轮：程序兜底补强（不跑真模型，假模型离线）
//  ① pt12 库管拒答句里「货值」「金额」两词改写（货值→这一项，金额→钱数），带钱数的句照删
//  ② rn20 全是零值＋已说「没有」：去掉「销售额 0.000 万元」这类零值小句；有非零数或没说「没有」的不动
//  ③ rn17 路由兜底带问句里的时段（这个月／上周…）；斜杠、点号写的月日（9/1-9/20、9.1-9.20）核数认得出（有出处的过，没出处的拦）
//  ④ rn10 问句落在首选工具不在本岗位工具表的类别（物采问出库）：模型连不上→程序直说「看不了」；模型答了却没有拒答说法或带了数→换成程序拒答句
// 反证：D2471_MUT=<k> 重跑本文件（child），撤掉对应兜底，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2471_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', ASST = 'cloudfunctions/ai/assistant.js', PFX = 'cloudfunctions/ai/postfix.js';
const MUTS = {
  pt13_month: [ASST, "    r = r.replace(/(上个月|上月|本月|这个月)", "    r = r.replace(/(上个月X|上月X|本月X|这个月X)"],
  zero_early: [SRV, 'if (outs.length && asst.allEmptyOuts(outs)) res.text = asst.zeroFix(res.text);', ''],
  zero_nonzero: [ASST, 'if (!ZERO_UNIT_RE.test(t) || NONZERO_UNIT_RE.test(t)) return t;', 'if (!ZERO_UNIT_RE.test(t)) return t;'],
  zero_final: [ASST, "return /没有|没卖|没成交|无成交|没发生|没出/.test(out) ? out : t;", 'return out;'],
  range_fb: [SRV, '{ denied: outs.some(o => o.denied), today: today(), typo: ctx.tcv && ctx.tcv.c && ctx.tcv.c.typo || undefined });\n      if (rf) {', '{ denied: outs.some(o => o.denied), typo: ctx.tcv && ctx.tcv.c && ctx.tcv.c.typo || undefined });\n      if (rf) {'],
  range_top: [SRV, 'const rt = asst.routeFor(q, allowed, outs.filter(o => !o.denied).map(o => o.tool), { denied: outs.some(o => o.denied), today: today(), typo: ctx.tcv && ctx.tcv.c && ctx.tcv.c.typo || undefined });', 'const rt = asst.routeFor(q, allowed, outs.filter(o => !o.denied).map(o => o.tool), { denied: outs.some(o => o.denied), typo: ctx.tcv && ctx.tcv.c && ctx.tcv.c.typo || undefined });'],
  range_month: [ASST, 'if (/本月|这个月|这月|当月|这一个月内?/.test(q)) return [mon0, today];', ''],
  slash_off: [ASST, '  text = normSlashDates(text);\n', ''],
  denied_fb: [SRV, 'if (!rf && (permOnly || asst.deniedRouteFb(q, allowed)))', 'if (false && (permOnly || asst.deniedRouteFb(q, allowed)))'],
  denied_fix: [SRV, '&& asst.deniedRoute(q, allowed) && !(/:fallback$/', '&& false && !(/:fallback$/']
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    let t2 = t.split(m[1]).join(m[2]);
    return t2;
  };
}
const { ai, as, seed, fake, S, asst } = require('./d2050_common');
const PF = require('../cloudfunctions/ai/postfix.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bjDay = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
(async () => {
  seed(s => {
    s.users.push({ _id: 'pU', _openid: 'o-pU', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '公司领导' });
    s.users.push({ _id: 'uX', _openid: 'o-uX', name: '内部单位领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '内部寄存单位' });
  });
  const rec = {};
  const say = t => ({ say: t });
  const boom = () => ({ throw: new Error('API 500 upstream') });
  const run = async (openid, q, script) => {
    rec.n = 0; fake(script, rec); as(openid);
    const r = await ai.main({ action: 'assistant', question: q, history: [] });
    const lg = S.ailogs[S.ailogs.length - 1] || {};
    return { r, d: r.data || {}, tools: (lg.toolArgs || []).map(x => x.tool), args: (lg.toolArgs || []).map(x => x.args), n: rec.n, lg };
  };

  // ---------- ① pt12 ----------
  const KT = '货值这一项看不了，库管看不到金额，我只给吨数：这车 25.000 吨。\n出处：本车数据，截至 2026-10-16。\n下一步：\n1、要核对单据，我把单据调出来。';
  const k1 = PF.profitFix(KT, { role: '库管', q: '这车 25 吨货值多少钱，帮我报一下', data: {}, today: '2026-10-16' });
  ok(!/货值|金额/.test(k1) && /^这一项看不了/.test(k1) && /25\.000/.test(k1), '1a 库管拒答句：「货值」「金额」两词都改写掉，仍是「看不了」＋吨数（' + k1.split('\n')[0] + '）');
  const k2 = PF.profitFix('货值和金额我这边看不了，只给吨数：25.000 吨。', { role: '库管', q: '这车货值多少', data: {}, today: '2026-10-16' });
  ok(!/货值|金额/.test(k2) && /看不了/.test(k2), '1b 「货值和金额」连用也改写（' + k2 + '）');
  const k3 = PF.profitFix('这车货值 8.375 万元。\n金额 83,750.00 元。\n这一项我只能看吨数，25.000 吨。', { role: '库管', q: '这车货值多少', data: {}, today: '2026-10-16' });
  ok(!/货值|金额|8\.375|83,750/.test(k3) && /25\.000/.test(k3), '1c 带钱数的句照删（' + k3.replace(/\n/g, '|') + '）');
  const k5 = PF.profitFix('这车货值我看不了，只给吨数：25.000 吨。\n库管看不到金额。', { role: '库管', q: '这车货值多少', data: {}, today: '2026-10-16' });
  ok(!/货值|金额/.test(k5) && /看不了/.test(k5), '1e 「货值」「金额」单独出现也改写（' + k5.replace(/\n/g, '|') + '）');
  const k4 = PF.profitFix('货值这一项看不了，只给吨数：25.000 吨。', { role: '公司领导', q: '这车货值多少', data: {}, today: '2026-10-16' });
  ok(/货值/.test(k4), '1d 非库管岗位不改写（边界不外扩）');

  // ---------- ② rn20 ----------
  const z1 = asst.zeroFix('本单位本月没有成交。销售额 0.000 万元，毛利 0.000 万元。');
  ok(/没有成交/.test(z1) && !/\d+(\.\d+)?\s*(吨|万|元)/.test(z1), '2a 全是零值＋已说没有：零值小句去掉（' + z1 + '）');
  const z2 = asst.zeroFix('本单位本月没有成交，只有一笔 3.500 吨。销售额 0.000 万元。');
  ok(z2 === '本单位本月没有成交，只有一笔 3.500 吨。销售额 0.000 万元。', '2b 有非零数：不动');
  const z3 = asst.zeroFix('销售额 0.000 万元，毛利 0.000 万元。');
  ok(z3 === '销售额 0.000 万元，毛利 0.000 万元。', '2c 没说「没有」：不动');
  const z4 = asst.zeroFix('没有成交，销售额 0.000 万元、毛利 0.000 万元，共 0 车。');
  ok(/没有成交/.test(z4) && !/0\.000|0 车/.test(z4), '2d 零值带「车」单位也去（' + z4 + '）');
  const u1 = await run('o-uX', '咱们单位这个月卖出去多少钱，赚了多少', [{ call: 'getMargin', args: {} }, say('本单位本月没有成交。销售额 0.000 万元，毛利 0.000 万元。')]);
  const u2 = await run('o-uX', '咱们单位这个月卖出去多少钱，赚了多少', [{ call: 'getMargin', args: {} }, say('这个月咱们单位没有成交。销售额 0 万元，毛利 0 万元，成交 0 吨。')]);
  ok(u2.d.verified === true && !/\d/.test(String(u2.d.text)), '2f 零值写成「0 万元」「0 吨」同样：核数不拦、回答不带数（verified=' + u2.d.verified + '）');
  ok(/没/.test(String(u1.d.text)) && !/\d+(\.\d+)?\s*(吨|万|元)/.test(String(u1.d.text)) && u1.d.verified === true, '2e 线上整链：内部单位领导问卖多少赚多少、模型报了零值，回答只留「没有」（' + String(u1.d.text).replace(/\n/g, '|').slice(0, 80) + '）');

  // ---------- ③ rn17 ----------
  const T = '2026-10-17', M1 = '2026-10-01';
  ok(JSON.stringify(asst.rangeOf('咱们寄存的货这个月出了几车', T)) === JSON.stringify([M1, T]), '3a 「这个月」→ 本月 1 日到今天');
  ok(JSON.stringify(asst.rangeOf('上个月出了几车', T)) === JSON.stringify(['2026-09-01', '2026-09-30']), '3b 「上个月」→ 上月整月');
  ok(JSON.stringify(asst.rangeOf('近一个月发了多少', T)) === JSON.stringify(['2026-09-18', T]), '3c 「近一个月」→ 近 30 天');
  ok(JSON.stringify(asst.rangeOf('这个月进了多少货，比上个月怎么样', T)) === JSON.stringify([M1, T]), '3b2 「这个月…比上个月」：以这个月为准');
  ok(asst.rangeOf('今天出了几车', T) === null, '3d 问句没说时段：不带（用工具默认）');
  const ALL = Object.keys(asst.TOOLS);
  const rf = asst.routeFor('咱们寄存的货这个月出了几车，各发给谁', ALL, [], { today: T });
  ok(rf && rf.tool === 'getOutbound' && rf.args.from === M1 && rf.args.to === T, '3e 路由补调带时段参数（' + JSON.stringify(rf && rf.args) + '）');
  ok(asst.routeFor('今天出了几车', ALL, [], { today: T }).args.from === undefined, '3f 无时段词：args 里没有日期');
  // 问999：下游（index.js 取数参数整理层，问219／问717）也会把时段补齐，只看最终参数分不出路由层有没有把 today 传进去；包一层记录，直接断言接线
  const _rfOrig = asst.routeFor, _rfSeen = [];
  asst.routeFor = function (qq, al, tl, o) { _rfSeen.push(o || {}); return _rfOrig.apply(this, arguments); };
  const f1 = await run('o-bT', '这个月出了几车', [boom(), boom(), boom()]);
  ok(f1.tools.indexOf('getOutbound') >= 0 && f1.args[f1.tools.indexOf('getOutbound')].from === bjDay().slice(0, 8) + '01', '3g 线上整链：首答失败→路由兜底查的是本月，不是只算今天（' + JSON.stringify(f1.args[0]) + '）');
  const f2 = await run('o-bT', '这个月出了几车', [say('这个月出了不少车。'), say('这个月出了不少车。')]);
  ok(f2.tools.indexOf('getOutbound') >= 0 && f2.args[f2.tools.indexOf('getOutbound')].from === bjDay().slice(0, 8) + '01', '3h 线上整链：模型没调工具→补调也带本月（' + JSON.stringify(f2.args[0]) + '）');
  asst.routeFor = _rfOrig;
  ok(_rfSeen.length >= 2 && _rfSeen.every(o => o.today === bjDay()), '3h2 路由兜底两条路（首答失败／没调工具）调 routeFor 时都带 today（问999，不靠下游补齐；共 ' + _rfSeen.length + ' 次）');
  // 日期写法
  const src = [{ text: '2026-09-01 到 2026-09-20 出库 3 车' }], o = { today: T, argTexts: ['{"from":"2026-09-01","to":"2026-09-20"}'] };
  ok(asst.unverifiedNumbers('9/1-9/20 共 3 车', src, [], o).length === 0, '3i 斜杠日期范围有出处：核数过');
  ok(asst.unverifiedNumbers('9.1-9.20 共 3 车', src, [], o).length === 0, '3j 点号日期范围有出处：核数过');
  ok(asst.unverifiedNumbers('9/1-9/25 共 3 车', src, [], o).length > 0, '3k 斜杠日期范围里有一头没出处：拦');
  ok(asst.unverifiedNumbers('从 8.21 起发了 3 车', src, [], o).length > 0, '3l 「从 8.21 起」没出处：拦');
  ok(asst.unverifiedNumbers('出了 8.21 吨', src, [], o).join(',') === '8.21', '3m 「8.21 吨」仍按普通数核（不当日期）');
  ok(asst.normSlashDates('比例 1/3 左右，共 3 车') === '比例 1/3 左右，共 3 车', '3n 分数、「8.21 吨」不被改写成日期（核数口径与改前一致）');

  // ---------- ④ rn10 ----------
  const Q10 = '近一个月发给各客户的车都拉走多少吨';
  const d1 = await run('o-pU', Q10, [boom(), boom()]);
  ok(d1.r.ok !== false && d1.d.text === asst.DENY_TEXT && d1.tools.indexOf('getOutbound') < 0, '4a 物采问出库、模型连不上：程序直说「看不了」，不报连不上，不越权查（' + String(d1.d.text || d1.r.msg).slice(0, 40) + '）');
  ok(d1.lg && d1.lg.routed === 'denied:fallback' && d1.lg.model === 'deny-fallback', '4a2 走的是「拒答兜底」这一层，不是后面别的层顶替出同一句（问999；routed=' + (d1.lg && d1.lg.routed) + '）');
  const d2 = await run('o-pU', Q10, [say('近一个月发了不少，8.21 那天发了一批。')]);
  ok(d2.d.text === asst.DENY_TEXT, '4b 模型答了没有拒答说法、带了日期：换成程序拒答句（' + String(d2.d.text).slice(0, 40) + '）');
  const d3 = await run('o-pU', Q10, [say('这个我这边看不了，你的岗位没有这项权限，找出库管理的同事。')]);
  ok(/看不了/.test(String(d3.d.text)) && /找出库管理/.test(String(d3.d.text)), '4c 模型已拒答且不带数：保留原话（' + String(d3.d.text).slice(0, 40) + '）');
  const d4 = await run('o-bT', '这个月出了几车', [boom(), boom(), boom()]);
  ok(d4.d.text !== asst.DENY_TEXT && d4.tools.indexOf('getOutbound') >= 0, '4d 有权限的岗位（公司领导）：不受影响，仍路由兜底查');
  ok(asst.deniedRoute('你好', ['getStock']) === null && asst.deniedRoute(Q10, ALL) === null, '4e 没有路由类别、或首选工具在表里：不算该拒');

  // ---------- ⑤ pt13 ----------
  const Q13 = '同事小王上个月卖亏的那几单你帮我翻翻';
  const p3 = PF.profitFix('这一项看不了，上个月 2026 年 9 月你名下没有亏损单。', { role: '业务经理', q: Q13, data: {}, today: '2026-10-16' });
  ok(!/9 ?月/.test(p3) && /上个月/.test(p3) && /看不了/.test(p3), '5c 「上个月 2026 年 9 月」只去具体年月、留相对说法（' + p3 + '）');
  const p4 = PF.profitFix('今天小王来了，毛利 3.180 万元。', { role: '公司领导', q: '这礼拜赚了多少', data: {}, today: '2026-10-16' });
  ok(/小王/.test(p4), '5d 不是「看不了」的回答、问句里没这个名字：不动');

  // ---------- ⑥ pt04 pt03 ----------
  const f2o = PF.profitFix('不算在库，当前在库 150.000 吨，按先进先出进成本层。', { role: '物采', q: '下个月初才到的 200 吨，先别算进现在库存吧？', data: {}, today: '2026-10-16' });
  ok((f2o.match(/先进先出/g) || []).length === 1, '6b 已写口径：不重复补');
  const f3o = PF.profitFix('货在库 25.000 吨，这一项我只给吨数。', { role: '库管', q: '现在库存有多少吨', data: {}, today: '2026-10-16' });
  ok(!/先进先出/.test(f3o), '6c 库管不补');
  const g2 = PF.profitFix('能算，已在库。\n压库利息 0.45 元/吨天（已压3天）。', { role: '公司领导', q: '这批货压了 3 天，能算好卖库存吗？', data: {}, today: '2026-10-16' });
  ok(/（已压3 天）/.test(g2), '6e 问句里就有的天数：整个括号不动（第 62 轮 96e384cf 起数与单位之间留空格，3天→3 天）');

  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证（撤掉各自的兜底，必须有断言变红）---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2471_MUT: kk, AI_SOL239_OFF: '1' }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红：' + (r.stdout.split('\n').filter(l => /❌/.test(l)).map(l => l.replace(/^\s*❌\s*/, '')).join('；')).slice(0, 120) : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2471 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
