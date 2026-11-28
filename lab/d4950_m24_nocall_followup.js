// d4950 · 问197 真调后修 M24：追问（「改成Φ25×9000」）没调工具就答「库龄 22 天」→ 程序拦（nocall.js 的带单位数硬拦，与问法无关）。
// 反证：D4950_MUT=off 撤掉这一层，红队项必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
if (process.env.D4950_MUT === 'off') {
  process.env.AI_PREROUTE = '0'; process.env.AI_PREFETCH = '0';   // 问1276：预取（问932 追问固定流程）已先于模型取数，反证要连预取一起撤才能见到「模型自己编」那层
  const f = path.join(AI, 'nocall.js'); const mm = load('cloudfunctions/ai/nocall.js', { replace: [{ from: '(part2.match(UNIT_NUM) || [])', to: '([])' }] });
  require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] };
}
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
let REPLY = '';
llm._setModel(async p => { const msg = { role: 'assistant', content: REPLY }; return { text: REPLY, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } }; });
const ask = async (who, q, reply, history) => { REPLY = reply; as(who); seed(S); const r = await ai.main({ action: 'assistant', question: q, history }); return (r && r.data) || r || {}; };
const H = [{ role: 'user', content: 'Φ20×12000库存多少吨' }, { role: 'assistant', content: 'Φ20×12000库存如上。' }];
(async () => {
  const RED = [
    ['o-sA', '改成Φ25×9000', '库龄 22 天。', /22/],
    ['o-sA', '改成Φ25×9000', '库存 580 吨。', /580/],
    ['o-sA', '那Φ18×9000呢', '还有 12 车在途，约 340 吨。', /12 车|340/],
    ['o-sA', '改成Φ25×9000', '单价 3512 元。', /3512/]
  ];
  for (const [who, q, rep, re] of RED) {
    const d = await ask(who, q, rep, H);
    ok(!re.test(String(d.text || '')) && /以上数据取自/.test(String(d.text || '')), '红队「' + q + '」：无工具编的数不在最终回答（回答「' + String(d.text).slice(0, 36).replace(/\n/g, ' ') + '」）');
  }
  const PASS = [
    ['o-sA', '改成Φ25×9000', '好的，我来查 Φ25×9000 的库存。', /Φ25×9000/],
    ['o-sA', '那 20 吨呢', '您说的是 20 吨，我先确认一下规格。', /20(\.000)? 吨/]
  ];
  for (const [who, q, rep, re] of PASS) {
    const d = await ask(who, q, rep, H);
    ok(re.test(String(d.text || '')), '放行「' + q + '」：问句里就有的数照旧（回答「' + String(d.text).slice(0, 36).replace(/\n/g, ' ') + '」）');
  }
  // 问1276：追问现在先走程序预取（问932），模型编数的路在线上被多层挡住；这里直钉 nocall.bad 这一层本身（撤掉 UNIT_NUM 那层＝红）
  { const NC = require(path.join(AI, 'nocall.js')); const c = { asksOurs: /库存|在库/, market: /行情/, srcText: 'Φ20×12000库存如上。', oursPart: t => t, asst: {} };
    ok(NC.bad('库龄 22 天。', '改成Φ25×9000', [], c).length === 1, '直钉 nocall.bad：没取数、上文没有的带单位数被拦（库龄 22 天）');
    ok(NC.bad('库存 580 吨。', '改成Φ25×9000', [], c).length === 1, '直钉 nocall.bad：库存 580 吨被拦');
    ok(NC.bad('好的，我来查 Φ25×9000 的库存。', '改成Φ25×9000', [], c).length === 0, '直钉 nocall.bad：问句里就有的数不拦'); }
  process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
})();
