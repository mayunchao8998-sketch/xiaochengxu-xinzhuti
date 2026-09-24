// d146 · 重挂计划链接（actRelinkPlan + matchPlanOrder + group8 自动配对）
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const api = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
const mine = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'mine', 'index.js'), 'utf8');

console.log('【d146】重挂计划链接');

console.log('\n① 函数存在与注册');
ok(/async function actRelinkPlan\(me, e\)/.test(api), 'actRelinkPlan 函数声明');
ok(/case 'relinkPlan'/.test(api), 'dispatch 注册 relinkPlan');
ok(/function matchPlanOrder\(plan, order\)/.test(api), 'matchPlanOrder 共用函数存在');

console.log('\n② matchPlanOrder 判据');
const mfn = api.match(/function matchPlanOrder\(plan, order\)\s*\{([\s\S]*?)\n\}\n/);
if (mfn) {
  const body = mfn[1];
  ok(/customerName/.test(body), '读 plan.customerName');
  ok(/planDate/.test(body), '读 plan.planDate');
  ok(/7 \* 86400000/.test(body), '日期 7 天窗口');
  ok(/totalWeight/.test(body), '比对吨数');
  ok(/plan\.rows/.test(body) && /order\.items/.test(body), '规格集合比对');
  ok(/!planParty/.test(body) || /planParty.*为空/.test(body), '空客户名拒绝');
  ok(/!pDate/.test(body) || /pDate.*为空/.test(body), '空日期拒绝');
  ok(/!planSpecs/.test(body) || /planSpecs.*为空/.test(body), '空规格拒绝');
  ok(/return null/.test(body), '全部通过返回 null');
} else {
  ok(false, '未能提取 matchPlanOrder 函数体');
}

console.log('\n③ actRelinkPlan 调用 matchPlanOrder');
const rfn = api.match(/async function actRelinkPlan\(me, e\)\s*\{([\s\S]*?)\nasync function /);
if (rfn) {
  const body = rfn[1];
  ok(/matchPlanOrder\(plan, targetOrder\)/.test(body), 'actRelinkPlan 调用 matchPlanOrder');
  ok(!/customerName/.test(body.replace(/matchPlanOrder[\s\S]*$/, '')),
     'actRelinkPlan 不重复写对暗号逻辑（matchPlanOrder 之前无 customerName 比较）');
}

console.log('\n④ group8 自动配对');
ok(/r\.relink/.test(api) && /status.*auto/.test(api), 'group8 结果含 relink.status=auto');
ok(/matchPlanOrder\(p, o\)/.test(api), 'group8 自动配对调用 matchPlanOrder');
ok(/candidates\.length === 1/.test(api), '唯一命中标 auto');
ok(/candidates\.length === 0/.test(api) || /candidates\.length.*0/.test(api), '零命中标 manual');

console.log('\n⑤ 前端重挂');
ok(/relinkPlan/.test(mine), 'mine 页调用 relinkPlan');
ok(/RELINK-GO/.test(mine), 'mine 页带 apply:RELINK-GO 执行写入');
var defIdx = mine.indexOf('_relinkG8()');
var defIdx2 = mine.indexOf('_relinkG8()', defIdx + 1);
var relinkBlock = defIdx2 > 0 ? mine.substring(defIdx2, defIdx2 + 1500) : '';
ok(/auditDupCode/.test(relinkBlock), '重挂完成后重跑自检');

console.log('\n⑥ 权限');
if (rfn) {
  ok(/me\.role !== 'admin'/.test(rfn[1]), '服务端仅 admin 可执行');
}
ok(/role === 'admin'/.test(mine) || /role.*admin/.test(mine), '前端仅 admin 显示重挂按钮');

console.log('\n⑦ 五道闸（经 matchPlanOrder 共用）');
ok(/客户不一致/.test(api), '客户不一致拒绝路径');
ok(/日期不在窗口内/.test(api), '日期不在窗口拒绝路径');
ok(/吨数不一致/.test(api), '吨数不一致拒绝路径');
ok(/规格集合不一致/.test(api), '规格不一致拒绝路径');
ok(/已被计划.*挂着/.test(rfn?.[1] || ''), '目标单已被挂着拒绝');

console.log('\n' + (bad ? '❌ ' + bad + ' 项失败' : '✅ 全部通过'));
process.exit(bad ? 1 : 0);
