// d3351 · 问088 L426 预警历史命中：只给封存回测过的压库关注档挂命中数，其余写「—」
// 钉住：数与封存方案（周报高度版 方案.md：命中 7，晚 2，漏 1，误报 0）一致；两端常量同值；
//   利息超毛利（G16）无回测，卡上写「—」；界面写「历史命中」；样本不足达标线不显示数
// 反证：MUT=<k>
const L = require('./lib_d313x');
const HF = 'cloudfunctions/ai/hitrate.js', RF = 'cloudfunctions/ai/remind_stock.js', MH = 'miniprogram/pages/report/hitrate.js';
const MUTS = {
  fake_g16: [RF, "excessFen: intFen - grossFen, hit: '—' });", "excessFen: intFen - grossFen, hit: '62%' });"],
  line_low: [HF, "const LINE = 7;", "const LINE = 1;"],
  bad_sum: [HF, "early: 4, late: 2", "early: 5, late: 2"],
  no_cell: ['miniprogram/pages/aiask/index.js', "concat(x.hit ? [{ label: '历史命中', v: x.hit }] : [])", "concat([])"],
  no_block: ['miniprogram/pages/report/index.wxml', '<text class="brd">历史命中</text>', '<text class="brd"></text>'],
  mini_drift: [MH, "early: 4, late: 2", "early: 3, late: 2"]
};
L.mutate(MUTS);
const { ok, src } = L;
(async () => {
  console.log('\n【d3351】问088 L426 预警历史命中' + (process.env.MUT ? '（撤修：' + process.env.MUT + '）' : ''));
  const H = require('../cloudfunctions/ai/hitrate.js'), M = require('../miniprogram/pages/report/hitrate.js');
  const h = H.hitOf('press');
  ok(h && h.sample === 7 && h.early === 4 && h.late === 2 && h.miss === 1 && h.falseAlarm === 0, '压库关注档：样本 7、提前 4、晚 2、漏 1、误报 0');
  ok(H.hitOf('g16') === null && H.hitOf('interest') === null, '没回测的规则（利息超毛利等）不给数');
  ok(/命中 7，晚 2，漏 1，误报 0/.test(src('docs/设计/周报高度版-20261017/方案.md')), '封存方案原文仍是命中 7、晚 2、漏 1、误报 0');
  ok(M.H.sample === h.sample && M.H.early === h.early && M.H.late === h.late && M.H.miss === h.miss && M.H.falseAlarm === h.falseAlarm && M.LINE === H.LINE, '页面端常量与云端同值');
  ok(M.cells().length === 5 && M.cells()[0].v === '7', '半屏五格：样本、提前、晚、漏、误报');
  ok(/hit: '—'/.test(src(RF)), 'G16 利息超毛利卡历史命中写「—」，不编数');
  ok(/label: '历史命中'/.test(src('miniprogram/pages/aiask/index.js')), '问 AI 回答卡渲染「历史命中」格');
  ok(/历史命中/.test(src('miniprogram/pages/report/index.wxml')) && /hit: HR\.cells\(\)/.test(src('miniprogram/pages/report/index.js')), '报告压库半屏挂「历史命中」');
  L.done(__filename, MUTS);
})();
