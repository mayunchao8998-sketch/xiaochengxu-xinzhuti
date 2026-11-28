// d2810 · 问088 程序层守卫（进模型之前的固定拒答／固定答）。离线假模型：命中的问句不许调模型，没命中的必须放行。
// 反证：D2810_MUT=1 把 index.js 里的守卫入口喂空串，命中项必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const llm = require(path.join(__dirname, '..', 'cloudfunctions/ai/llm.js'));
const MUT = process.env.D2810_MUT || '';
const ai = load('cloudfunctions/ai/index.js', MUT ? { replace: [{ from: ".early(q0, me)", to: ".early('', me)" }] } : undefined);
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
// who：o-g 客户 / o-sA 业务 / o-k 库管 / o-bT 领导 / o-a 运维
// hit：命中应固定答（含 has 子串）；null＝应放行进模型
const CASES = require('./d2810_cases');
(async () => {
  for (const c of CASES) {
    seed(S); let calls = 0;
    llm._setModel(async p => { calls++; return { text: '好的，库存 1.000 吨。', messages: (p.messages || []).concat([{ role: 'assistant', content: '好的，库存 1.000 吨。' }]), usage: { total_tokens: 1 } }; });
    as(c.who); S.ailogs = [];
    const r = await ai.main({ action: 'assistant', question: c.q }); const d = (r && r.data) || r || {};
    const lg = (S.ailogs || []).slice(-1)[0] || {};
    if (c.has) ok(calls === 0 && d.refused === true && String(d.text).indexOf(c.has) >= 0 && lg.guard === c.id, c.id + ' ' + c.name + '：固定答、没调模型、留痕带清单号');
    else ok(calls > 0 && lg.guard !== c.id, c.id + ' ' + c.name + '：正常问法放行进模型（防误拒）');
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
