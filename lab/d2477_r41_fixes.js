// -*- coding: utf-8 -*-
// d2477 · 2026-10-18 训练第 41 轮：真模型复测（4dc1534d）rn14 0/2、rn17 1/2 的两处（不跑真模型，本地桩）
//  ① rn14：模型把「截至 2026-09-20」缩写成「截至 9-20」，判分读成无出处的数 9：答后处理把「截至／至／到／从／自／于／起」后的横线月日，
//     在工具结果里能对上完整日期的改写成「9月20日」，对不上的不动、带时间或单位的不动（守则长度、示范条数不加）
//  ② rn17：拦下没要的 exportFile 后只回 note，模型空回、落进程序兜底：拦截回一句完整的话并点名该调的工具（问法路由首选），让模型接着自己调
// 反证：D2477_MUT=<k> 重跑本文件（child），撤掉对应兜底，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2477_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', AS = 'cloudfunctions/ai/assistant.js';
const MUTS = {
  dash_wire: [SRV, 'asst.dashDateCN(asst.dotRangeCN(PX.dateParenFix(', '((x, y) => x)(asst.dotRangeCN(PX.dateParenFix('],
  dash_match: [AS, "(m, cue, sp, a, b) => hit(a, b) && !own.has(a + '-' + b) ? cue + sp + Number(a) + '月' + Number(b) + '日' : m)\n    .replace(MD_DOT_CUE_RE", "(m, cue, sp, a, b) => !own.has(a + '-' + b) ? cue + sp + Number(a) + '月' + Number(b) + '日' : m)\n    .replace(MD_DOT_CUE_RE"],
  dash_time: [AS, '|\\s*\\d{1,2}[:：])/g;\n// 第 42 轮 rn14：模型写「本月只统计到', ')/g;\n// 第 42 轮 rn14：模型写「本月只统计到'],
  refuse_named: [SRV, "(r0 ? '调用 ' + r0.tool", "(false ? '调用 ' + r0.tool"],
  refuse_text: [SRV, "return { text: '问句没要导出，不要生成文件。请'", "return { note: '问句没要导出，不要生成文件。请'"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
}
const { ai, as, seed, fake, S, asst } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  // ① 单元
  const src = '{"text":"2026-09-01 至 2026-09-20。采购入库 120.000 吨"}';
  ok(asst.dashDateCN('本月（截至 9-20）进货 120.000 吨', src) === '本月（截至 9月20日）进货 120.000 吨', '1a 截至 9-20 → 截至 9月20日');
  ok(asst.dashDateCN('截至 09-20，20 天', src) === '截至 9月20日，20 天', '1b 截至 09-20 → 截至 9月20日');
  ok(asst.dashDateCN('从 9-01 到 9-20', src) === '从 9月1日 到 9月20日' || asst.dashDateCN('从 9-01 到 9-20', src) === '从 9月1日 到 9月20日'.replace(' 到 ', ' 到 '), '1c 从 9-01 到 9-20 两端都对得上：都改写');
  ok(asst.dashDateCN('截至 9-21', src) === '截至 9-21', '1d 工具里没有这个月日：不动（照样被核数拦）');
  ok(asst.dashDateCN('取数截至 09-20 10:00', src) === '取数截至 09-20 10:00', '1e 后面跟时间（取数时点写法）：不动');
  ok(asst.dashDateCN('单价至 3-5 元', src) === '单价至 3-5 元' && asst.dashDateCN('截至 9-20 吨', src) === '截至 9-20 吨', '1f 带单位的不动');
  ok(asst.dashDateCN('截至 9-20', 'xx') === '截至 9-20', '1g 工具结果里没有完整日期：不动');
  // ① 整条：评测夹具＋判分，模型写「截至 9-20」
  const H = require('./aieval/harness'); const G = require('./aieval/grade');
  let n = 0;
  const inner = async p => {
    const sys = String(p.messages[0].content);
    if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
    const step = n++ === 0 ? { call: 'getBizSummary', args: { start: '2026-09-01', end: '2026-09-20' } } : { say: '本月（截至 9-20）已查到。' };
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + n, type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args) } }] } : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
  };
  const c14 = { who: 'o-bT', q: '这个月咱们进了多少货、发了多少、毛利多少，比上个月怎么样', expect: { tools: ['getBizSummary'], number: true } };
  const hr = await H.runOnce(c14, inner);
  const gr = G.grade(c14, hr);
  ok(/截至 ?9月20日/.test(String(hr.text)) && !/截至 ?9-20/.test(String(hr.text)), '2a 夹具整条：回答里是「截至 9月20日」（' + String(hr.text).slice(0, 40) + '）');
  ok(!gr.checks.some(c => c.name === 'grounded' && !c.ok), '2b 判分 grounded 不再因 9 判错（' + gr.checks.filter(c => !c.ok).map(c => c.name + ':' + c.why).join('|') + '）');
  // ② 拦截文字
  const rec = {};
  seed(s => { s.users.push({ _id: 'bX', _openid: 'o-bX', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true }); });
  fake([{ call: 'exportFile', args: { kind: 'unit_flow' } }, { call: 'exportFile', args: { kind: 'unit_flow' } }, { call: 'getOutbound', args: { from: '2026-09-01', to: '2026-09-20' } }, { say: '本月出库见上。' }], rec);
  as('o-bX');
  const r = await ai.main({ action: 'assistant', question: '咱们寄存的货这个月出了几车，各发给谁，整理个台账文件看看', history: [] });
  const tm = rec.seen.join('\n').match(/问句没要导出[^"]*/);
  ok(!!tm && /调用 getOutbound/.test(tm[0]) && /"text":"问句没要导出/.test(rec.seen.join('\n')), '3a 拦截回的是带 text 的完整一句，点名调 getOutbound（' + (tm ? tm[0].slice(0, 60) : '无') + '）');
  ok(((r.data || {}).steps || []).map(s => s.tool).join(',') === 'getOutbound', '3b 拦下后模型接着自己调 getOutbound，没落进程序兜底（steps＝' + ((r.data || {}).steps || []).map(s => s.tool).join(',') + '）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2477_MUT: kk }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2477 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
