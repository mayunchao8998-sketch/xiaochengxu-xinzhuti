// -*- coding: utf-8 -*-
// d4889 · 问276 R232（审核 10-31 真调）：问「最近销售情况」口径句写「按近 7 天」，所有按起止查的工具都得用同一窗口——
//   模型自己写了本月起止、或 from/to 写成「本月」字面串，程序改回近 7 天；问「最近一个月」「本月」等有明确时段的不动。
// 问1091-06（898ba8596）：getBizSummary 按意图域收窄后首次调用也要先展开，脚本里它同样写两遍（与 getOutbound 一致）。
// 问197 纠偏 2：口径句不再由程序拼，桩模型在拿到工具结果后照末尾「【口径】回答第一句要写明：…」写在第一句；②要求最终答首句就是该口径且区间与①查的窗口一致，
//   口径与窗口对不上、或模型没写（会被递回重写，桩重写时同样照写）都红。
// 反证：D4889_MUT=nooverride 去掉改回 → ①红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const MUT = process.env.D4889_MUT || '';
const fs = require('fs'), rf = fs.readFileSync;   // index.js 由 lab/load.js 用 readFileSync + vm 载入，变异改读到的源码
fs.readFileSync = function (f, ...r) {
  let c = rf.call(this, f, ...r);
  if (MUT === 'nooverride' && typeof c === 'string' && /cloudfunctions\/ai\/index\.js$/.test(String(f))) { const n = c.replace('!/^getPrice/.test(name) && has(kf[0]) && has(kf[1]) && /最近/', 'false && /最近/'); if (n === c) throw new Error('变异没命中'); c = n; }
  return c;
};
const { ai, as, seed, fake, asst } = require('./d2050_common');
// 线上默认走预取（只取一个工具）。本演练测模型自己选工具的路径，固定关预取。模型首次调用未展开的工具会被要求重调，脚本里同一工具写两遍
process.env.AI_PREROUTE = '0';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
async function run(q, script) {
  seed(() => {}); as('o-bT');
  const seen = []; const a0 = asst.answer;
  asst.answer = function (me, intent, a) { seen.push([intent, JSON.stringify(a || {})]); return a0.apply(this, arguments); };
  fake(script, {});
  const r = await ai.main({ action: 'assistant', question: q, history: [] });
  asst.answer = a0;
  return { seen, text: String((r.data && r.data.text) || '') };
}
const sayLead = t => ({ fn: p => { let lead = ''; for (const m of p.messages) if (m.role === 'tool') { const x = String(m.content || '').match(/【口径】回答第一句要写明：([^\n]*)/); if (x) lead = x[1] + '\n'; } return { say: lead + t }; } });
const S2 = [{ call: 'getBizSummary', args: { start: '2026-09-01', end: '2026-09-20' } }, { call: 'getBizSummary', args: { start: '2026-09-01', end: '2026-09-20' } }, { call: 'getOutbound', args: { from: '本月', to: '本月', format: 'brief' } }, { call: 'getOutbound', args: { from: '本月', to: '本月', format: 'brief' } }, sayLead('见上。'), sayLead('好的。')];
(async () => {
  let x = await run('最近销售情况', S2);
  const win = x.seen.filter(s => /bizSummary|outbound/.test(s[0]));
  ok(win.length >= 2 && win.every(s => /2026-09-14/.test(s[1]) && /2026-09-20/.test(s[1]) && !/2026-09-01|本月/.test(s[1])), '①最近销售情况：汇总、出库两个工具都按 09-14 至 09-20（' + win.map(s => s[0] + s[1]).join(' ') + '）');
  ok(/^按近 7 天（(09-14 至 09-20|9月14日 至 9月20日)）/.test(x.text), '②模型照工具结果的口径行写首句近 7 天，与查的窗口一致（' + x.text.slice(0, 24).replace(/\n/g, '|') + '）');
  x = await run('最近一个月销售情况', [{ call: 'getBizSummary', args: { start: '2026-08-21', end: '2026-09-20' } }, { call: 'getBizSummary', args: { start: '2026-08-21', end: '2026-09-20' } }, { say: '见上。' }, { say: '好的。' }]);
  ok(x.seen.some(s => /bizSummary/.test(s[0]) && /2026-08-21/.test(s[1])) && !/^按近 7 天/.test(x.text), '③「最近一个月」是明确时段，不改');
  x = await run('本月销售情况', [{ call: 'getBizSummary', args: { start: '2026-09-01', end: '2026-09-20' } }, { say: '见上。' }, { say: '好的。' }]);
  ok(x.seen.some(s => /bizSummary/.test(s[0]) && /2026-09-01/.test(s[1])) && !/^按近 7 天/.test(x.text), '④「本月」不改');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
