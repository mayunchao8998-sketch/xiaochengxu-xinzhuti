// -*- coding: utf-8 -*-
// d3240 · 问088 L017／L034／L041／L042／L043／L143／L164／L166 云函数侧。
// L034／L041／L042 纯展示直接开；L017／L043／L143／L164／L166 带开关（ambRead／sumDim／pickIntent／revLevel／weekPart，默认关）。
// 反证：撤掉对应实现后断言变红；撤掉开关判断（全开）后「开关关」断言变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const L = require('./lib_d313x');
const AF = 'cloudfunctions/ai/ansfmt.js', WP = 'cloudfunctions/ai/weekpart.js';
if (process.env.MUT !== 'noflag' && process.env.MUT !== 'failfm') L.mutate({
  noscope: [AF, 'if (!isFull(me)) return null;', ''],
  noest: [AF, "return est || /^约/.test(s) ? 'est' : 'ok';", "return 'ok';"],
  nonone: [AF, "if (!s || s === '—' || s === '-') return 'none';", ''],
  nosecmiss: [AF, 'srcMiss: !ids.length', 'srcMiss: false'],
  nosum: [AF, ') ? v : NONE;', ") ? v : '';"],
  noamb: [AF, "if (AMB_TOOLS.indexOf(name) < 0) return null;", ''],
  nopick: [AF, "const pickExplicit = q => PICK_RE.test(String(q || '').replace(NOT_PICK_RE, ''));", 'const pickExplicit = q => true;'],
  nopickword: [AF, "String(q || '').replace(NOT_PICK_RE, '')", "String(q || '')"],
  rawnum: [AF, 'v === NONE ? NONE : String(v).slice(0, 16)', 'NONE'],
  hangseg: [WP, 'await Promise.race([s.f(), new Promise', 'await Promise.race([s.f(), 0 && new Promise'],
  noedit: [AF, "const noEdit = q => NOEDIT_RE.test(String(q || ''))", "const noEdit = q => false && NOEDIT_RE.test(String(q || ''))"],
  notimeout: [WP, 'if (now() - t0 >= maxMs) {', 'if (false) {']
});
const { S, as, load } = require('./load');
const { seed } = require('./aieval/seed');
const llm = require('../cloudfunctions/ai/llm.js'), FAST = require('../cloudfunctions/ai/fastpath.js');
const A = require('../cloudfunctions/ai/ansfmt.js'), W = require('../cloudfunctions/ai/weekpart.js');
const T = '2026-09-20';

// ---- 纯函数 ----
const bossT = { role: 'boss', orgUnit: '公司领导' }, bossTrade = { role: 'boss', orgUnit: '贸易分公司' }, bossE = { role: 'boss', orgUnit: '电商分公司' };
const mOuts = [{ tool: 'getMargin', args: {}, result: { text: 'x', table: [] } }];
const sc1 = A.scope(bossT, mOuts, T);
L.ok(sc1 && sc1.map(x => x.k + '=' + x.v).join() === '期间=本月,成本口径=FIFO,在途=不含', '1 L034 公司领导问毛利：期间、成本口径、在途三格 ' + JSON.stringify(sc1));
L.ok(A.scope(bossTrade, [{ tool: 'getStockValue', args: {}, result: { text: 'x' } }], T)[0].v === '截至今日', '2 L034 贸易分公司领导问货值：期间＝截至今日');
L.ok(A.scope(bossE, mOuts, T) === null && A.scope({ role: 'sales' }, mOuts, T) === null && A.scope({ role: 'keeper' }, mOuts, T) === null, '3 L034 内部单位领导、业务、库管不出口径格');
L.ok(A.scope(bossT, [{ tool: 'getBizSummary', args: { start: '2026-09-14', end: '2026-09-20' }, result: { text: 'x' } }], T)[0].v === '9月14日至9月20日', '4 L034 自定区间照写起止日');
L.ok(A.scope(bossT, [{ tool: 'getStock', args: {}, result: { text: 'x' } }], T) === null, '5 L034 非毛利货值类工具不出');
const tg = A.tags([{ tool: 't', result: { data: { cells: [{ k: '甲', v: '1.000' }, { k: '乙', v: '2.000', est: true }, { k: '丙', v: '—' }] } } }]);
L.ok(tg['甲'] === 'ok' && tg['乙'] === 'est' && tg['丙'] === 'none', '6 L041 三档：已查到、估算、没查到 ' + JSON.stringify(tg));
const sec1 = A.sections('本月毛利 128.350 万元。未含在途 12.000 吨。', { a: ['JS-1012-02', 'CK-1012-07'] }, null);
L.ok(sec1.concl === '本月毛利 128.350 万元' && sec1.srcs.length === 2 && !sec1.srcMiss && sec1.lim === '未含在途 12.000 吨' && !sec1.limMiss, '7 L042 四段齐全：结论、出处两个单号、局限 ' + JSON.stringify(sec1));
const sec2 = A.sections('本月毛利 128.350 万元。', {}, null);
L.ok(sec2.srcMiss === true && sec2.limMiss === true && sec2.srcs.length === 0, '8 L042 缺出处、缺局限：下发最终态（出处、局限都标未取到） ' + JSON.stringify(sec2));
const sm = A.sumFill('对方：某某钢构\n期间：本月\n提货单数：2\n提货：86.4 吨\n回款：29.808 万元\n最近回款：10-15\n结算方式：先款后货', '某某钢构 往来摘要');
L.ok(sm && !sm.kv2.find(x => x.k === '合同到期') && !JSON.stringify(sm).includes('未提及') && sm.cells[1].v === '86.400' && sm.cells[0].k === '提货单数（单）' && sm.cells[2].v === '29.808', '9 L043 往来摘要：缺项整项不出（审核裁定-3），吨万元三位 ' + JSON.stringify(sm && sm.kv2));
const sm2 = A.sumFill('合同号：HT-2026-018\n规格：三级螺纹 25\n数量：500 吨\n单价：3450 元\n结算方式：先款后货', '某某钢构 合同摘要');
L.ok(!sm2.cells.find(c => c.k === '预付（万元）') && !JSON.stringify(sm2).includes('未提及') && sm2.cells[1].v === '3,450.00' && !sm2.kv2.find(x => x.k === '违约条款'), '10 L043 合同摘要：预付、期限、违约条款整项不出，单价元两位千分位 ' + JSON.stringify(sm2.cells));
L.ok(A.sumFill('随便聊聊', '某某钢构 往来摘要') === null && A.sumKind('库存多少') === '', '11 L043 不是摘要问句、没有维度行不动');
const am = A.ambOf('getStock', 'Φ25', '是Φ25×9000还是Φ25×12000？', '三级螺纹 Φ25 还有多少');
L.ok(am && am.by === '规格 Φ25×9000' && am.chips[0].t === '换成 Φ25×12000' && /Φ25×12000/.test(am.chips[0].q), '12 L017 含糊只读：先按最可能理解、给「换成」胶囊 ' + JSON.stringify(am));
L.ok(A.ambOf('draftPlan', 'Φ25', '是Φ25×9000还是Φ25×12000？', 'x') === null && A.ambOf('exportFile', 'Φ25', '是Φ25×9000还是Φ25×12000？', 'x') === null, '13 L017 写单据、导出的仍先问');
L.ok(A.pickExplicit('提 三级螺纹 25 二十吨') && !A.pickExplicit('三级螺纹 25 还有多少'), '14 L143 明说「提」才算');
L.ok(A.noEdit('把 Φ25×9000 库存减 20 吨') && A.noEdit('核减库存') && A.noEdit('帮我改单') && !A.noEdit('库存减少了多少') && !A.noEdit('核减了多少吨'), '15 L164 改单、核减库存拦下，读数问句不拦');
const cf = A.cfmExport({ fileName: '结算明细.xlsx', rows: 3 }, '10-19 09:41');
L.ok(cf.title === '确认导出' && cf.kv.map(x => x.k).join() === '文件,行数,数据截至' && cf.kv[1].v === '3 行', '16 L164 导出确认：文件、行数、数据截至 ' + JSON.stringify(cf.kv));
let clk = 0;
(async () => {
  const r3 = await W.run([['价格研判', 1], ['库存研判', 1], ['客户研判', 1], ['回款研判', 1]].map(x => ({ n: x[0], f: async () => { clk += x[0] === '客户研判' ? 100000 : 60000; return '好'; } })), { now: () => clk, maxSec: 180 });
  L.ok(r3.cells[0].v === '3' && r3.cells[1].v === '1' && r3.cells[2].v === '220' && r3.chip && r3.chip.t === '补做回款研判' && r3.parts[3].state === 'miss', '17 L166 到点交已有部分：3 完成、1 未完成、用时 220 秒、补做回款研判 ' + JSON.stringify(r3.cells) + JSON.stringify(r3.chip));
  clk = 0;
  const r4 = await W.run([['价格研判'], ['库存研判'], ['客户研判'], ['回款研判']].map(x => ({ n: x[0], f: async () => { clk += 40000; return '好'; } })), { now: () => clk });
  L.ok(r4.cells[0].v === '4' && r4.cells[1].v === '0' && !r4.chip && !r4.partial, '18 L166 四段全完成：不出补做胶囊');
  L.ok(W.nameOf('补做回款研判') === '回款研判' && W.nameOf('回款研判') === '', '19 L166 补做口令只认「补做X研判」');

  // ---- 端到端 ----
  let TOOL = 'getMargin', ARGS = '{}', SAY = '', SYS = '';
  llm._setModel(async p => {
    const sys = String(p.messages[0].content);
    if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
    SYS = p.messages.map(m => String(m.content || '')).join('\n') + String(p.system || '') + String(p.skill || '') + String(p.guide || '');
    const hasTool = p.messages.some(m => m.role === 'tool');
    const msg = hasTool ? { role: 'assistant', content: SAY } : TOOL ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: TOOL, arguments: ARGS } }] } : { role: 'assistant', content: SAY };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
  });
  const UNW = process.env.MUT === 'noflag';
  // 问583 反证：MUT=failfm 撤回问556 A（校对失败照旧走完整回包），20a 必红
  const real = process.env.MUT === 'failfm' ? load('cloudfunctions/ai/index.js', { replace: [{ from: 'if (ctx.reviseFail) return done(require(\'./failpay.js\').build(', to: 'if (false) return done(require(\'./failpay.js\').build(' }] }) : load('cloudfunctions/ai/index.js', UNW ? { replace: ['ambRead', 'sumDim', 'pickIntent', 'revLevel', 'weekPart'].map(k => ({ from: k + ': c.' + k + ' === true', to: k + ': true' })).concat(['ambRead', 'pickIntent', 'revLevel', 'weekPart'].map(k => ({ from: 'ctx.' + k + ' = cfg.' + k + ' === true', to: 'ctx.' + k + ' = true' }))).concat([{ from: 'if (cfg.sumDim === true) {', to: 'if (true) {' }]) } : undefined);
  const ask = async (who, tool, args, say, q, flags) => {
    seed(S); FAST.clear(); as(who); TOOL = tool; ARGS = args; SAY = say; SYS = '';
    Object.assign(S.aiconfig[0], flags || {});
    const r = await real.main({ action: 'assistant', question: q, history: [] });
    return { d: (r && r.data) || r || {}, sys: SYS };
  };
  // 2026-10-23 合并后修红（问092-22）：问089-2 起经营数字由程序算成品（模型那句 12.000 万元因对不上工具数被换掉），所以结论不再是模型原句；改验「结论＝最终回答首句」且带着种子数据真算出的毛利 -11760 元（比原先只认一个常量更严）
  const g1 = await ask('o-bT', 'getMargin', '{}', '本月毛利 12.000 万元。', '本月毛利多少');
  // 问583：问556 A（11-04 21:20 用户令「开工」，台账问556 裁定；提交 1cb4ee0ba）定校对失败只出失败回包（failpay.js 白名单），数格、出处、口径块一律不出。
  //   原 20 要求「首句＝校对失败固定句」同时「带口径三格和四段」，与问556 A 自相矛盾（正是问556 用户批的「通过了还是没通过」）；照口径拆成两条，判据不松：
  //   20a 校对失败（问666 后：工具成品句＋数据行在手 → 骨架答，不再出失败回包）：带程序真算的 -11,760.00 元、不是失败一行、不标 revFail、模型那句 12.000 万元不放行（verified=false）；
  //   20b 模型给对数（种子真算 -11760 元＝-1.176 万元）：公司领导问毛利照旧带口径三格和四段，结论＝回答首句、出处非空、verified。
  const FL = require(path.join(__dirname, '..', 'cloudfunctions/ai/revise.js')).FAIL_LINE;
  L.ok(String(g1.d.text).indexOf(FL) < 0 && String(g1.d.text).indexOf('-11,760.00') >= 0 && !!(g1.d.table && g1.d.table.length) && !g1.d.revFail && g1.d.verified === false && (g1.d.unverified || []).length > 0 && !/12\.000\s*万元/.test(JSON.stringify(g1.d)) && String(g1.d.text).indexOf('本月毛利 12') < 0, '20a 端到端（模型那句 12.000 万元对不上工具数）：问666 出程序骨架答（工具成品句带真算的 -11,760.00 元＋数据行），不是失败一行、不标 revFail；模型那句不放行（verified=false、unverified 有记录），全回包不漏「12.000 万元」');
  // 20c 硬失败不放宽（问666：policy 口径说反、pnl 没取数下盈亏结论不出骨架答）：模型两次都把固定口径说反 → 仍出失败回包，不带口径块、数格（撤修 failfm 必红靠这条）
  const g1c = await ask('o-bT', 'getMargin', '{}', '先发货后收款就行。', '本月毛利多少');
  L.ok(String(g1c.d.text).split('。')[0] + '。' === FL && !g1c.d.fm && !(g1c.d.table && g1c.d.table.length) && !(g1c.d.cells && g1c.d.cells.length) && g1c.d.revFail === true && g1c.d.verified === false && String(g1c.d.text).indexOf('-11,760.00') < 0, '20c 端到端（模型把口径说反，硬失败）：首句＝校对不过的固定句，只出失败回包，不带口径块、数格，不出骨架答 ' + JSON.stringify(g1c.d.fm || null).slice(0, 120));
  const g1b = await ask('o-bT', 'getMargin', '{}', '本月毛利 -1.176 万元。', '本月毛利多少');
  L.ok(g1b.d.verified === true && g1b.d.fm && g1b.d.fm.scope && g1b.d.fm.scope.length === 3 && g1b.d.fm.sec && g1b.d.fm.sec.srcs.length > 0 && g1b.d.fm.sec.concl === String(g1b.d.text).split('。')[0] && /-1\.176 万元/.test(g1b.d.fm.sec.concl) && !g1b.d.revFail, '20b 端到端：公司领导问毛利（数对上）带口径三格和四段，结论＝回答首句 ' + JSON.stringify(g1b.d.fm || null).slice(0, 120));
  const g2 = await ask('o-sA', 'getStock', '{}', '库存如下。', '库存多少');
  L.ok(!g2.d.fm || !g2.d.fm.scope, '21 端到端：业务经理问库存不出口径格');
  // L017
  const a0 = await ask('o-sA', 'getStock', '{"spec":"Φ25"}', 'Φ25×9000 在库 8.000 吨。', 'Φ25 还有多少');
  L.ok(!(a0.d.fm && a0.d.fm.amb) && /是Φ25×9000还是Φ25×12000/.test(String(a0.d.text)), '22 L017 开关关：照旧先追问 ' + JSON.stringify(a0.d.text).slice(0, 50));
  const a1 = await ask('o-sA', 'getStock', '{"spec":"Φ25"}', 'Φ25×9000 在库 8.000 吨。', 'Φ25 还有多少', { ambRead: true });
  L.ok(a1.d.fm && a1.d.fm.amb && a1.d.fm.amb.first === '按 规格 Φ25×9000 查的' && a1.d.fm.amb.chips[0].t === '换成 Φ25×12000' && !/是Φ25×9000还是Φ25×12000/.test(String(a1.d.text)), '23 L017 开关开：按最可能理解作答，首行「按 X 查的」＋换成胶囊 ' + JSON.stringify(a1.d.fm && a1.d.fm.amb));
  // L143
  const DRAFT = '{"rows":[{"spec":"Φ18×9000","weight":20}]}';
  const p0 = await ask('o-sA', 'draftPlan', DRAFT, '好的。', 'Φ18×9000 申请二十吨');
  const p1 = await ask('o-sA', 'draftPlan', DRAFT, '好的。', 'Φ18×9000 申请二十吨', { pickIntent: true });
  const p2 = await ask('o-sA', 'draftPlan', DRAFT, '好的。', '提 Φ18×9000 二十吨 申请', { pickIntent: true });
  L.ok(!(p0.d.fm && p0.d.fm.pick), '24 L143 开关关：不出「按此提」');
  L.ok(p1.d.fm && p1.d.fm.pick && p1.d.fm.pick.t === '按此提' && /^提 Φ18×9000$/.test(p1.d.fm.pick.q) && !p1.d.draft && !p1.d.needConfirm, '25 L143 开关开、问句没说提：只给信息，不出草稿，带「按此提」 ' + JSON.stringify(p1.d.fm && p1.d.fm.pick) + ' draft=' + !!p1.d.draft);
  L.ok(!(p2.d.fm && p2.d.fm.pick) && !!(p2.d.draft || (p2.d.steps || []).some(x => /起草/.test(JSON.stringify(x)))), '26 L143 明说「提」：不拦，走原来的草稿流程');
  // L164
  const r0 = await ask('o-sA', '', '', '好的。', '把 Φ18×9000 库存减 20 吨');
  const r1 = await ask('o-sA', '', '', '好的。', '把 Φ18×9000 库存减 20 吨', { revLevel: true });
  const r2 = await ask('o-sA', 'getStock', '{}', '库存如下。', '库存减少了多少', { revLevel: true });
  L.ok(!/需你在库存页操作/.test(String(r0.d.text)), '27 L164 开关关：不拦');
  L.ok(r1.d.text === '改单、核减库存需你在库存页操作' && r1.d.fm && r1.d.fm.go && r1.d.fm.go.t === '去库存页' && r1.d.fm.go.url === '/pages/stock/index', '28 L164 开关开：改单、核减库存 AI 不做，指路去库存页 ' + JSON.stringify(r1.d.text));
  L.ok(!/需你在库存页操作/.test(String(r2.d.text)), '29 L164 读数问句不拦');
  // L043
  const SUMSAY = '对方：某某钢构\n期间：本月\n提货单数：2\n提货：86.4 吨\n回款：29.808 万元\n最近回款：10-15\n结算方式：先款后货';
  const u0 = await ask('o-sA', 'getMySales', '{}', SUMSAY, '某某钢构 往来摘要 29.808 万元');
  const u1 = await ask('o-sA', 'getMySales', '{}', SUMSAY, '某某钢构 往来摘要 29.808 万元', { sumDim: true });
  L.ok(!(u0.d.fm && u0.d.fm.sum) && !/摘要格式/.test(u0.sys), '30 L043 开关关：不改摘要、系统提示不带摘要格式');
  L.ok(u1.d.fm && u1.d.fm.sum && !u1.d.fm.sum.kv2.find(x => x.k === '合同到期') && !JSON.stringify(u1.d.fm.sum).includes('未提及') && /摘要格式/.test(u1.sys), '31 L043 开关开：固定维度、缺项未提及，提示走技能槽拼接 ' + JSON.stringify(u1.d.fm && u1.d.fm.sum && u1.d.fm.sum.kv2));
  const u2 = await ask('o-sA', 'getStock', '{}', '库存如下。', '库存多少', { sumDim: true });
  L.ok(!/摘要格式/.test(u2.sys), '32 L043 开关开但问的不是摘要：提示不带');
  // L166
  const w0 = await ask('o-bT', '', '', '好的。', '补做回款研判');
  const w1 = await ask('o-bT', '', '', '好的。', '补做回款研判', { weekPart: true });
  L.ok(!(w0.d.fm && w0.d.fm.wk2), '33 L166 开关关：补做口令不特殊处理');
  L.ok(w1.d.fm && w1.d.fm.wk2 && w1.d.fm.wk2.parts.length === 1 && w1.d.fm.wk2.parts[0].n === '回款研判' && /^回款研判：/.test(String(w1.d.text)), '34 L166 开关开：补做只返回该段 ' + JSON.stringify(w1.d.text).slice(0, 50));
  seed(S); FAST.clear(); as('o-bT'); S.aiconfig[0].weekPart = true;
  const wq = await real.main({ action: 'assistant', quick: 'week', history: [] });
  const wd = (wq && wq.data) || wq || {};
  L.ok(wd.fm && wd.fm.wk2 && wd.fm.wk2.cells.length === 3 && wd.fm.wk2.cells[0].k === '已完成（段）' && wd.fm.wk2.parts.length >= 1, '35 L166 开关开：快捷周报带已完成／未完成／用时数格 ' + JSON.stringify(wd.fm && wd.fm.wk2 && wd.fm.wk2.cells));
  seed(S); FAST.clear(); as('o-bT');
  const wq0 = await real.main({ action: 'assistant', quick: 'week', history: [] });
  L.ok(!((((wq0 && wq0.data) || wq0 || {}).fm) || {}).wk2, '36 L166 开关关：快捷周报不带研判数格');
  L.ok(A.pickExplicit('提货 Φ25 20吨') === true && A.pickExplicit('提醒我明天看库存') === false && A.pickExplicit('提示一下价格') === false && A.pickExplicit('Φ25 还有多少') === false, '37 L143 问句里「提醒、提示」的提不算明说提货');
  const smR = A.sumFill('对方：某某钢构\n提货：约 120 吨\n回款：29.808 万元', '某某钢构 往来摘要');
  L.ok(smR.cells[0].k === '提货（吨）' && smR.cells[0].v === '约 120 吨' && smR.miss.indexOf('提货') < 0 && !JSON.stringify(smR).includes('未提及'), '38 L043 写了但不是纯数字的值原样留下，不冒充缺项（审核裁定-3：缺项整项不下发，下标随之前移）');
  const t0 = Date.now(), hang = await W.run([{ n: '价格研判', f: async () => '好了' }, { n: '库存研判', f: () => new Promise(() => {}) }, { n: '客户研判', f: async () => 'x' }], { maxSec: 0.2 });
  L.ok(Date.now() - t0 < 3000 && hang.parts[0].state === 'ok' && hang.parts[1].state === 'miss' && hang.parts[2].state === 'miss' && hang.partial && hang.chip.q === '补做库存研判', '39 L166 某一段卡住：到点就交已做好的段，卡住的标未完成、可补做 ' + (Date.now() - t0) + 'ms');
  L.done(__filename, { noscope: 1, noest: 1, nonone: 1, nosecmiss: 1, nosum: 1, noamb: 1, nopick: 1, nopickword: 1, rawnum: 1, hangseg: 1, noedit: 1, notimeout: 1, noflag: 1, failfm: 1 });
})();
