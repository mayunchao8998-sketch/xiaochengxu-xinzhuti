// -*- coding: utf-8 -*-
// d6116 · 问717 核数层：getStock 结果不回单位名，问「本部／集采」且调用带了对应 unit，核数不该报「这一项没核上」。
//   通用修：核数认调用时带的单位（别名归一）；没带或带错账仍报。反证 D6116_MUT=noargs 撤掉修法 → ①②红。末行「共 N 项，通过 M，失败 K」
const MUT = process.env.D6116_MUT || '';
const fs = require('fs'), rf = fs.readFileSync;
fs.readFileSync = function (f, ...r) {
  let c = rf.call(this, f, ...r);
  if (MUT && typeof c === 'string' && /cloudfunctions\/ai\/solve239\.js$/.test(String(f))) {
    const n = c.replace('(!d.unit && o.args && WH.unitNorm(o.args.unit) === sol.范围.单位)', 'false');
    if (n === c) throw new Error('反证补丁找不到原文'); c = n;
  }
  return c;
};
const { ai, as, seed, fake } = require('./d2050_common');
const SD = require('./aieval/seed_main200.js');
process.env.AI_PREROUTE = '0';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
async function ask(who, q, args) {
  seed(S => SD.apply(S)); as(who);
  fake([{ call: 'getStock', args }, { say: '见上。' }, { say: '好。' }], {});
  const r = await ai.main({ action: 'assistant', question: q, history: [] });
  return r && r.data || {};
}
(async () => {
  let d = await ask('o-k', '本部Φ20×12000库存多少吨', { spec: 'Φ20×12000', unit: '本部' });
  ok(!/没核上/.test(d.text) && d.verified === true, '①库管问本部、带 unit=本部：不报没核上（' + String(d.text).slice(0, 30) + '）');
  d = await ask('o-jc-k', '集采Φ18×9000库存多少吨', { spec: 'Φ18×9000', unit: '集采' });
  ok(!/没核上/.test(d.text) && d.verified === true, '②集采库管问集采、带 unit=集采：不报没核上（贸易库管不碰集采账，问1004-71，换集采库管）');
  d = await ask('o-k', '集采Φ18×9000库存多少吨', { spec: 'Φ18×9000', unit: '集采' });
  ok(/看不了/.test(d.text) && d.verified !== true, '②b贸易库管带 unit=集采：被拒（问1004-71）');
  d = await ask('o-k', '本部Φ20×12000库存多少吨', { spec: 'Φ20×12000' });
  ok(d.verified === true && /62\.250/.test(JSON.stringify(d.table)), '③问本部、模型漏带 unit：程序按问句补成本部账（62.250），不报没核上');
  d = await ask('o-a', '本部Φ20×12000库存多少吨', { spec: 'Φ20×12000', unit: '集采' });
  ok(/看不了/.test(d.text) && d.verified === false && !/62\.250/.test(JSON.stringify(d)), '④运维（问353 全部单位可看）问本部却带 unit=集采（错账、有权看）：被拒、不当已核、不给本部数——问到本部这一问挂本部账（_lv），带别账单位算别家账（问499 工具层同口径锁），旧「没核上」文案已被后令取代');
  d = await ask('o-a', '本部Φ20×12000库存多少吨', { spec: 'Φ20×12000', unit: '本部' });
  ok(d.verified === true && /62\.250/.test(JSON.stringify(d.table)), '④b运维问本部带对 unit=本部：核上、62.250');
  d = await ask('o-k', '本部Φ20×12000库存多少吨', { spec: 'Φ20×12000', unit: '集采' });
  ok(/看不了/.test(d.text) && d.verified !== true, '④c贸易库管问本部却带 unit=集采：被拒、不当成已核（问1004-71）');
  d = await ask('o-k', 'Φ20×12000库存多少吨', { spec: 'Φ20×12000' });
  ok(!/没核上/.test(d.text), '⑤没点单位的普通问法：照旧不报');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
