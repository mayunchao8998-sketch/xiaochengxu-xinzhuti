// d2472 · 2026-10-17 训练第 34 轮：程序兜底补强（不跑真模型，假模型离线）
//  ① rn10/rn17/rn05 模型调用预算用尽（LLM_BUDGET，线上 40 秒）仍报「AI 连不上」：预算错误按正常预算也走路由／拒答兜底（d2470 2c／d1803 管短预算）
//  ② rn10 物采问出库，模型调了 exportFile：导出选单卡不得盖掉拒答（exDeny）；rn05 同源
//  ③ rn20 全空结果后模型仍带「0.000 万元」：emptyFix 之后再过一遍 zeroFix
//  ④ pt05/07/08/20 盈利类答后兜底（postfix.profitFix ⑥）：自己乘出来的利息总数、问句里的口语钱数「4 万」、缺毛利、成本涨→成本层涨、缺口径、超长算式复述
// 反证：D2472_MUT=<k> 重跑本文件（child），撤掉对应兜底，必须有断言变红
process.env.AI_PREROUTE = '0';   // 问321：预取改默认开后，本演练的假模型按「选工具→取数→成文」两轮编排，钉在原流程；预取流程另由 d4551 专测
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2472_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', PFX = 'cloudfunctions/ai/postfix.js';
const MUTS = {
  budget_fb: [SRV, "(err.code === 'LLM_BUDGET' && shortBudget)", "(err.code === 'LLM_BUDGET')"],
  exdeny_card: [SRV, "(o.result.file || (!exDeny && (o.result.pick || o.result.confirm || o.result.exportFail)))", "(o.result.file || (o.result.pick || o.result.confirm || o.result.exportFail))"],
  zero_after_empty: [SRV, 'if (outs.length && (asst.allEmptyOuts(outs) || asst.allZeroOuts(outs))) text = asst.zeroFix(text);', ''],
  zero_allzero: [SRV, '(asst.allEmptyOuts(outs) || asst.allZeroOuts(outs))) text', '(asst.allEmptyOuts(outs))) text'],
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
    if (MUT === 'exdeny_card') t2 = t2.split("if (name === 'exportFile' && !history.length").join("if (false && name === 'exportFile' && !history.length");
    // 第 52 轮：fix52 里有同功能的通用规则（A 口径补先进先出），撤老兜底的反证要先把它也撤掉才看得出
    if (MUT === 'pf_fifo') t2 = t2.split("if (!/先进先出/.test(t) && /成本|毛利|进价|采购价|均价|货值|账面/.test(t) && !/额度|预付/.test(q)) {").join("if (false) {");
    // 第 56 轮 056-③：答后按资料补「在库按先进先出算」与老兜底同功能，撤老兜底的反证要连它一起撤才看得出（085-t1）
    if (MUT === 'pf_fifo') t2 = t2.split("if (!keeper && !/先进先出/.test(t) && /在库|有货|库存|现货|库里|仓里|成本|毛利|赚|亏/.test(q) && /先进先出/.test(JSON.stringify(data || ''))").join("if (false && !keeper && !/先进先出/.test(t) && /在库|有货|库存|现货|库里|仓里|成本|毛利|赚|亏/.test(q) && /先进先出/.test(JSON.stringify(data || ''))");
    // 第 62／63 轮 finalFit：口径被前面删句删掉时补回「按先进先出算。」同功能，撤老兜底的反证要连它一起撤才看得出（10-19 修红）
    if (MUT === 'pf_fifo') { const fa = "if (!pureRef && !/keeper|库管/.test(role) && !/先进先出/.test(t) && /成本|毛利|进价|采购价|均价|货值|账面/.test(t.split(/下一步/)[0])"; if (t2.indexOf(fa) >= 0) t2 = t2.split(fa).join('if (false && ' + fa.slice(4)); }
    return t2;
  };
}
const { ai, as, seed, fake, S, asst } = require('./d2050_common');
const PF = require('../cloudfunctions/ai/postfix.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  seed(s => { s.users.push({ _id: 'pU', _openid: 'o-pU', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '公司领导' }); });
  const rec = {};
  const say = t => ({ say: t });
  const run = async (openid, q, script) => {
    rec.n = 0; fake(script, rec); as(openid);
    const r = await ai.main({ action: 'assistant', question: q, history: [] });
    const lg = S.ailogs[S.ailogs.length - 1] || {};
    return { r, d: r.data || {}, tools: (lg.toolArgs || []).map(x => x.tool), n: rec.n, lg };
  };
  const bud = () => ({ throw: Object.assign(new Error('模型调用超时（总预算用尽）'), { code: 'LLM_BUDGET' }) });
  // ① 预算错误（正常预算）：物采问出库 → 程序直说看不了；业务经理问本月出库 → 路由兜底
  const a1 = await run('o-pU', '近一个月发给各客户的车都拉走多少吨', [bud(), say('不该被调用')]);
  ok(a1.r.ok !== false && /看不了/.test(String(a1.d.text)) && !/连不上/.test(String(a1.d.text)), '1a 物采问出库、模型预算用尽：直说看不了，不报连不上（' + String(a1.d.text).slice(0, 40).replace(/\n/g, '|') + '）');
  // 问1089-12：1a 的问法如今被 denyhard 进模型前拦下（0 次模型调用），撤不掉预算兜底也不变红；补一句 denyhard 不认、只有路由类别认得的口语，让预算兜底这一层仍有反证
  const a1x = await run('o-pU', '这个月一共发了几车', [bud(), bud(), bud(), say('不该被调用')]);
  ok(a1x.r.ok !== false && String(a1x.d.text) === asst.DENY_TEXT && !/连不上/.test(String(a1x.d.text)) && a1x.n >= 1 && a1x.lg.routed === 'denied:fallback', '1a2 物采口语问出库、模型预算用尽：走的是预算兜底层（routed=denied:fallback），不是事后拒答句顶替出同一句（routed=' + a1x.lg.routed + '）');
  const a2 = await run('o-bT', '这个月出了几车', [bud(), say('不该被调用')]);
  ok(a2.r.ok !== false && !/连不上/.test(String(a2.d.text)) && a2.tools.indexOf('getOutbound') >= 0, '1b 领导问本月出库、预算用尽：路由兜底直查，不报连不上');
  // ② 物采问出库，模型调 exportFile：不得出选单卡盖掉拒答
  const llm = require('./d2050_common').llm; llm._setBudgetMs(5500);   // 剩余预算不足 6 秒：问法路由里「没说导出就不算 exportFile」那步不跑（真模型慢到快用尽时的情形，rn10 实测）
  const b1 = await run('o-pU', '近一个月发给各客户的车都拉走多少吨，整理个台账文件看看', [{ call: 'exportFile', args: { kind: 'tracks' } }, say('这一项您这个岗位看不了，出库数据找业务经理。')]);
  llm._setBudgetMs(0);
  ok(/看不了/.test(String(b1.d.text)) && !b1.d.pick && !b1.d.confirm && !/勾选|可导/.test(String(b1.d.text)), '2a 物采问出库、模型调了 exportFile 且预算快用尽：回答仍是「看不了」，不被导出勾选卡盖掉（' + String(b1.d.text).slice(0, 40).replace(/\n/g, '|') + '）');
  // 问1089-12：问502（11-03）起「出库明细／流水」由 denyhard 进模型前硬拦，物采明说导出出库流水也先拒答——比原先「exportFile 照旧走」更严，按现行重钉
  const b2 = await run('o-pU', '把近一个月出库流水导出成表格', [{ call: 'exportFile', args: { kind: 'flow' } }, say('好的')]);
  ok(b2.r.ok !== false && String(b2.d.text) === asst.DENY_TEXT && b2.tools.indexOf('exportFile') < 0 && b2.n === 0, '2b 物采明说导出出库流水：进模型前程序硬拦，直说看不了，不调 exportFile（问502）');
  // 边界不外扩：本岗位有权限的类别（入库流水）明说导出，exportFile 照旧走
  const b2x = await run('o-pU', '把近一个月入库流水导出成表格', [{ call: 'exportFile', args: { kind: 'flow' } }, say('好的')]);
  ok(b2x.r.ok !== false && b2x.tools.indexOf('exportFile') >= 0 && String(b2x.d.text) !== asst.DENY_TEXT, '2b2 物采明说导出入库流水：exportFile 照旧走（边界不外扩）');
  // ③ 工具有结果但数全是零：回答里的零值小句去掉
  const c1 = asst.zeroFix('这个月没有成交，销售额 0.000 万元。');
  ok(!/0\.000\s*万元/.test(c1), '3a zeroFix 本身：零值小句去掉（' + c1 + '）');
  ok(asst.allZeroOuts([{ tool: 'getBizSummary', result: { data: { asOf: '2026-09-20 10:00', sale: 0, gross: 0, from: '2020-01-01' }, table: [{ 吨: '0.000' }] } }]) === true && asst.allZeroOuts([{ tool: 'x', result: { data: { sale: 12 } } }]) === false, '3b allZeroOuts：只有日期、取数时间和零 → 是；有非零数 → 否');
  const T3 = '2020年1月没有成交，销售额 0.000 万元，毛利 0.000 万元。';
  const c2 = await run('o-bT', '2020年1月经营汇总，卖了多少钱，赚了多少', [{ call: 'getBizSummary', args: { start: '2020-01-01', end: '2020-01-31' } }, say(T3), say(T3)]);
  ok(!/0\.000\s*万元/.test(String(c2.d.text)) && /没有成交/.test(String(c2.d.text)), '3c 线上整链：经营汇总一排 0.000，回答不带零值小句、仍说「没有成交」（' + String(c2.d.text).slice(0, 40) + '）');
  // ④ 盈利类答后兜底
  const p8b = PF.profitFix('每天利息 5.00 元。', { role: '公司领导', q: 'x', data: { 口径: { 压库利息元每吨每天: 0.45 }, 吨: 25 }, today: '2026-10-16' });
  ok(/5\.00\s*元/.test(p8b), '4b 乘不出来的数不动（' + p8b + '）');
  const p20b = PF.profitFix('毛利1.500万元。', { role: '公司领导', q: '上周赚了 1.5 万吗', data: { 上周: { 毛利万元: 1.5, 毛利元: 15000 } }, today: '2026-10-16' });
  ok(/1\.500万元/.test(p20b), '4d 问句里的数资料里有：不动（' + p20b + '）');
  const D7 = { 先进先出成本元: 193400, 毛利元: 10600, 营收元: 204000 };
  const p7b = PF.profitFix('成本 193,400.00 元，毛利 10,600.00 元。', { role: '业务经理', q: 'x', data: D7, today: '2026-10-16' });
  ok((p7b.match(/10,600\.00/g) || []).length === 1, '4f 已写毛利：不重复补');
  const D5 = { 上期: { 成本层元每吨: 3225 }, 本期: { 成本层元每吨: 3290 } };
  const ps = PF.profitFix('成本 3290.00－3225.00＝65.00。', { role: '运维', q: 'x', data: D5, today: '2026-10-16' });
  ok(/3290\.00－3225\.00＝65\.00/.test(ps), '4i 不超长、或结果前文没出现：算式不动');

  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证（撤掉各自的兜底，必须有断言变红）---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2472_MUT: kk }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红：' + (r.stdout.split('\n').filter(l => /❌/.test(l)).map(l => l.replace(/^\s*❌\s*/, '')).join('；')).slice(0, 120) : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  // 2026-10-19 问085-t1 补严：反证条数只许增不许减（删掉一条反证不能靠「全红」蒙过去）
  const MIN_MUT = 4; // 问379：7 条按题反证（pf_*）随对应补丁退场，下限 11→4
  if (names.length < MIN_MUT) console.log('❌ d2472 反证只剩 ' + names.length + ' 条，少于下限 ' + MIN_MUT + '（反证不许删）');
  const allRed = red === names.length && names.length >= MIN_MUT;
  console.log((allRed ? '✅' : '❌') + ' d2472 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(allRed ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
