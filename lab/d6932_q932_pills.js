// -*- coding: utf-8 -*-
// 问932：每个出过的追问提示，点了必须出答案（走程序固定流程并行取数，不经模型选工具）。
//   用户原话：「回答完之后会给几个提示，但是点上去也没效果，也照样回答不出来，这不是很尴尬吗」
//   ①首问→取回 pick；②带着上文（history）逐个点每个 send 型提示：模型调用 tools 必须为空（没让模型选工具）、模型看到「查询结果数据」（真取了数）、回答非空；
//   ③反证：签名 calls 被撤（fixed 置假）→ 点了走模型选工具（tools 非空），本演练必红；换人／改 oid／AI_PREROUTE=0 都不走固定流程。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.AI_PICK_SECRET = process.env.AI_PICK_SECRET || 'lab-test-secret';   // 问940 起线上没配钥匙就不认点选，演练配测试钥匙（只补环境，断言不动）
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const PS = require(path.join(AI, 'pickstore.js'));
const FU = require(path.join(AI, 'followups.js'));
const llm = require(path.join(AI, 'llm.js'));
const tc = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } });
let N = 0, K = 0; const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };
let PLAN = [], SEEN = [];
llm._setModel(async p => {
  const msgs = p.messages || [], toolMsgs = msgs.filter(m => m.role === 'tool'), nt = (p.tools || []).length;
  const hasData = msgs.some(m => String(m.content || '').indexOf('【以下是查询结果数据') >= 0) || toolMsgs.length > 0;
  SEEN.push({ nt, hasData });
  let msg;
  if (nt && !toolMsgs.length && PLAN.length) msg = { role: 'assistant', content: '', tool_calls: PLAN.map((c, i) => tc('c' + i, c.name, c.args)) };
  else msg = { role: 'assistant', content: hasData ? '已按数据回答。' : '没有取数的回答。' };
  return { text: msg.content, messages: msgs.concat([msg]), usage: { total_tokens: 1 } };
});
const ai0 = load('cloudfunctions/ai/index.js');
// 反证用：把固定流程入口条件里的 fixed 置假（等于撤掉本次修复）
const aiOff = load('cloudfunctions/ai/index.js', { replace: [{ from: "pickV.opt.fixed === true", to: 'false' }] });
const call = async (ai, who, e, plan) => { PLAN = plan || []; SEEN = []; as(who); seed(S); const r = await ai.main(Object.assign({ action: 'assistant' }, e)); return r || {}; };
const FIRST = [
  ['o-bT', '本月出了多少货', [{ name: 'getOutbound', args: {} }]],
  ['o-bT', '螺纹钢Φ12还剩多少', [{ name: 'getStock', args: { spec: '螺纹钢Φ12×9000' } }]],
  ['o-bT', '今天的挂牌价', [{ name: 'getPrices', args: {} }]],
  ['o-bT', '本月毛利多少', [{ name: 'getMargin', args: {} }]],
  ['o-bT', '各规格还能撑几天', [{ name: 'getRunout', args: {} }]],
  ['o-bT', '预付额度还剩多少', [{ name: 'getCredit', args: {} }]],
  ['o-bT', '待我审批的有哪些', [{ name: 'getApprovals', args: {} }]],
  ['o-bT', '今天到了几车货', [{ name: 'getArrivals', args: {} }]],
  ['o-sA', '本月出了多少货', [{ name: 'getOutbound', args: {} }]],
  ['o-sA', '现在库存多少', [{ name: 'getStock', args: {} }]],
  ['o-k', '现在库存多少', [{ name: 'getStock', args: {} }]],
  ['o-k', '今天到了几车货', [{ name: 'getArrivals', args: {} }]],
  ['o-p', '各规格还能撑几天', [{ name: 'getRunout', args: {} }]],
  ['o-a', '本月出了多少货', [{ name: 'getOutbound', args: {} }]],
];
(async () => {
  let pills = 0, answered = 0; const bad = [];
  const taps = [];
  for (const [who, q, plan] of FIRST) {
    const d = (await call(ai0, who, { question: q }, plan)).data || {};
    const pk = d.pick; if (!pk || !pk.opts) continue;
    const hist = [{ role: 'user', content: q }, { role: 'assistant', content: String(d.text || '已答') }];
    for (const o of pk.opts) {
      if (o.act !== 'send' || /^改成/.test(o.t) || /^导出/.test(o.send)) continue;       // 改模式胶囊（改成导出／研判）和导出确认卡另论（导出要出文件，仍走原流程），不在固定流程范围
      pills++; taps.push({ who, q, pk, o, hist });
      const r = await call(ai0, who, { question: o.send, pick: { pid: pk.pid, oid: o.oid }, history: hist }, []);
      const nt = SEEN.reduce((s, x) => s + x.nt, 0), data = SEEN.some(x => x.hasData), txt = String((r.data && r.data.text) || '');
      const good = r.ok === true && txt.length > 0 && nt === 0 && (data || (SEEN.length === 0 && !/没有取数/.test(txt)));   // 程序直出（不调模型）也算答出
      if (good) answered++; else bad.push(who + '「' + q + '」→「' + o.t + '」ok=' + r.ok + ' 工具数=' + nt + ' 取到数=' + data + ' 回答=' + txt.slice(0, 20));
    }
  }
  ok(pills >= 20, '共试点 ' + pills + ' 个提示（≥20）');
  ok(bad.length === 0, '每个出过的提示都点得出数或明说单据里没有：' + answered + '/' + pills + (bad.length ? '；失败：' + bad.slice(0, 6).join('；') : ''));
  // 注：重开历史会话时前端只有 fups（无签名），点了是普通接着问——这一类不在本演练范围，交回报告列为没验到
  { const d = (await call(ai0, 'o-sA', { question: '现在库存多少' }, [{ name: 'getStock', args: {} }])).data || {};
    ok(!(d.pick && d.pick.opts || []).some(o => /批次明细/.test(o.t)) && !(d.fups || []).some(f => /批次明细/.test(f.t)), '分公司业务经理：入库批次被工具闸住 → 不出「批次明细」提示（点了只会无权限）'); }
  // 反证 1：撤掉修复 → 点提示走模型选工具（工具数>0），本演练必红
  const t0 = taps.find(t => t.who === 'o-bT' && t.q === '本月出了多少货');
  if (t0) {
    await call(aiOff, t0.who, { question: t0.o.send, pick: { pid: t0.pk.pid, oid: t0.o.oid }, history: t0.hist }, []);
    ok(SEEN.some(x => x.nt > 0), '反证：撤掉固定流程 → 点提示又回到模型选工具（工具数 ' + SEEN.map(x => x.nt).join('/') + '），修复确实起作用');
    // 反证 2：换人点（他人的 pid）→ 不执行
    let r = await call(ai0, 'o-sA', { question: t0.o.send, pick: { pid: t0.pk.pid, oid: t0.o.oid }, history: t0.hist }, []);
    ok(r.ok === false, '换人点他人的提示 → 拒绝（ok=' + r.ok + '）');
    // 反证 3：改 oid
    r = await call(ai0, t0.who, { question: t0.o.send, pick: { pid: t0.pk.pid, oid: 'o99' }, history: t0.hist }, []);
    ok(r.ok === false, '改 oid → 拒绝（ok=' + r.ok + '）');
    // 反证 4：开关
    process.env.AI_PREROUTE = '0';
    await call(ai0, t0.who, { question: t0.o.send, pick: { pid: t0.pk.pid, oid: t0.o.oid }, history: t0.hist }, []);
    ok(SEEN.some(x => x.nt > 0), 'AI_PREROUTE=0 → 不走固定流程（总开关仍管用）');
    delete process.env.AI_PREROUTE;
  }
  // 客户（guest）：不出追问提示，更不会有固定流程
  const g = (await call(ai0, 'o-g', { question: '现在库存多少' }, [{ name: 'getStock', args: {} }])).data || {};
  ok(!g.pick || (g.pick.opts || []).every(o => !o.calls), '客户岗位：不带固定流程调用');
  // 上一轮没有工具／走了兜底：不出需要取数的提示（点了答不出的提示不许给）
  const nt = (await call(ai0, 'o-bT', { question: '你好' }, [])).data || {};
  ok(!nt.pick || (nt.pick.opts || []).every(o => o.act !== 'send' || /^改成/.test(o.t)), '上一轮没用工具：不出要取数的提示');
  console.log(K ? '✗ 共 ' + K + ' 项失败' : '全部通过：' + N + ' 项');
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常', e && e.stack || e); process.exit(2); });
