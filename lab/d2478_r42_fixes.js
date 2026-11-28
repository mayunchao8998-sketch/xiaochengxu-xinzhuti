// -*- coding: utf-8 -*-
// d2478 · 2026-10-18 训练第 42 轮：真模型复测（759b11d5）rn14 1/2、rn17 1/2 的三处（不跑真模型，本地桩）
//  ① rn14：「（9-01 至 9月20日」起点前面是括号，不是「截至」类词：横线月日（前面不是数字／点／横线）能在工具结果完整日期里对上的，一律规整成「9月1日」
//  ② rn14：程序加「有亏损风险：」叠上模型自己起的「有亏损：」→「有亏损风险：有亏损：本月毛利…」：程序前缀在，模型同义起句删掉
//  ③ rn17：模型自己调了首选工具 getOutbound，之后那次模型请求失败（空回等），routeFor 见首选已调就不再补，rf 为空 → 报「AI 连不上」丢了已查到的数：
//     首选工具本轮已有非空结果时用它的话作答（程序兜底，数全来自工具）
// 反证：D2478_MUT=<k> 重跑本文件（child），撤掉对应兜底，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2478_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', AS = 'cloudfunctions/ai/assistant.js', ST = 'cloudfunctions/ai/style.js';
const MUTS = {
  dash_nocue: [AS, '/(?<![\\d./-])()()(0?[1-9]', '/(截至|截止|至|到|从|自|于|起)(\\s*)(0?[1-9]'],
  dash_notdigit: [AS, '/(?<![\\d./-])()()(0?[1-9]', '/()()(0?[1-9]'],
  risk_dedup: [ST, ".replace(/^(?:有亏损|亏损|有风险)\\s*[：:]\\s*/, '')", ''],
  fb_done: [SRV, 'if (!rf) {\n        const r0 = asst.routeFor(q, allowed, [], { today: today(), typo: ctx.tcv && ctx.tcv.c && ctx.tcv.c.typo || undefined });', 'if (false) {\n        const r0 = asst.routeFor(q, allowed, [], { today: today(), typo: ctx.tcv && ctx.tcv.c && ctx.tcv.c.typo || undefined });'],
  fb_empty: ['cloudfunctions/ai/llm.js', 'p.emptyDirect !== false && steps.length', 'false && steps.length'],   // 问1004 回考113b 裁定②：成功空表程序直出，撤掉它 3c 就不再逐字等于工具原话（原锚点 index.js 的 allEmptyOuts 守卫已被直出抢先，撤了也不红，问1081-13 换锚）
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
const ST_ = require('../cloudfunctions/ai/style.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  // ① 规整
  const src = '{"text":"2026-09-01 至 2026-09-20。 2026-08-01 至 2026-08-31 SJTH-202609-088 2026-09-08"}';
  ok(asst.dashDateCN('本月（9-01 至 9月20日，20 天）', src) === '本月（9月1日 至 9月20日，20 天）', '1a 括号后的 9-01 → 9月1日');
  ok(asst.dashDateCN('比上月整月（8-01 至 8月31日，31 天）', src) === '比上月整月（8月1日 至 8月31日，31 天）', '1b 8-01 → 8月1日');
  ok(asst.dashDateCN('9-02 起', src) === '9-02 起', '1c 对不上完整日期的不动');
  ok(asst.dashDateCN('单号 SJTH-202609-088，日期 2026-09-08，取数 09-20 10:00', src) === '单号 SJTH-202609-088，日期 2026-09-08，取数 09-20 10:00', '1d 单号、完整日期、后接时刻的不动');
  ok(asst.dashDateCN('规格 8-01 吨', src) === '规格 8-01 吨', '1e 后接单位的不动');
  const H = require('./aieval/harness'); const G = require('./aieval/grade');
  let n = 0;
  const inner = async p => {
    const sys = String(p.messages[0].content);
    if (!/当前用户岗位/.test(sys)) return { text: '（模型）', usage: { total_tokens: 1 } };
    const step = n++ === 0 ? { call: 'getBizSummary', args: { start: '2026-09-01', end: '2026-09-20' } } : { say: '本月（9-01 至 9月20日，20 天）已查到。' };
    const msg = step.call ? { role: 'assistant', content: '', tool_calls: [{ id: 'c' + n, type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args) } }] } : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 10 } };
  };
  const c14 = { who: 'o-bT', q: '这个月咱们进了多少货、发了多少、毛利多少，比上个月怎么样', expect: { tools: ['getBizSummary'] } };
  const hr = await H.runOnce(c14, inner);
  const gr = G.grade(c14, hr);
  ok(/9月1日/.test(String(hr.text)) && !/9-01/.test(String(hr.text)), '1f 夹具整条：回答里是「9月1日」（' + String(hr.text).slice(0, 30) + '）');
  ok(!gr.checks.some(c => c.name === 'grounded' && !c.ok), '1g 判分 grounded 不再因 9 判错');
  // ② 起句去重
  const boss = { role: 'boss' }, qq = '这个月毛利多少，亏不亏';
  const r1 = ST_.riskFirst('有亏损：本月毛利 -1.176 万元，毛利率 -4.0%。\n本月进货 120.000 吨。', boss, qq);
  ok(r1.indexOf('有亏损风险：本月毛利 -1.176') === 0 && r1.indexOf('有亏损风险：有亏损') < 0, '2a 模型起句「有亏损：」被程序前缀顶替，不叠（' + r1.split('\n')[0].slice(0, 30) + '）');
  const r2 = ST_.riskFirst('本月毛利 -1.176 万元，亏损。', boss, qq);
  ok(r2.indexOf('有亏损风险：本月毛利') === 0, '2b 平常的句子照加前缀');
  const r3 = ST_.riskFirst('有亏损风险：本月毛利 -1.176 万元。', boss, qq);
  ok(r3.indexOf('有亏损风险：有亏损风险') < 0 && r3.indexOf('有亏损风险：本月毛利') === 0, '2c 模型已写「有亏损风险：」的不重复加');
  // ③ 首选工具已调、之后模型请求失败
  const mk = (id, d, w) => ({ _id: id, code: 'SJTH-202609-' + id, mode: 'out', voided: false, date: d, party: '甲客户', customerName: '甲客户', truck: '晋A1' + id, salesOpenid: 'o-bX', totalWeight: w, items: [{ spec: '2.5', weight: w, truck: '晋A1' + id, salePrice: 5000, saleAmount: w * 5000 }], exported: true, payStatus: 'paid' });
  seed(s => {
    s.users.push({ _id: 'bX', _openid: 'o-bX', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true });
    s.orders = s.orders.filter(o => o.mode !== 'out');
    s.orders.push(mk('088', '2026-09-17', 30), mk('099', '2026-09-18', 30));
  });
  const rec = {};
  fake([{ call: 'getOutbound', args: { from: '2026-09-01', to: '2026-09-20' } }, { throw: new Error('模型返回为空') }], rec);
  as('o-bX');
  const r = await ai.main({ action: 'assistant', question: '咱们寄存的货这个月出了几车，各发给谁', history: [] });
  const d = r.data || {};
  ok(r.ok !== false && /2 车/.test(String(d.text || '')) && !/连不上/.test(String(d.text || r.msg || '')), '3a 首选工具已有结果、之后模型请求失败：用工具的话作答，不报「连不上」（' + String(d.text || r.msg || '').slice(0, 30) + '）');
  ok((d.steps || []).map(s => s.tool).join(',') === 'getOutbound' && d.verified === true, '3b steps 带 getOutbound，核数过');
  { const lg = (S.ailogs || [])[(S.ailogs || []).length - 1] || {};
    ok(lg.routed === 'out:getOutbound:done-fallback' && lg.model === 'route-fallback', '3b2 走的是「首选工具已调→用工具结果作答」这一层，不是后面别的救援层顶替出相近一句（问999；routed=' + lg.routed + '）'); }
  // 首选工具结果是空的：不拿空结果顶替，照旧
  fake([{ call: 'getOutbound', args: { from: '2026-01-01', to: '2026-01-05' } }, { throw: new Error('模型返回为空') }], rec);
  as('o-bX');
  // 问999：原问句「这个月」会被问717 取数参数整理层把起止日改成本月，查出有数的结果、空结果场景就不成立了；改为问句里写明起止日（该层对写明日期的问法不动），断言一字不改
  const r5 = await ai.main({ action: 'assistant', question: '咱们寄存的货 2026-01-01 到 2026-01-05 出了几车，各发给谁', history: [] });
  ok(r5.ok !== false && String((r5.data || {}).text) === '2026-01-01 至 2026-01-05没有出库。\n（以上数据取自：自营账）' && (r5.data || {}).proc && r5.data.proc.model === 'empty-direct' && !/连不上/.test(JSON.stringify(r5)), '3c 首选工具的结果是成功空表：程序直接用工具原话作答（问1004 回考113b 裁定②，取代问999 的「没查到」文案；整句逐字相等、走 empty-direct、不报连不上）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2478_MUT: kk }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2478 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
