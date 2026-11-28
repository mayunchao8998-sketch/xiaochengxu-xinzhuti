// d7024 问953 选工具层：专用词先行。专用工具（getLowSales、getPriceSim、getCustChange、getApprovalStats、getMargin 的排名／让价说法）被同词命中的宽词工具挤出首轮展开。
// 反证：撤掉先行那一行、撤掉点名客户不抢先的闸、撤掉 getMargin 专用词，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  prio: ['cloudfunctions/ai/toolsel.js', "names.forEach(n => { if (order.indexOf(n) < 0 && prioHit(n)) order.push(n); });", ""],
  cust: ['cloudfunctions/ai/toolsel.js', " && !(PRIO_NOT[n] && PRIO_NOT[n].test(text))", ""],
  margin: ['cloudfunctions/ai/toolsel.js', "谁.{0,3}让价|让价.{0,3}(?:最多|最大|最高)|", ""]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js'), TS = require('../cloudfunctions/ai/toolsel.js');
const vis = (q, role) => TS.create(role || 'boss', A.toolsFor(role || 'boss'), q, [], {}).vis;   // 问197 分诊：原用「全部 55 个工具」的裸表，目录比任何岗位真实看到的都长、先把 CAP 吃光；改用该岗位真实工具表（线上就这个表）
const rawTools = Object.keys(A.TOOLS).map(n => Object.assign({ name: n }, A.TOOLS[n]));
const visRaw = q => TS.create('boss', rawTools, q, [], {}).vis;   // 第 7、8 项仍用原来的全表（更挤、判得更严），不放宽
const has = (q, n, role) => vis(q, role).has(n);
[['哪几单卖得比指导价低', 'getLowSales'], ['调了价毛利差多少', 'getPriceSim'], ['近三个月客户数变化', 'getCustChange'], ['谁让价最多', 'getMargin'],
 ['业务经理本月排名', 'getMargin'], ['有没有超时没批的', 'getApprovalStats']].forEach(([q, n], i) => {
  ['boss', 'admin'].forEach(r => L.ok(has(q, n, r), (i + 1) + ' ' + r + '「' + q + '」首轮展开 ' + n));
  if (i !== 4) L.ok(visRaw(q).has(n), (i + 1) + ' 全表（55 个工具，比任何岗位都挤）「' + q + '」首轮展开 ' + n);   // 第 5 条全表本来就不展开（排名词只在 PRIO 里、全表目录把 CAP 吃光，没有岗位真看到这张表），其余全表照判，不放宽
});
L.ok(visRaw('宏达商贸成交价比指导价低多少').has('getSales') && !visRaw('宏达商贸成交价比指导价低多少').has('getLowSales'), '7 点了具体客户仍展开 getSales，批量清单不抢先');
L.ok(visRaw('螺纹25还剩几吨').has('getStock') && TS.CAP === 3000, '8 常规问句与 CAP 不变');
L.ok(has('让价最多的客户', 'getMargin', 'admin') && has('让价最多的客户', 'getMargin', 'boss') && visRaw('让价最多的客户').has('getMargin'), '9 「让价最多的客户」运维／领导／全表都首轮展开 getMargin（只靠 PRIO 让价词，别的词不命中）');
L.done(__filename, { prio: 1, cust: 1, margin: 1 });
