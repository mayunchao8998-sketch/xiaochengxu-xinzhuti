// -*- coding: utf-8 -*-
// d4556 · 问197-10 晨会总览接进主流程（服务端出数）。判什么：
//  ① 领导问「晨会总览」→ 不调模型（程序直答），顺序＝方案清单，只含白名单内且非空的项；回包带 morning.items 数格结构；
//  ② 数格形状完整：每项有 label/tool/text/cols/cells；每格 label（非空）在上、value（数字串）在下；cols≤3；格值都出自本项工具文本（不造数）；
//  ③ 业务经理不含毛利与进价类；采购不含审批/毛利；库管全空→回落原流程（调模型）；客户不出总览（走原流程）；
//  ④ 接着上文问／带研判长句不接；空结果（没货、要追问规格）整项省，不写「暂无」；
//  ⑤ 反证：D4556_MUT=no_empty 撤掉空项省略，必须有断言变红（白名单外的项另有 runTool 权限闸兜底，撤清单裁剪不会变红，属双层）。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D4556_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const REP = { no_empty: [["r => asst.allEmptyOuts([{ result: r }])", "null"]], };
const ai = load('cloudfunctions/ai/index.js', REP[MUT] ? { replace: REP[MUT].map(x => ({ from: x[0], to: x[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
let NCALL = 0;
llm._setModel(async p => { NCALL++; return { text: '模型回答', messages: (p.messages || []), usage: { total_tokens: 1 } }; });
const ask = async (who, q, extra) => { NCALL = 0; as(who); seed(S); const r = await ai.main(Object.assign({ action: 'assistant', question: q }, extra || {})); return (r && r.data) || r || {}; };
const labels = d => ((d.morning && d.morning.items) || []).map(i => i.label);
const FORBID_SALES = /毛利|进价|采购价|成本/;
if (process.env.D4556_MUT === 'cells_int_only') {   // 反证：还原旧写法（只收整数、不按单位定位数），⑥ 的小数断言必须变红
  const fs0 = require('fs'), M0 = require('module'), pth = path.join(AI, 'morning.js');
  let src = fs0.readFileSync(pth, 'utf8');
  const a = src.indexOf("let sv = typeof v"), b = src.indexOf('\n', src.indexOf("if (/^-?\\d+(\\.\\d+)?$/.test(sv))"));
  if (a < 0 || b < 0) { console.log('反证定位失败'); process.exit(2); }
  src = src.slice(0, a) + "const sv = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : '') : (typeof v === 'string' ? v.trim() : '');" + src.slice(b);
  const m0 = new M0(pth, module); m0.filename = pth; m0.paths = M0._nodeModulePaths(path.dirname(pth)); m0._compile(src, pth); require.cache[pth] = m0;
}
(async () => {
  const b = await ask('o-bT', '晨会总览');
  ok(NCALL === 0 && /待我审批/.test(String(b.text)), '① 领导：程序直答、不调模型（模型调用 ' + NCALL + ' 次）');
  const order = ['待我审批', '毛利（FIFO）', '库存', '未开票', '在途到货'];
  const lb = labels(b);
  ok(lb.length >= 3 && lb.join() === order.filter(x => lb.indexOf(x) >= 0).join(), '① 领导：项按方案顺序、只含取到数的（' + lb.join('、') + '）');
  const items = (b.morning && b.morning.items) || [];
  ok(items.length > 0 && items.every(i => typeof i.label === 'string' && i.label && typeof i.tool === 'string' && typeof i.text === 'string' && i.text && Number.isInteger(i.cols) && Array.isArray(i.cells)), '② 数格形状：每项有 label/tool/text/cols/cells');
  const cells = items.reduce((a, i) => a.concat(i.cells), []);
  ok(cells.length >= 2 && cells.every(c => typeof c.label === 'string' && c.label && typeof c.value === 'string' && /^-?[\d,]+(\.\d+)?$/.test(c.value)), '② 数格：每格标签（上）＋数字串（下），共 ' + cells.length + ' 格');
  ok(items.every(i => i.cols <= 3 && i.cols === Math.min(i.cells.length, 3) && i.cells.length <= 6), '② 数格：列数≤3、与格数一致、每项≤6 格');
  // 出口收口后正文写成千分位／两位小数（-11,760.00），数格值仍可能是整数（-11760）：按数值比，不按字面
  const numsOf = t => (String(t).match(/-?\d[\d,]*(?:\.\d+)?/g) || []).map(x => parseFloat(x.replace(/,/g, '')));
  ok(items.every(i => i.cells.every(c => numsOf(i.text).indexOf(parseFloat(String(c.value).replace(/,/g, ''))) >= 0)), '② 数格：格值都出自本项工具文本（不造数；按数值比）');
  ok(!/ · /.test(String(b.text)) && items.every(i => i.cells.every(c => !/·/.test(c.label + c.value))), '② 不用「·」串数字');
  ok(String(b.text).split('\n\n').length === items.length && items.every(i => String(b.text).indexOf(i.label + '\n' + i.text) >= 0), '② 版面：每项「标签＋换行＋工具原文」，项间空一行');
  const s = await ask('o-sA', '晨会总览');
  ok(NCALL === 0 && labels(s).length >= 2 && !FORBID_SALES.test(String(s.text).replace(/毛利率/g, '')) && labels(s).every(x => !/毛利|进价/.test(x)), '③ 业务经理：直答、清单不含毛利／进价（' + labels(s).join('、') + '）');
  ok(labels(s).indexOf('我的销量') === 0, '③ 业务经理：首项我的销量');
  const p = await ask('o-p', '晨会总览');
  ok(NCALL === 0 && labels(p).every(x => ['在途到货', '库存', '撑几天', '建龙库存'].indexOf(x) >= 0) && !/待我审批|毛利/.test(String(p.text)), '③ 采购：只有采购清单项（' + labels(p).join('、') + '）');
  // 问1004-123：getRunout 无规格改为逐规格算好、首句「撑得最短的是…」，不再回头问规格，晨会正常带「撑几天」项
  const rI = ((p.morning && p.morning.items) || []).find(i => i.label === '撑几天');
  ok(!!rI && /撑得最短的是/.test(String(rI.text)) && !/请说是哪个规格|暂无/.test(String(p.text)), '④ 采购：「撑几天」项在总览里，首句「撑得最短的是」、不再回头追问规格');
  // 真要追问（工具回 ask）的项仍整项省：用确实返回 ask 的造例直接验 morning.compose
  const MO = require(path.join(AI, 'morning.js'));
  const cA = MO.compose('purchase', ['getArrivals', 'getStock', 'getRunout', 'getMillStock'], { getStock: { text: '库存 100 吨' }, getRunout: { ask: '请说是哪个规格', text: '请说是哪个规格' } }, null);
  ok(!!cA && cA.dropped.indexOf('getRunout') >= 0 && !cA.items.some(i => i.label === '撑几天') && !/请说是哪个规格/.test(cA.text), '④ 采购：工具回 ask 的「撑几天」整项省，不进总览');
  ok(!/暂无|没有数据/.test(String(b.text) + String(s.text) + String(p.text)), '④ 不写「暂无」');
  const k = await ask('o-k', '晨会总览');
  // 自营库管（贸易分公司）有清单：在途到货、库存，不含钱类；旧默认单位（寄存单位）下曾是全空，前提已变
  ok(NCALL === 0 && labels(k).length >= 1 && labels(k).every(x => ['在途到货', '库存'].indexOf(x) >= 0) && !FORBID_SALES.test(String(k.text)) && k.verified !== false, '③ 库管：直答，只有在途到货／库存（' + labels(k).join('、') + '），无钱类');
  // 全空：库管且库里什么都没有 → 回落原流程，无 morning
  NCALL = 0; as('o-k'); seed(S); S.orders = [];
  const k0 = await ai.main({ action: 'assistant', question: '晨会总览' }).then(r => (r && r.data) || r || {});
  ok(!k0.morning, '③ 库管全空：回落原流程，无 morning（调模型 ' + NCALL + ' 次）');
  const g = await ask('o-g', '晨会总览');
  ok(!g.morning, '③ 客户：不出总览');
  const x1 = await ask('o-bT', '库存多少');   // 真签过名的上文：用户句 qsig、助手句 hsig
  const hist = [{ role: 'user', content: '库存多少', sig: x1.qsig }, { role: 'assistant', content: String(x1.text || ''), sig: x1.hsig }];
  const h = await ask('o-bT', '晨会总览', { history: hist });
  ok(!!x1.qsig && !!x1.hsig && !h.morning && NCALL >= 1, '④ 接着上文问：不接总览');
  const l = await ask('o-bT', '帮我写一个很长很长很长的晨会发言稿给大家看看');
  ok(!l.morning, '④ 写稿长句：不接总览');
  { const MN = require(path.join(AI, 'morning.js'));
    const one = MN.cellsOf({ table: [{ 吨: '42.000', 万元: '13.884', 客户: '甲' }] }, '我的销量');
    ok(one.cols === 2 && one.cells[0].label === '我的销量（吨）' && one.cells[1].label === '我的销量（万元）' && one.cells.length === 2, '⑥ 单位表头补项名、非数字列不入格');
    ok(MN.cellsOf({ table: [{ 规格: 'a', 在库吨: '1.000' }, { 规格: 'b', 在库吨: '2.000' }] }, '库存').cells.length === 0, '⑥ 多行无合计行：不出数格（不自己加总）');
    const tot = MN.cellsOf({ table: [{ 规格: 'a', 在库吨: '1.000' }, { 规格: '合计', 在库吨: '3.000' }] }, '库存');
    ok(tot.cells.length === 1 && tot.cells[0].value === '3.000' && tot.cells[0].label === '在库吨', '⑥ 有合计行：取合计行，标签是表头原字');
    const cv = (r, lb) => MN.cellsOf({ table: [r] }, lb).cells.map(c => c.label + '=' + c.value).join('|');
    ok(cv({ a: 1, b: 1.5, c: '1,234.50' }) === 'a=1|b=1.5|c=1,234.50', '⑥ 无单位表头的数照原样入格（含小数），千分位串原样');
    ok(cv({ '毛利（元）': 12345.6, '销量（吨）': 42.5, '货值（万元）': '13.8' }) === '毛利（元）=12,345.60|销量（吨）=42.500|货值（万元）=13.800', '⑥ 带小数的数入格，按表头单位定位数：元 2 位＋千分位，吨、万元 3 位');
    ok(cv({ '每吨测算毛利（未扣资金成本）（元/吨）': 103, '合计测算毛利（未扣资金成本）（元）': '2060' }) === '每吨测算毛利（未扣资金成本）（元/吨）=103.00|合计测算毛利（未扣资金成本）（元）=2,060.00', '⑥ 103 列头带元/吨：出 103.00');
    { const F = require(path.join(AI, 'fmt239.js')), row = { '每吨测算毛利（未扣资金成本）（元/吨）': 103, '每吨毛利元': 5 }; F.fixTable([row]);
      ok(row['每吨测算毛利（未扣资金成本）（元/吨）'] === '103.00' && row['每吨毛利元'] === '5.00' && /'每吨测算毛利（未扣资金成本）（元\/吨）'/.test(require('fs').readFileSync(path.join(AI, 'tools2.js'), 'utf8')), '⑥ 通用判类：表头里有「元」的吨相关列按元出 2 位，批次表测算毛利列头带单位'); } }
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
