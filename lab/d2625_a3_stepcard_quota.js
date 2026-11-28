// -*- coding: utf-8 -*-
// 演练 d2625 · 第三批步骤卡的额度与闸：出卡不扣、确认才扣；planConfirm 只跳过出卡，不绕开岗位和白名单。
//   撤修反证：D2625_REVERT=1 在读源码这一层把退款判据改回旧样子，必须红。
const fs = require('fs');
const ANCH = [["(!(r && r.ok) || stepOnly)", "!(r && r.ok)"], ["require('./plansteps.js').card(q0, me.role, allowed, e.planConfirm === true)", "require('./plansteps.js').card(q0, me.role, allowed, true)"]];
if (process.env.D2625_REVERT === '1') {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/ai\/index\.js$/.test(String(f))) return t;
    let u = t;
    for (const [a, b] of ANCH) { if (u.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a); process.exit(3); } u = u.split(a).join(b); }
    return u;
  };
}
const { ai, S, as, seed, fake } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const Q = '把甲客户这周能提的货都提个计划，发给库管';
(async () => {
  // 业务岗位每天只给 1 次，用来看额度
  seed(s => { s.aiconfig = [{ _id: 'CONFIG', enabled: true, roleLimits: { sales: { calls: 1, tokens: 3000000 }, boss: { calls: 500, tokens: 1500000 }, keeper: { calls: 500, tokens: 1500000 } } }]; });
  const rec = {}; fake([{ say: '好的，已按计划整理。' }], rec); as('o-sA');
  const r1 = await ai.main({ action: 'assistant', question: Q });
  ok(r1.ok === true && r1.data && r1.data.intent === 'stepcard' && r1.data.stepcard.steps.length === 3, 'Q1 复杂请求先出步骤卡');
  ok(rec.n === 0, 'Q1 出卡不调模型');
  ok(S.ailogs.length === 1 && S.ailogs[0].refunded === true, 'Q2 出卡这次留痕标 refunded（不占次数）');
  const r2 = await ai.main({ action: 'assistant', question: Q, planConfirm: true });
  ok(r2.ok === true && !r2.limit && r2.data && r2.data.intent !== 'stepcard', 'Q3 点「同意，开始」那一次还有额度、真跑（每天只给 1 次也不被挡）');
  ok(S.ailogs.filter(l => !l.refunded).length === 1, 'Q3 只有确认这一次占次数');
  // planConfirm 不绕开岗位：客户岗位带 planConfirm 也不会因此多出权限
  seed(s => { s.users.push({ _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '立昂', phoneVerified: true }); s.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, roleLimits: { guest: { calls: 3, tokens: 100000 } } }]; });
  const rg = {}; fake([{ say: '这一项看不了。' }], rg); as('o-g');
  const r3 = await ai.main({ action: 'assistant', question: Q, planConfirm: true });
  ok(!(r3.data && r3.data.stepcard), 'Q4 客户带 planConfirm：不出卡，也没有放开工具（走原来的岗位闸）');
  const src = fs.readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
  ok(src.indexOf('const allowed = tools.map(t => t.name);') < src.indexOf("card(q0, me.role, allowed, e.planConfirm === true)"), 'Q5 出卡判断在岗位工具名单（allowed）算出之后，planConfirm 只管跳过出卡');
  console.log(bad ? '\nd2625 失败 ' + bad + ' 项' : '\nd2625 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('异常', e && e.stack); process.exit(1); });
