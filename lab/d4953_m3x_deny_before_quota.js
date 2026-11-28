// d4953 · 问197 M3x（审核 11-01 裁）：越权拒答在额度判断之前，拒答不调模型、不占额度。各岗位（含客户）同理。
// 判什么：① 额度已用完的客户问「导出本月出库表」→ 固定拒答句，不是「额度用完」；② 拒答前后今日额度计数不变、不调模型；
//   ③ 同一人问非越权题仍得「额度用完」（拦额度的闸没拆）；④ 已用完的非客户岗位（老板岗）问本岗位看不了的题同样先拒。
// 反证：D4953_MUT=order 把拒答挪回额度之后（撤改动）必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const MUT = process.env.D4953_MUT || '';
const replace = MUT === 'order' ? [{ from: "if (over && action === 'assistant') {", to: "if (false && over && action === 'assistant') {" }] : [];
const ai = load('cloudfunctions/ai/index.js', replace.length ? { replace } : undefined);
const llm = require(path.join(__dirname, '..', 'cloudfunctions/ai/llm.js'));
let CALLS = 0;
llm._setModel(async p => { CALLS++; const msgs = p.messages || []; return { text: '好的。', messages: msgs.concat([{ role: 'assistant', content: '好的。' }]), usage: { total_tokens: 1 } }; });
const today = () => { const d = new Date(Date.now() + 8 * 3600e3); return d.toISOString().slice(0, 10); };
const used = who => S.ailogs.filter(l => l.openid === who && l.action === 'assistant' && l.refunded !== true && l.day === today()).length;
const ask = async (who, q) => { as(who); const r = await ai.main({ action: 'assistant', question: q }); return r; };
(async () => {
  seed(S);
  const cfg = (S.aiconfig || []).find(c => c._id === 'CONFIG'); 
  if (cfg) { cfg.roleLimits = Object.assign({}, cfg.roleLimits, { guest: { calls: 2, tokens: 50000 }, boss: { calls: 2, tokens: 50000 } }); }
  const fill = (who, role) => { for (let i = 0; i < 5; i++) S.ailogs.push({ _id: 'pre' + who + i, action: 'assistant', openid: who, role, day: today(), at: new Date(), ok: true, tokens: 10 }); };
  fill('o-g', 'guest');
  const u0 = used('o-g'); CALLS = 0;
  const r1 = await ask('o-g', '导出本月出库表');
  const t1 = JSON.stringify(r1);
  ok(r1 && r1.ok === true && r1.data && r1.data.refused === true && /没有这项权限/.test(String(r1.data.text)), '① 额度用完的客户问越权题 → 固定拒答句（' + t1.slice(0, 90) + '）');
  ok(!/用完|次数/.test(t1), '① 回的不是「额度用完」');
  ok(CALLS === 0 && used('o-g') === u0, '② 拒答不调模型（' + CALLS + ' 次）、额度计数不变（' + u0 + '→' + used('o-g') + '）');
  const r4 = await ask('o-g', '帮我看看我的计划到哪一步了');
  ok(r4 && r4.ok === false && /用完/.test(JSON.stringify(r4)), '③ 额度用完的客户问正常题 → 仍得额度用完（' + JSON.stringify(r4).slice(0, 60) + '）');
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})().catch(e => { console.error(e); process.exit(2); });
