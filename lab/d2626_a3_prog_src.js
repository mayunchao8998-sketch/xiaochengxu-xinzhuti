// -*- coding: utf-8 -*-
// 演练 d2626 · 进度卡与出处半屏的服务端数据：prog.steps 由本次真实调用的计划类工具组装；出处带 batch、line（只用已有数据）。
//   撤修反证：D2626_REVERT=1 在读源码层去掉组装/透传，必须红。
const fs = require('fs');
const ANCH = [["prog: require('./plansteps.js').progOf(outs),", "/*x*/"]];
if (process.env.D2626_REVERT === '1') {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/ai\/index\.js$/.test(String(f))) return t;
    let u = t;
    for (const [a, b] of ANCH) { if (u.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a); process.exit(3); } u = u.split(a).join(b); }
    return u;
  };
}
const { ai, as, seed, fake } = require('./d2050_common');
const P = require('../cloudfunctions/ai/plansteps.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  ok(P.progOf([{ tool: 'getStock', result: {} }]) === undefined, 'P1 没用计划类工具：不给进度卡');
  const g = P.progOf([{ tool: 'getMyPlans', result: {} }, { tool: 'getStock', result: {} }, { tool: 'getPlanProgress', denied: true }]);
  ok(g && g.steps.length === 3 && g.steps[0].n === '查我的计划' && g.steps[0].st === 'done' && g.steps[2].st === 'stuck', 'P2 按调用顺序排，被拒的标 stuck');
  ok(P.progOf([{ tool: 'getMyPlans' }, { tool: 'getMyPlans' }]).steps.length === 1, 'P3 同一步不重复');
  // 出处透传
  const A = fs.readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/ai/assistant.js'), 'utf8');
  ok(/batch: String\(x\.batch\)/.test(A) && /Number\.isInteger\(Number\(x\.line\)\) && Number\(x\.line\) > 0 \? \{ line: Number\(x\.line\) \} : \{\}/.test(A), 'P4 出处透传 batch、line，且只收日期样式／正整数');
  const C = fs.readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/ai/core.js'), 'utf8');
  ok(/batch: b\.date, line: b\.line/.test(C), 'P5 srcIns 的批次＝入库日期、原行＝入库单行号（已有数据，无新查询）');
  // 运行：业务岗位真调 getMyPlans，回答带 prog
  seed(s => { s.aiconfig = [{ _id: 'CONFIG', enabled: true, roleLimits: { sales: { calls: 50, tokens: 3000000 } } }]; });
  fake([{ call: 'getMyPlans', args: {} }, { say: '你名下的计划如下。' }], {}); as('o-sA');
  const r = await ai.main({ action: 'assistant', question: '我的计划到哪了' });
  const pr = r.data && r.data.prog;
  ok(r.ok === true && pr && Array.isArray(pr.steps) && pr.steps.length >= 1 && pr.steps[0].n === '查我的计划', 'P6 回答返回带 prog.steps');
  console.log(bad ? '\nd2626 失败 ' + bad + ' 项' : '\nd2626 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('异常', e && e.stack); process.exit(1); });
