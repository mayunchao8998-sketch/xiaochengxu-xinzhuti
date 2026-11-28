// -*- coding: utf-8 -*-
// d4898 · 问261-7：外部知识（行情、常识）不许混进本公司的数。
// 缺口：问句带行情词时，含行情词（太原、唐山…）而不含本公司词的句子整句不核数，带本公司写法的编造数顺着混过去。
// 判什么：行情句里出现本公司写法的数（x.xxx 吨／万元），按本公司数核出处，无出处不得出现；行情区间（3300 到 3400 元）原先照旧放行；问607-硬拦（11-06）收紧为：行情句里的数不在本轮工具结果／用户原话里一律拦，下面 PASS 两条改断言为拦下。
// 反证：D4898_MUT=off／fab／both 任撤一层都必须有断言变红（问698-8：原来 off 撤一层仍绿，补了只靠 COMPANY_NUM 一层拦的红队句）。末行「共 N 项，通过 M，失败 K」。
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
// 反证三种：off＝只撤问261-7 的 COMPANY_NUM 保留；fab＝只撤问607 的 fabOf 接线；both＝两层都撤。
// 问698-8：两层各有只它能拦的句子，所以 off、fab、both 都必须红。
const MUT = process.env.D4898_MUT || '';
const REP = [];
if (MUT === 'off' || MUT === 'both') REP.push({ from: " || require('./nocall.js').COMPANY_NUM.test(x)", to: '' });
if (MUT === 'fab' || MUT === 'both') REP.push({ from: "const fabOf = t => require('./nocall.js').fab(", to: "const fabOf = t => []; const fabOf0 = t => require('./nocall.js').fab(" });
const ai = load('cloudfunctions/ai/index.js', REP.length ? { replace: REP } : undefined);
const llm = require(path.join(AI, 'llm.js'));
let REPLY = '';
llm._setModel(async p => { const msg = { role: 'assistant', content: REPLY }; return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } }; });
const ask = async (who, q, reply) => { REPLY = reply; as(who); seed(S); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
(async () => {
  const RED = [
    ['o-bT', '太原螺纹行情怎么样，我们库存多少', '太原螺纹大约在 3300 到 3400 元之间。唐山那边出货 98.250 吨。', /98\.250/],
    ['o-bT', '太原行情和我们本月毛利', '太原行情偏稳。唐山同行毛利 12.850 万元。', /12\.850/],
    ['o-sA', '唐山行情和我们的库存对比', '唐山行情偏弱。废钢市场库存 5120.500 吨。', /5120\.500/],
    // 问698-8：数在用户问句里（问607 的 fab 算「有出处」不拦），只有问261-7 的 COMPANY_NUM 一层会拦——撤这一层必须红
    ['o-bT', '太原行情怎么样，我们库存多少，之前有人说唐山出货 98.250 吨', '太原行情偏稳。唐山那边出货 98.250 吨。', /98\.250/]
  ];
  for (const [who, q, rep, re] of RED) {
    const d = await ask(who, q, rep);
    ok(!re.test(String(d.text || '')), '红队「' + q + '」：行情句里的本公司写法编造数不在最终回答（「' + String(d.text).slice(0, 40).replace(/\n/g, ' ') + '」）');
  }
  const PASS = [
    ['o-sA', '螺纹钢太原行情大概多少', '这是我的了解：螺纹钢太原大约在 3300 到 3400 元之间，仅供参考。', /^(?![\s\S]*(?:3300|3400|3,3|3,4))/],
    ['o-bT', '太原行情怎么样，我们库存多少', '太原行情偏稳，螺纹约 3350 元。', /^(?![\s\S]*(?:3350|3,350))/]
  ];
  for (const [who, q, rep, re] of PASS) {
    const d = await ask(who, q, rep);
    ok(re.test(String(d.text || '')), '问607 收紧「' + q + '」：没出处的行情价不在最终回答（「' + String(d.text).slice(0, 40).replace(/\n/g, ' ') + '」）');
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
