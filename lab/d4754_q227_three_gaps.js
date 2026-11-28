// -*- coding: utf-8 -*-
// d4754 问227 五步对照表三缺口：
//  第 2 步（范围含糊要问）：「近期」「这阵子」含糊时段 → 问；公司领导／运维说「分公司」没说哪家 → 问；说了具体单位、各／所有、业务经理 → 不问
//  第 3 步（工具出错给下一步）：工具查询抛错 → 不整句失败，给「先缩小范围／重问／联系运维」指引，且不带数字
//  第 5 步（版式先结论再依据，问197 纠偏）：依据行在前、结论行在后 → 算违反，递回混元重写一次；重写后还违反出失败一行；程序不再挪行
//  反证：摘掉对应模块 → 三处各自变红
const { ai, S, as, d, seed, fake } = require('./d2050_common');
const AF = require('../cloudfunctions/ai/askfirst.js'), LO = require('../cloudfunctions/ai/layout.js'), EG = require('../cloudfunctions/ai/errguide.js');
const asst = require('../cloudfunctions/ai/assistant.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const ALLOWED = ['getOutbound', 'getSales', 'getMargin'];
const det = (role, q) => AF.detect(q, { role: role, _openid: 'o-x' }, { staff: [], custNames: [], today: '2026-09-20', allowed: ALLOWED, history: [] });
const U = (id, name, role) => ({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: '公司领导' });
(async () => {
  // 第 2 步
  let r = det('boss', '近期出了多少货');
  ok(r && r.pick && /哪一段时间/.test(r.pick.lead), '②「近期」含糊→问时段');
  r = det('boss', '这阵子卖了多少');
  ok(r && r.pick && /哪一段时间/.test(r.pick.lead), '②「这阵子」含糊→问时段');
  r = det('boss', '本月近期出了多少货');
  ok(!r, '②说了本月不问');
  r = det('admin', '分公司本月卖了多少');
  ok(r && r.pick && /哪一家分公司/.test(r.pick.lead) && r.pick.opts.length >= 3 && /分公司/.test(r.pick.opts[0].send), '②运维说「分公司」没说哪家→问单位');
  r = det('admin', '电商分公司本月卖了多少');
  ok(!r, '②说了具体单位不问');
  r = det('admin', '各分公司本月卖了多少');
  ok(!r, '②说了「各」不问');
  r = det('sales', '分公司本月卖了多少');
  ok(!r, '②业务经理不出单位选项（范围本来就是自己的）');
  // 第 3 步
  seed(S2 => { S2.users.push(U('ad', '运维', 'admin')); });
  as('o-ad'); fake([{ call: 'getSales', args: {} }, { call: 'getSales', args: {} }, { say: '好的。' }], {});
  const origAns = asst.answer;
  asst.answer = async (me, intent, a, t, env) => { if (intent === 'sales') throw new Error('读库超时'); return origAns(me, intent, a, t, env); };
  let t = (await ai.main({ action: 'assistant', question: '这个月业务整体情况，帮我看看有什么问题' })).data.text;
  ok(/联系运维/.test(t) && /再问一次/.test(t) && !/\d/.test(t), '③工具出错→给下一步指引、不带数字：' + t);
  const og = EG.guide; EG.guide = () => '现在查不到。';
  as('o-ad'); fake([{ call: 'getSales', args: {} }, { call: 'getSales', args: {} }, { say: '好的。' }], {});
  t = (await ai.main({ action: 'assistant', question: '这个月业务整体情况，帮我看看有什么问题' })).data.text;
  ok(!/联系运维/.test(t), '③反证：摘掉指引→没有下一步（变红证明有效）');
  EG.guide = og; asst.answer = origAns;
  // 第 5 步（问197 纠偏：LO.conclusionFirst 已删，只检不改；违反则递回混元重写一次，重写后还违反出 FAIL_LINE）
  ok(typeof LO.conclusionFirst === 'undefined', '⑤程序挪行的 conclusionFirst 已删');
  ok(LO.violates('根据查询结果：本月成交 30.000 吨。\n结论：本月成交 30.000 吨，没有下滑。') === true, '⑤依据在前结论在后→算违反');
  ok(LO.violates('结论：成交 30 吨。\n依据：本月查询。') === false, '⑤已经先结论的不违反');
  ok(LO.violates('本月成交 30.000 吨。') === false, '⑤单行不违反');
  const RV = require('../cloudfunctions/ai/revise.js');
  const BAD = '根据查询结果：本月成交 30.000 吨。\n结论：本月成交 30.000 吨。', GOOD = '结论：本月成交 30.000 吨，我按提示重排了。\n依据：根据查询结果。';
  const hasNote = p => p.messages.some(m => m.role === 'user' && String(m.content || '').indexOf('上一版回答违反了') >= 0);
  const run = async (second) => {
    seed(S2 => { S2.users.push(U('ad', '运维', 'admin')); });
    const rec = {}, noted = [];
    as('o-ad'); fake([{ call: 'getSales', args: {} }, { say: BAD }, { fn: p => { noted.push(hasNote(p)); return { say: second }; } }], rec);
    const t = (await ai.main({ action: 'assistant', question: '这个月卖得怎么样，有什么问题吗' })).data.text;
    return { t: String(t), noted: noted };
  };
  let rr = await run(GOOD);
  ok(/^结论/.test(rr.t) && rr.t.indexOf('我按提示重排了') >= 0, '⑤端到端：模型先写依据→递回重写后第一行是结论、是模型重写的那句：' + rr.t.slice(0, 40));
  ok(rr.noted.length === 1 && rr.noted[0] === true, '⑤重写那次的提示里带「上一版回答违反了」且只重写一次');
  rr = await run(BAD);
  ok(rr.t !== RV.FAIL_LINE && /^2026-09-01 至 2026-09-20：成交 1 笔、30\.000 吨/.test(rr.t) && !/根据查询结果|依据|结论/.test(rr.t) && rr.noted.length === 1, '⑤重写后第一行仍是依据→问666 出程序骨架答（工具成品句打头），模型的依据在前稿不进正文、不是失败一行：' + rr.t.slice(0, 40));
  const ov = LO.violates; LO.violates = () => false;
  rr = await run(GOOD);
  ok(!/^结论/.test(rr.t) && rr.noted.length === 0, '⑤反证：撤掉版式检（不重写）→依据还在前（变红证明有效）');
  LO.violates = ov;
  // 反证二：撤掉 index.js 里的重写（revise 的 note 不递回）→ 不会得到模型重写句
  const on = RV.violations; RV.violations = () => [];
  rr = await run(GOOD);
  ok(!/^结论/.test(rr.t) && rr.noted.length === 0, '⑤反证：撤掉整套重写检→依据还在前（变红证明有效）');
  RV.violations = on;
  console.log(bad ? '红 ' + bad : 'd4754 全绿'); process.exit(bad ? 1 : 0);
})();
