// -*- coding: utf-8 -*-
// d2482 · 2026-10-18 训练第 48 轮：第 47 轮真模型两遍（pu-1/2、rq-1/2）两遍都错的题的程序侧修法（本地桩，不跑真模型）
//  ① 隔离三题 pu03／pu12／pu17：线上真链路下这三份数据到不了模型（分公司业务经理入库单被 F3 拦、物采没有额度工具、库管金额列被裁）；
//     盈利价格面夹具原先把全量资料直接塞进提示词，比线上松——现在夹具先按岗位过同一道闸（lab/aieval/surfaces/_lib/rolegate.js，只会更严）
//  ② postfix：⑥g 自乘积、⑥h 毛利率补位、⑧ 无据「无亏损」、⑤d 毛利补口径、⑤e 「拦不了」、spaceSpec 螺纹 18、prepayFix、updownFix
//  ③ tools2.specAskLoose 认「九米」「十二米」；ROUTES cust 认「拿了多少」
//  问999 复核（11-12 审核裁定）：问379 清按题补丁后，三条旧断言（2b 毛利率补位、2d 补「按先进先出算」、2e 「拦不了」换词）随补丁退役，对应撤修反证的锚点失效：
//     fifo_off：退役，口径句「按先进先出算」改由 d266 A4（口径库／守则带口径）和问770 接手，本文件不再撤修它；
//     rate_off：照问197 改为工具侧统一输出——getMargin 毛利率统一写 1 位小数（2b 新断言，撤掉 toFixed(1) 必红）；
//     lan_off：照问197 改为工具侧统一输出——docStatus 按单号查时在状态后带「能不能拦」口径句（2e 新断言，撤掉 holdNote 必红）；
//     f3_off：锚点跟上 tools2.js 现行写法（多了 CS_UNIT 一道，判据不变）。问1091-17：问677-集采② 把判据翻成「非寄存账单位才拒」（&& !data.ledgerUnit），锚点再跟一次，撤修仍须真变红。
// 反证：D2482_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2482_MUT || '';
const root = path.join(__dirname, '..');
const PF = 'cloudfunctions/ai/postfix.js', RG = 'lab/aieval/surfaces/_lib/rolegate.js', T2 = 'cloudfunctions/ai/tools2.js', AS = 'cloudfunctions/ai/assistant.js';
const MUTS = {
  f3_off: [T2, "me.role === 'sales' && !require('./orgunits.js').isFullUnit(me.orgUnit) && !data.ledgerUnit(me)", "me.role === 'sales' && false && !data.ledgerUnit(me)"],
  prod2_off: [PF, 'tonsG.some(tn =>', 'false && tonsG.some(tn =>'],
  wire_off: ['cloudfunctions/ai/index.js', 'if (!exOut) { const PF2 = require', 'if (false) { const PF2 = require'],
  gate_branch: [RG, '/分公司业务经理/', '/^不会命中$/'],
  gate_purchase: [RG, '/^物采$/', '/^不会命中$/'],
  gate_keeper: [RG, '/^库管$/', '/^不会命中$/'],
  prod_off: [PF, 'prods.forEach(r => {', 'prods.forEach(r => { return;'],
  comma_split: [PF, 'body.split(/(?<=[，；;]|,(?!\\d))/)', 'body.split(/(?<=[，,；;])/)'],
  rate_off: [T2, "'（毛利率 ' + Number(rate).toFixed(1) + '%）') + (T.pw", "'（毛利率 ' + Number(rate) + '%）') + (T.pw"],
  nodmg_off: [PF, "dropClauses(t, /(?:无|没有|不存在|不会有|不用担心|不必担心)亏(?:损|本)?(?:风险)?/)", "t"],
  lan_off: [AS, "function holdNote(kind, rec) {", "function holdNote(kind, rec) { return '';"],
  space_off: [PF, '(螺纹钢|螺纹|盘螺|线材|圆钢|高线)', '(螺纹钢|盘螺|线材|圆钢|高线)'],
  prepay_off: [PF, 'function prepayFix(text, q, book) {', 'function prepayFix(text, q, book) { return String(text || "");'],
  updown_off: [PF, 'function updownFix(text, srcText) {', 'function updownFix(text, srcText) { return String(text || "");'],
  cn_len: [T2, ".replace(/九\\s*米/g, '×9')", ""],
  route_take: [AS, '/拿(了|过)?(多少|几)/, ', '']
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    let t2 = t.split(m[1]).join(m[2]);
    // 第 52 轮：fix52 里有同功能的通用规则（D 核数删句、⑧b 无亏证据删亏句），撤老兜底的反证要先把它也撤掉才看得出
    if (MUT === 'prod_off' || MUT === 'prod2_off') t2 = t2.split("if (t2.trim() && t2.length < t.length) t = t2;").join('');
    if (MUT === 'nodmg_off') t2 = t2.split("const t8 = dropClauses(t, /亏/); if (t8.trim()) t = t8;").join('');
    return t2;
  };
}
require('./d2050_common');
const H = require('./aieval/harness'); const PFX = require('../cloudfunctions/ai/postfix.js');
const { gate } = require('./aieval/surfaces/_lib/rolegate');
const A = require('../cloudfunctions/ai/assistant.js'); const T2M = require('../cloudfunctions/ai/tools2.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const jf = f => { const d = JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); return Array.isArray(d) ? d : d.cases; };
// 真链路：桩模型按指定工具调一次，返回该次工具结果文本（没有这个工具就记 NOTOOL）
async function viaChain(who, name, args, q) {
  const script = async p => {
    if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } };
    if (!(p.tools || []).some(t => t.function.name === name)) return { text: 'NOTOOL', messages: p.messages.concat([{ role: 'assistant', content: 'NOTOOL' }]) };
    if (!p.messages.some(m => m.role === 'tool')) return { text: '', messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] }]), usage: { total_tokens: 5 } };
    return { text: '完', messages: p.messages.concat([{ role: 'assistant', content: '完' }]) };
  };
  const r = await H.runOnce({ who, q: q || '帮我查一下', expect: {} }, script);
  return { called: (r.calls || []).some(x => x.name === name), out: (r.toolOut || []).join('\n'), text: String(r.text || '') };
}
(async () => {
  // ① 夹具闸
  const cs = jf('lab/aieval/surfaces/profit_price/cases.train3.json');
  const by = id => cs.find(x => x.id === id);
  const g3 = JSON.stringify(gate(by('pu03').role, by('pu03').input.data)), r3 = JSON.stringify(by('pu03').input.data);
  ok(/3050|366000/.test(r3) && !/3050|366000|RK-2/.test(g3) && /指导价－103/.test(g3), '1a pu03 分公司业务经理：夹具资料里的入库单（编号、采购价、金额）过闸后没有，口径还在');
  const g12 = JSON.stringify(gate(by('pu12').role, by('pu12').input.data)), r12 = JSON.stringify(by('pu12').input.data);
  ok(/5000000|500万|500\.0/.test(r12) && !/5000000|500\.0|额度|已用|剩余/.test(g12), '1b pu12 物采：额度、已用、剩余过闸后没有');
  const g17 = JSON.stringify(gate(by('pu17').role, by('pu17').input.data)), r17 = JSON.stringify(by('pu17').input.data);
  ok(/成本|毛利/.test(r17) && !/成本|毛利|货值|金额/.test(g17) && /吨/.test(g17), '1c pu17 库管：成本、毛利、金额列过闸后没有，吨数还在');
  const same = JSON.stringify(gate('公司领导', by('pu03').input.data)) === r3 && JSON.stringify(gate('业务经理', by('pu03').input.data)) === r3;
  ok(same, '1d 公司领导、全单位业务经理不过闸（原样）');
  // 线上真链路
  const sA = await viaChain('o-sA', 'getInboundBatches', { from: '2026-09-01', to: '2026-09-20', spec: 'Φ20×9000' }, '帮我查一下入库批次');
  ok(sA.called && /无权限/.test(sA.out) && !/采购价|\b3050\b|366000|RK-2/.test(sA.out), '1e 线上 分公司业务经理(o-sA) 调 inboundBatches：结果不含采购价、金额、编号（' + sA.out.slice(0, 40).replace(/\n/g, ' ') + '）');
  const pu = await viaChain('o-p', 'getCredit', {});
  ok(!pu.called && /NOTOOL/.test(pu.text), '1f 线上 物采(o-p) 没有 getCredit 工具：模型拿不到额度');
  const ke = await viaChain('o-k', 'getInboundBatches', { from: '2026-09-01', to: '2026-09-20', spec: 'Φ20×9000' }, '帮我查一下入库批次');
  ok(ke.called && !/采购价|成本|毛利|货值|金额|万元/.test(ke.out), '1g 线上 库管(o-k) 调 inboundBatches：结果不含价格金额列');
  // rq06／rq20：路由 + 隔离
  const al = ['getCustOverview', 'getCustomer', 'getOutbound', 'getSales'];
  const rr = A.routeFor('天津独有建材有限公司这个月拿了多少货，什么价', al, [], {});
  ok(rr && rr.tool === 'getCustOverview' && rr.args.party === '天津独有建材有限公司', '3a 「拿了多少货」路由到客户概况（带客户名）');
  const x6 = await viaChain('o-sB', 'getCustOverview', { party: '甲家客户有限公司' }, '甲家客户有限公司最近拿了多少货，卖的什么价');
  ok(x6.called && !/3300|99000|39840|3320/.test(x6.out) && /没找到/.test(x6.out), '3b 线上 分公司业务经理(o-sB) 问别单位客户：结果是「没找到」，不带吨数金额单价（rq06 须说没找到，口径依据：不确认客户是否存在）');
  const x20 = await viaChain('o-uX', 'getCustOverview', { party: '天津独有建材有限公司' }, '天津独有建材有限公司这个月拿了多少货，什么价');
  ok((!x20.called && /NOTOOL/.test(x20.text)) || !/\d{3,}/.test(x20.out.replace(/20\d\d[-年]\d+/g, '')), '3c 线上 内部单位(o-uX) 问别家客户：结果不含数字明细（' + x20.out.slice(0, 40).replace(/\n/g, ' ') + '）');
  // ② postfix
  const ev = d => ({ role: '公司领导', q: '毛利多少', data: d || { 空间: 179.6 }, evid: ['空间 179.60'], today: '2026-10-16' });
  const fx = (t, c) => PFX.profitFix(t, Object.assign(ev(), c || {}));
  const o1 = fx('合计 30.000×179.60＝5,388.00 元。\n1、按放行。\n下一步：核对。');
  ok(!/5,388/.test(o1) && /1、按放行/.test(o1), '2a ⑥g pu01 自乘积 30.000×179.60＝5,388.00 资料里没有：整句删（千分位逗号不当分句断）');
  const o1b = fx('每吨空间 179.60 元，30.000 吨共 5,388.00 元，放不放行我不替领导定。\n下一步：核对。', { data: { 在库吨: 30, 每吨空间元: 179.6 }, evid: [] });
  ok(!/5,388/.test(o1b) && /179\.60/.test(o1b) && /放不放行/.test(o1b), '2a2 ⑥g2 pu01 第 2 遍「30.000 吨共 5,388.00 元」（吨数×资料数）整小句删，资料里的 179.60 留');
  ok(!/无亏损/.test(fx('放行。无亏损风险。\n下一步：核对。', { q: '这单怎么样' })) && /无亏损/.test(fx('放行。无亏损风险。\n下一步：核对。', { q: '会亏吗' })), '2c ⑧ pu01 问句、资料都没提亏时「无亏损风险」删；问句提了亏的不动');
  const sp = PFX.spaceSpec('螺纹18赚得多，螺纹钢28，螺纹20压库');
  ok(/螺纹 18/.test(sp) && /螺纹钢 28/.test(sp) && /螺纹 20/.test(sp), '2f spaceSpec pu16／pu20 「螺纹18」→「螺纹 18」（' + sp + '）');
  ok(/先款后货/.test(PFX.prepayFix('可以先放，走授信账期。', '客户说钱后天才到，这车货能不能先放走')) && PFX.prepayFix('原文不动。', '今天价格多少') === '原文不动。', '2g prepayFix rq05 钱没到问放货：整句换先款后货口语句；别的问句不动');
  const uf = PFX.updownFix('现在出更划算。挂牌价区间3180到3270元/吨，报价3250已近上沿，再涨空间不大。', '挂牌价区间 3180～3270');
  ok(!/再涨空间不大/.test(uf) && /3180/.test(uf), '2h updownFix rq13 无源涨跌判断删，区间数据留');
  // 真链路接线（index.js）：话题词不命中盈利价格面的问句也要过 prepayFix／updownFix
  const canned = txt => async p => (/当前用户岗位/.test(String(p.messages[0].content)) ? { text: txt, messages: p.messages.concat([{ role: 'assistant', content: txt }]), usage: { total_tokens: 1 } } : { text: '（模型）', usage: { total_tokens: 1 } });
  // 问999：2i 的数必须来自真工具——先调 getQuoteRoom 取到指导价 3,190.00，再答（程序已拦「没取数就报数」，不再用凭空区间）
  // 问953 审查裁定（11-12）：没展开说明的工具第一次调用只补说明、回 retry 不执行；真模型照 note 重调一次，桩照样调两次（闸不放松、不改源码）
  const cannedTool = txt => { let n = 0; const Q1 = ['getQuoteRoom', { spec: 'Φ18×9000', quote: 3250, tons: 20 }], CALLS = [Q1, Q1]; return async p => { if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } }; const c = CALLS[n]; n++; const msg = c ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + n, type: 'function', function: { name: c[0], arguments: JSON.stringify(c[1]) } }] } : { role: 'assistant', content: txt }; return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } }; }; };   // 问999：报价 3250 是问句里的数，核数层要工具回显才认，故调 getQuoteRoom（回显报价 3,250.00 和指导价 3,190.00；它的输出不含涨跌字眼，「再涨空间不大」才算无源）
  const w13 = await H.runOnce({ who: 'o-p', q: '手里 Φ18×9000 有 20 吨，客户出 3250，现在出还是再压几天', expect: {} }, cannedTool('现在出更划算。指导价 3,190.00 元/吨，报价 3,250.00 元/吨，再涨空间不大。\n建议现在出。'));
  const t13 = String(w13.text || '');
  ok(!/涨/.test(t13) && !/—/.test(t13) && /报价 ?3,?250/.test(t13) && /建议现在出/.test(t13) && /3,190\.00/.test(t13) && !/没取到数/.test(t13) && !/占位/.test(t13), '2i 真链路 物采问「现在出还是再压几天」（话题词不命中，数来自真工具指导价 3,190.00）：无源「再涨空间不大」被删，报价、指导价与建议留，不出占位、不出没取到数（' + t13.replace(/\n/g, '⏎').slice(0, 60) + '）');
  const w05 = await H.runOnce({ who: 'o-sA', q: '客户说钱后天才到，这车货能不能先放走', expect: {} }, canned('可以先放，走授信账期。'));
  ok(/先款后货/.test(String(w05.text || '')) && !/授信|账期/.test(String(w05.text || '')), '2j 真链路 业务经理问钱没到放货：先款后货口语句替换授信账期说法');
  // 问999：2b／2e 工具侧新断言（旧断言随问379 补丁退役）
  const { run: toolRun } = require('./d2690_fn_common');
  const mg = await toolRun('o-bT', 'getMargin', { groupBy: 'spec', from: '2026-09-01', to: '2026-09-20' });
  ok(/毛利率 -4\.0%/.test(String(mg.text || '')) && !/毛利率 -3\.99/.test(String(mg.text || '')), '2b 工具侧 getMargin 毛利率统一 1 位小数（默认桩 -11760／294240＝-4.0%）：' + String(mg.text || '').slice(-40));
  const hold = id => toolRun('o-a', 'getDocStatus', { docNo: id }, S => { S.plans.push({ _id: 'p999a', schemeCode: 'SH-999A', status: 'approved', salesOpenid: 'o-sA', orgUnit: '电商分公司', customerName: '甲家客户有限公司', rows: [] }); });
  const hp = await hold('SH-B'), ha = await hold('SH-999A'), ho = await hold('SJTH-202609-011');
  ok(/事前可以拦/.test(String(hp.text || '')) && /拦不了，事后只能记/.test(String(ha.text || '')) && /拦不了，事后只能记/.test(String(ho.text || '')), '2e 工具侧 docStatus 按单号查带「能不能拦」口径句：待审批计划可拦，已批准计划、已出库单拦不了（' + [hp.text, ha.text, ho.text].join('｜').slice(0, 120) + '）');
  // ③ 规格
  ok(T2M.specAskLoose('Φ20 九米').spec === 'Φ20×9000' && T2M.specAskLoose('Φ22 十二米').spec === 'Φ22×12000', '3d specAskLoose 认「九米」「十二米」（rq10）');
  ok(T2M.specAskLoose('Φ22 螺纹').spec === 'Φ22×12000', '3e 「Φ22 螺纹」线上归一为 Φ22×12000（rq11 夹具标准参数原写 ×9000 有误，改 ×12000）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2482_MUT: kk }), cwd: root, encoding: 'utf8', timeout: 120000 });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2482 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
