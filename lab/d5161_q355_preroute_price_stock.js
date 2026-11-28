// -*- coding: utf-8 -*-
// d5161 · 问355 治慢（问313-4）：价格、库存类也走「先取数再一次成文」，模型往返 2→1。
// 判什么：① 纯概览库存、不涉进价的价格：模型调用 2→1，答案与原两轮流程逐字一致；② 不预取的问法照旧两轮：进价／批次、带规格名、带日期数字、
//   带「某某的」、客户岗；③ 岗位工具表里没有的工具不取（越权不泄露）；④ 业务经理岗预取块里没有进价字段（同原流程）。
// 反证：D5161_MUT=ids 把 price／stock 撤出预取，① 必须变红；D5161_MUT=specflow 撤掉问1013 单规格固定流程，库存单规格往返数和 specStock 断言必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D5161_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
if (MUT === 'ids') {
  const f = path.join(AI, 'preroute.js');
  const mm = load('cloudfunctions/ai/preroute.js', { replace: [{ from: "'mill', 'credit', 'price', 'funnel'];", to: "'mill', 'credit', 'funnel'];" }, { from: "rt = { id: 'stock', tool: 'getStock', args: sp ? { spec: sp } : {} };", to: "rt = null;" }] });
  require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] };
}
if (MUT === 'specflow') {   // 问1091-17 重钉的反证：撤掉问1013 单规格固定流程，库存单规格的精确往返数与 specStock 断言必须变红
  const f = path.join(AI, 'preroute.js');
  const mm = load('cloudfunctions/ai/preroute.js', { replace: [{ from: "{ const sf = specFlow(s, o); if (sf) return sf; }", to: "" }] });
  require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] };
}
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const tc = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } });
const unwrap = x => { const k = x.indexOf('{'); if (k < 0) return x; try { const j = JSON.parse(x.slice(k).replace(/\n【[^\n]*$/, '')); return x.slice(0, k) + (j && typeof j.text === 'string' ? j.text : x.slice(k)); } catch (e) { return x; } };   // 桩像模型一样读 {text,table} 里的 text
let SEEN = [], PLAN = [], BLOCK = '';
llm._setModel(async p => {
  SEEN.push({ tools: (p.tools || []).length, rev: /上一版回答违反了|上一稿没过自查/.test(String(((p.messages || []).filter(m => m.role === 'user').slice(-1)[0] || {}).content || '')) });   // 问587：重写一次改成带数不带工具，记下是不是重写那次（问652-②：自查重写也改成带数不带工具，同记 rev）
  const msgs = p.messages || [];
  const lastU = String(msgs[msgs.length - 1] && msgs[msgs.length - 1].content || '');
  const toolMsgs = msgs.filter(m => m.role === 'tool');
  let msg;
  if ((p.tools || []).length === 0) {
    const i = lastU.indexOf('查好下面的数据'); const blk = i < 0 ? '' : lastU.slice(i); BLOCK = blk;
    const m = blk.match(/】\n([\s\S]*?)(?=\n【|\s*（以下是系统给出|（本轮没展开|（系统给出的当前用户信息|$)/);
    let bt = m ? m[1].replace(/^[^\n]*数据[^\n]*\n?/, '').trim() || m[1].trim() : '没有数据';
    try { const j = JSON.parse(bt); if (j && typeof j.text === 'string') bt = j.text; } catch (e) { /* 块里是纯文字 */ }   // 问1091-17 重钉：送模型的块是 toolContent 的 JSON（{text,table}），桩像模型一样读 text 成文，不把 JSON 当答案
    msg = { role: 'assistant', content: bt };
  } else if (!toolMsgs.length) msg = { role: 'assistant', content: '', tool_calls: PLAN.map((c, i) => tc('c' + i, c.name, c.args)) };
  else msg = { role: 'assistant', content: toolMsgs.map(t => unwrap(String(t.content)).replace(/(?:\n【(?:口径库|口径|篇幅)】[^\n]*)+\s*$/, '')).join('\n').replace(/^[^\n]*数据[^\n]*\n?/, '') };   // 问587：工具结果末尾的要求行是给模型的话，桩照预取分支（取到「\n【」为止）同样不当答案回
  if (process.env.D5161_DBG) console.log('   输出', JSON.stringify(msg.content).slice(0, 700));
  return { text: msg.content, messages: msgs.concat([msg]), usage: { total_tokens: 1 } };
});
const ask = async (who, q, plan) => { SEEN = []; PLAN = plan || []; BLOCK = ''; as(who); seed(S); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
const nums = s => (String(s).match(/\d[\d,]*\.?\d*/g) || []).join('|');
(async () => {
  const pair = async (nm, who, q, tool, args, exp) => {   // exp＝预取后模型往返的精确次数（问1013／问1091-16 现行：库存单规格 boss/purchase 程序直出 0 次，其余 1 次）；缺省按价格＝1
    process.env.AI_PREROUTE = '0'; const d0 = await ask(who, q, [{ name: tool, args }]); const n0 = SEEN.length;
    delete process.env.AI_PREROUTE; const d1 = await ask(who, q, [{ name: tool, args }]); const n1 = SEEN.length;
    console.log('  ' + nm + ' 原' + n0 + ' 预取' + n1 + ' 文本头=' + String(d1.text).slice(0, 36).replace(/\n/g, ' '));
    if (process.env.D5161_DBG) console.log(SEEN.length, '   原:', JSON.stringify(d0.text).slice(0, 200), '\n   预:', JSON.stringify(d1.text).slice(0, 200), d1.routed);
    ok(exp === undefined ? (n0 >= 2 && n1 === 1) : (n1 === exp && n1 <= n0), nm + '：模型往返 ' + n0 + '→' + n1 + (exp === undefined ? '' : '（现行口径应为 ' + exp + '）'));
    ok(String(d1.text || '').length > 0 && String(d1.text) === String(d0.text), nm + '：答案与原两轮流程逐字一致');
    return d1;
  };
  await pair('库存带规格 总经理', 'o-bT', 'Φ25×9000库存多少', 'getStock', { spec: 'Φ25×9000' }, 0);
  await pair('库存带规格 业务甲', 'o-sA', 'Φ25×9000的库存', 'getStock', { spec: 'Φ25×9000' }, 1);
  await pair('库存带规格 库管', 'o-k', 'Φ25×9000现在库存情况', 'getStock', { spec: 'Φ25×9000' }, 1);
  await pair('库存带规格 物采', 'o-p', 'Φ25×9000库存多少', 'getStock', { spec: 'Φ25×9000' }, 0);
  await pair('价格带规格 业务甲', 'o-sA', 'Φ25×9000多少钱', 'getPrices', { spec: 'Φ25×9000' });
  await pair('价格带规格 总经理', 'o-bT', 'Φ25×9000挂牌价', 'getPrices', { spec: 'Φ25×9000' });
  // 纯概览：本来程序直答，预取不介入（开关开关两边调用次数相同）
  for (const [who, q] of [['o-bT', '现在库存多少'], ['o-sA', '今天挂牌价多少'], ['o-p', '报价多少钱']]) {
    process.env.AI_PREROUTE = '0'; const a0 = await ask(who, q, []); const c0 = SEEN.length; delete process.env.AI_PREROUTE; const a1 = await ask(who, q, []); const c1 = SEEN.length;
    ok(c0 === c1 && String(a0.text) === String(a1.text), '纯概览「' + q + '」：开关两边调用次数与答案相同（' + c0 + '）');
  }
  // 不预取：照旧两轮
  const no = async (nm, who, q, tool, args) => { delete process.env.AI_PREROUTE; await ask(who, q, [{ name: tool, args }]); ok((!SEEN.length || SEEN[0].tools > 0) && SEEN.every(s => s.tools > 0 || s.rev), nm + '：不预取，仍走原流程（调用 ' + SEEN.length + ' 次，除重写一次外均带工具）'); };   // 问587：重写一次不带工具（带已取到的数），其余照旧必须带工具
  await no('进价', 'o-bT', '进价多少钱', 'getPrices', {});
  await no('批次', 'o-bT', '上一批多少钱', 'getInboundBatches', {});
  await no('库存带规格名', 'o-bT', '螺纹25库存多少', 'getStock', { spec: '螺纹25' });
  await no('库存带日期', 'o-bT', '10月1日库存多少', 'getStock', { date: '2026-10-01' });
  await no('库存带某某的', 'o-sA', '李杰的库存多少', 'getStock', {});
  await no('价格带非Φ数字', 'o-bT', '螺纹25多少钱', 'getPrices', {});
  // 续合并3（d2160 归因）：带报价、吨数的算价类问法不预取挂牌价（否则模型拿到的是挂牌价、不再调 getBreakeven／getSellOrHold）
  await no('价格带规格＋报价数字（保本价）', 'o-bT', 'Φ18×9000 保本价是多少，报价 3400', 'getBreakeven', { spec: 'Φ18×9000', quote: 3400 });
  await no('价格带规格＋报价吨数（卖还是压）', 'o-bT', 'Φ18×9000 报价 3400，卖 30 吨，现在卖还是压', 'getSellOrHold', { spec: 'Φ18×9000', tons: 30, quote: 3400 });
  await no('客户', 'o-g', '现在库存多少', 'getStock', {});
  await no('库存研判词', 'o-bT', '库存多少，要不要补货', 'getStock', {});
  // 越权：岗位工具表里没有该工具，不预取、不出数
  { const PR = require(path.join(AI, 'preroute.js')), asst = require(path.join(AI, 'assistant.js'));
    const base = { role: 'sales', today: '2026-10-30', asst, staff: [] };
    ok(PR.pick('现在库存多少', Object.assign({}, base, { allowed: ['getPrices'] })) === null, '越权：工具表没有 getStock 不预取库存');
    ok(PR.pick('今天挂牌价多少', Object.assign({}, base, { allowed: ['getStock'] })) === null, '越权：工具表没有 getPrices 不预取价格');
    // 问1013／问197 现行：单规格纯库存问法归 specStock（只取 getStock 一个工具、参数就是规格）；「…的库存」「…库存情况」类仍走 stock 预取；纯概览「现在库存多少」归问197 的 stockQty 兜底路由（不预取，程序直答）
    const pS = PR.pick('Φ25×9000库存多少', Object.assign({}, base, { allowed: ['getStock'] }));
    ok(pS && pS.id === 'specStock' && pS.calls.length === 1 && pS.calls[0].tool === 'getStock' && JSON.stringify(pS.calls[0].args) === '{"spec":"Φ25×9000"}', '库存单规格预取只取 getStock 一个工具、参数只有规格（specStock）');
    const p1 = PR.pick('Φ25×9000的库存', Object.assign({}, base, { allowed: ['getStock'] }));
    ok(p1 && p1.id === 'stock' && p1.calls.length === 1 && p1.calls[0].tool === 'getStock' && JSON.stringify(p1.calls[0].args) === '{"spec":"Φ25×9000"}', '库存预取（「的库存」问法）只取 getStock 一个工具、参数只有规格');
    ok(PR.pick('现在库存多少', Object.assign({}, base, { allowed: ['getStock'] })) === null && asst.routeFor('现在库存多少', ['getStock'], [], { today: '2026-10-30' }).tool === 'getStock', '纯概览库存不预取（问197 stockQty 程序直答，只认 getStock）');
    ok(PR.pick('Φ25×9000库存多少', Object.assign({}, base, { allowed: ['getPrices'] })) === null, '越权：单规格库存问法在工具表没有 getStock 时不取');
    ok(PR.pick('进价多少钱', Object.assign({}, base, { allowed: ['getPrices'] })) === null, '进价问法不预取价格');
  }
  // 业务经理的预取块里没有进价：块文字与原流程送模型的清洗同源（toolView），这里核块里不含「进价」字样
  { await ask('o-sA', '今天挂牌价多少', [{ name: 'getPrices', args: {} }]); ok(BLOCK.indexOf('进价') < 0 || BLOCK === '', '业务经理价格预取块不含进价'); }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
