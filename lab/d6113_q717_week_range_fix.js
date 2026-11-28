// -*- coding: utf-8 -*-
// d6113 · 问717 O1b5afb（审核 11-07 分诊：问197 程序硬拦层）：问句只有一个单一时段（上周、本周、上月……），
//   模型把起止日填成别的一周，程序按 rangeOf 的结果纠正；对比类、走势类、写了具体日期的问法一律不纠正。
// 反证：D6113_MUT=nofix 去掉纠正 → ①②红；D6113_MUT=nocmp 去掉对比／走势排除 → ④⑤红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const MUT = process.env.D6113_MUT || '';
const fs = require('fs'), cp = require('child_process'), rf = fs.readFileSync;
fs.readFileSync = function (f, ...r) {
  let c = rf.call(this, f, ...r);
  if (MUT && typeof c === 'string' && /cloudfunctions\/ai\/index\.js$/.test(String(f))) {
    let n = c;
    if (MUT === 'nofix') n = c.replace('if (rg1 && single &&', 'if (false && rg1 && single &&');
    if (MUT === 'nocmp') n = c.replace('去年|同期|对比|相比|比上|环比|同比|分别|各月|每月|每周|每天|每日|逐日|按天|走势|趋势|变化|涨跌|曲线|', '');
    if (n === c) throw new Error('反证补丁找不到原文：' + MUT);
    c = n;
  }
  return c;
};
const { ai, as, seed, fake, asst } = require('./d2050_common');
process.env.AI_PREROUTE = '0';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
async function run(q, script) {
  seed(() => {}); as('o-bT');
  const seen = []; const a0 = asst.answer;
  asst.answer = function (me, intent, a) { seen.push([intent, JSON.stringify(a || {})]); return a0.apply(this, arguments); };
  fake(script, {});
  await ai.main({ action: 'assistant', question: q, history: [] });
  asst.answer = a0;
  return seen.filter(s => /outbound/i.test(s[0])).slice(0, 1);   // 只看第一次查询：后面的改查是 d2486 的旧机制，不归本修法
}
const WRONG = { from: '2026-09-13', to: '2026-09-19' };   // 模型把「上周」填成了别的一周（O1b5afb 原样）
const call = a => [{ call: 'getOutbound', args: a }, { say: '见上。' }, { say: '好的。' }];
(async () => {
  const has = (seen, f, t) => seen.length > 0 && seen.every(s => s[1].indexOf(f) >= 0 && s[1].indexOf(t) >= 0);
  let s = await run('上周25*9出了多少', call(WRONG));
  ok(has(s, '2026-09-07', '2026-09-13') && !/2026-09-19/.test(s.map(x => x[1]).join('')), '①上周：模型填的 09-13～09-19 被纠正为 09-07～09-13（' + s.map(x => x[1]).join('|') + '）');
  s = await run('本周25*9出了多少', call({ from: '2026-09-01', to: '2026-09-20' }));
  ok(has(s, '2026-09-14', '2026-09-20'), '②本周：纠正为 09-14～09-20（' + s.map(x => x[1]).join('|') + '）');
  s = await run('上周25*9出了多少', call({ from: '2026-09-07', to: '2026-09-13' }));
  ok(has(s, '2026-09-07', '2026-09-13'), '③模型填对了不动');
  s = await run('上周和本周出库对比', call(WRONG));
  ok(has(s, '2026-09-13', '2026-09-19'), '④对比类问法不纠正，保持模型填的（' + s.map(x => x[1]).join('|') + '）');
  s = await run('上周每天出库走势', call(WRONG));
  ok(has(s, '2026-09-13', '2026-09-19'), '⑤走势类问法不纠正（' + s.map(x => x[1]).join('|') + '）');
  s = await run('9月1日到9月10日出库，比上周多吗', call({ from: '2026-09-01', to: '2026-09-10' }));
  ok(has(s, '2026-09-01', '2026-09-10'), '⑥写了具体日期的问法不纠正');
  if (!MUT) {
    for (const m of ['nofix', 'nocmp']) {
      const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D6113_MUT: m }), encoding: 'utf8', timeout: 240000 });
      const out = String(r.stdout || '') + String(r.stderr || '');
      ok(r.status !== 0 && out.indexOf('失败 ') >= 0 && out.indexOf('反证补丁找不到') < 0, '反证 ' + m + '：撤修后必须有断言变红（退出码 ' + r.status + '）');
    }
  }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
