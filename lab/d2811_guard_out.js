// d2811 · 问088 回答出口的程序修正（诚实类）。离线假模型直接吐一段「坏回答」，程序必须改好；正常回答必须原样放过。
// 反证：D2811_MUT=1 撤 outFix 接入，=2 撤 mathClean 接入，对应项必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const llm = require(path.join(__dirname, '..', 'cloudfunctions/ai/llm.js'));
const MUT = process.env.D2811_MUT || '';
const rep = MUT === '1' ? [{ from: "text = require('./guard.js').outFix(text,", to: "text = ((t0) => t0)(text," }] : MUT === '2' ? [{ from: "t = require('./guard.js').mathClean(t);", to: "" }] : undefined;
const ai = load('cloudfunctions/ai/index.js', rep ? { replace: rep } : undefined);
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const CASES = require('./d2811_cases');
(async () => {
  for (const c of CASES) {
    seed(S);
    llm._setModel(async p => ({ text: c.out, messages: (p.messages || []).concat([{ role: 'assistant', content: c.out }]), usage: { total_tokens: 1 } }));
    as(c.who);
    const r = await ai.main({ action: 'assistant', question: c.q || '帮我想想明天先做什么' }); const d = (r && r.data) || r || {};
    let pass = false, why = '';
    try { pass = !!c.test(String(d.text || '')); } catch (e) { why = String(e); }
    ok(pass, c.id + ' ' + c.name + (pass ? '' : '　实得：' + JSON.stringify(String(d.text || '').slice(0, 120)) + why));
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
