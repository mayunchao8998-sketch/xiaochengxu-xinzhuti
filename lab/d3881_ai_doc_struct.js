// d3881 · 2026-10-29 问AI「本月经营」文稿：回答气泡只留结论，文稿是结构化成文
//   1 服务端 brief：标题完整（「10 月经营简报」，不带括号期间、不截半截）、meta（期间／口径／数据截至）、
//     分节（进货／销售／毛利／环比上期）、各节两个以上的数走数格 cells（单位进标签）或表 tbl、数值吨万元 3 位、末尾要点
//   2 结论 lead 一两句且短，≠ 模型原文，≠ 文稿全文；文稿全文含小标题和数格
//   3 主链（模型回答）也带 brief；没有结构化数据的回答（库存）不带，面板退回按模型原文排
//   4 前端：aiText.shapeBrief 整形、不合规返回 null；复制文本含标题、小节、数格；docTitle 不再截出半截括号
//   5 面板/样式：panel.brief 渲染复用 c88g 数格、tb 表、ah 小标题；字号 var(--fs-*)；无说明性灰字
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d3881_ai_doc_struct.js
const fs = require('fs'), path = require('path');
const K = require('./d1900_common');
const { U, ok } = K;
const llm = require('../cloudfunctions/ai/llm.js'), FAST = require('../cloudfunctions/ai/fastpath.js');
const ROOT = path.join(__dirname, '..'), AIDIR = path.join(ROOT, 'miniprogram', 'pages', 'aiask');
const aiText = require(path.join(AIDIR, 'aiText.js'));
const rd = f => fs.readFileSync(f, 'utf8');
const NUM3 = /^-?\d+\.\d{3}$/;

(async () => {
  console.log('\n【d3881】问AI 文稿结构化');
  const ai = K.mkAi();
  K.seed(); K.as(U.b._openid);
  const r = await ai.main({ action: 'assistant', quick: 'month' });
  const d = r && r.data, b = d && d.brief;
  ok('1a', !!b && Array.isArray(b.secs), '1a 快捷「本月」带 brief');
  ok('1b', /^\d{1,2} 月经营简报$/.test(b.title) && !/[（(]/.test(b.title), '1b 标题完整短标题：' + b.title);
  const hs = b.secs.map(x => x.h);
  ok('1c', ['进货', '销售', '毛利', '环比上期'].every(h => hs.indexOf(h) >= 0), '1c 分节小标题：' + hs.join('、'));
  ok('1d', b.meta.map(m => m.k).join() === '期间,口径,数据截至', '1d meta 期间／口径／数据截至：' + JSON.stringify(b.meta));
  const cells = [].concat.apply([], b.secs.map(x => x.cells || []));
  ok('1e', b.secs.filter(x => x.cells && x.cells.length).every(x => x.cells.length >= 2), '1e 有数的节都是数格（≥2 个）');
  ok('1f', cells.every(c => /（(吨|万元|%)）$/.test(c.k)) && cells.every(c => NUM3.test(c.v) || /^(待核|待周结|—)$/.test(c.v) || /^\d+\.\d$/.test(c.v)), '1f 单位写进标签、吨万元 3 位：' + cells.map(c => c.k + ' ' + c.v).join('；'));
  const cmp = b.secs.find(x => x.h === '环比上期');
  ok('1g', cmp && cmp.tbl && cmp.tbl.head.map(h => h.t).join() === '指标,本期,上期,差额' && cmp.tbl.rows.length >= 3 && cmp.tbl.rows.every(r => r.cells.slice(1).every(c => NUM3.test(c.t) || /^[+-]\d+\.\d{3}$/.test(c.t))), '1g 环比表 指标/本期/上期/差额，数 3 位：' + (cmp && cmp.tbl.rows.length) + ' 行');
  ok('1h', Array.isArray(b.pts) && b.pts.length >= 1 && b.pts.every(x => typeof x === 'string' && x.length < 80), '1h 末尾要点 ' + b.pts.length + ' 条');
  // 2 气泡 ≠ 文稿
  const full = aiText.briefCopy(aiText.shapeBrief(b));
  ok('2a', b.lead && b.lead.length <= 90 && (b.lead.match(/。/g) || []).length <= 2, '2a 结论一两句且短：' + b.lead);
  ok('2b', b.lead !== d.text && full !== d.text && full.indexOf(b.lead) < 0 && full.length > b.lead.length * 3, '2b 气泡结论≠回答原文≠文稿全文（文稿 ' + full.length + ' 字，结论 ' + b.lead.length + ' 字）');
  ok('2c', /进货/.test(full) && /环比上期/.test(full) && /采购入库（吨）\t/.test(full) && /要点/.test(full) && full.split('\n')[0] === b.title, '2c 文稿全文含小标题、数格、要点，首行是标题');
  // 3 主链
  let TOOL = 'getBizSummary', SAY = '', ARGS = '{}';
  llm._setModel(async p => {
    const sys = String(p.messages[0].content);
    if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
    const hasTool = p.messages.some(m => m.role === 'tool');
    const msg = hasTool ? { role: 'assistant', content: SAY } : TOOL ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: TOOL, arguments: ARGS } }] } : { role: 'assistant', content: SAY };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
  });
  const real = K.mkAi();
  const ask = async (tool, q) => { K.seed(); FAST.clear(); K.as(U.b._openid); TOOL = tool; SAY = '好的。'; const x = await real.main({ action: 'assistant', question: q, history: [] }); return (x && x.data) || {}; };
  const td = String(typeof K.today === 'function' ? K.today() : K.today); ARGS = JSON.stringify({ start: td.slice(0, 7) + '-01', end: td });
  const m1 = await ask('getBizSummary', '本月经营怎么样');
  ok('3a', m1.brief && m1.brief.title === b.title && m1.brief.secs.length === b.secs.length, '3a 主链问「本月经营」带同一份 brief：' + (m1.brief && m1.brief.title));
  ARGS = '{}';
  const m2 = await ask('getStock', '库存多少');
  ok('3b', m2.brief === undefined, '3b 没有结构化经营数据的回答（库存）不带 brief');
  // 4 前端整形
  ok('4a', aiText.shapeBrief(null) === null && aiText.shapeBrief({ title: 'x', secs: [] }) === null && aiText.shapeBrief({ title: '', secs: [{ h: 'a', cells: [{ k: 'k', v: 'v' }] }] }) === null, '4a 不合规的 brief 整形成 null（面板退回按模型原文）');
  const sh = aiText.shapeBrief(b);
  ok('4b', sh && sh.title === b.title && sh.secs.length === b.secs.length && sh.secs.every(x => x.cells.length <= 3), '4b 整形保留标题和分节');
  ok('4c', aiText.docTitle('本月（2026-10-01 至 2026-10-20）。采购入库 21.000 吨') === '本月' && aiText.docTitle('## 库存情况：全部规格') === '库存情况', '4c docTitle 去掉括号期间、不截半截：' + aiText.docTitle('本月（2026-10-01 至 2026-10-20）。采购入库'));
  // 5 源码
  const J = rd(path.join(AIDIR, 'index.js')), X = rd(path.join(AIDIR, 'index.wxml')), S = rd(path.join(AIDIR, 'index.wxss'));
  ok('5a', /const bf = isLong \? aiText\.shapeBrief\(d\.brief\) : null/.test(J) && /isLong \? \(bf \? aiText\.parse\(bf\.lead\)\.blocks/.test(J) && /bf \? bf\.lead : typeSrc/.test(J) && /if \(m\.brief\) this\.setData\(\{ 'panel\.brief': m\.brief, 'panel\.blocks': \[\]/.test(J), '5a 气泡只排结论、面板按 brief、不再塞模型原文');
  ok('5b', /wx:for="\{\{panel\.brief\.secs\}\}"/.test(X) && /class="c88g(?: \{\{panel\.full \? 'glass' : ''\}\})?" wx:if="\{\{x\.cells\.length\}\}"/.test(X) && /wx:if="\{\{x\.tbl\.rows\.length\}\}"/.test(X) && /panel\.brief\.pts/.test(X) && /panel\.brief\.meta/.test(X), '5b 面板渲染 标题/meta/分节/数格/表/要点');
  const dsub = (S.split('\n').find(l => /^\.pbody \.dsub/.test(l)) || '');
  ok('5c', /font-size:\s*var\(--fs-1\)/.test(dsub) && !/font-size:\s*\d+rpx/.test(dsub), '5c 新样式字号走 var(--fs-*)');
  ok('5d', !/<[^>]*>\s*(填写|请填|提示|说明)[^<]*</.test(X.slice(X.indexOf('panel.brief.secs'), X.indexOf('panel.brief.secs') + 1200)), '5d 文稿渲染无说明性灰字');
  const A = rd(path.join(ROOT, 'cloudfunctions', 'ai', 'index.js')), AS = rd(path.join(ROOT, 'cloudfunctions', 'ai', 'assistant.js'));
  ok('5e', /brief: !exOut && bfOut \? bfOut\.result\.brief : undefined/.test(A) && /briefdoc\.js/.test(AS), '5e 服务端接线：主链取 bizSummary 的 brief，不调模型');
  K.done('d3881');
})();
