// -*- coding: utf-8 -*-
// d3267 · 问088 L374／L376／L377／L378／L380／L389／L394／L395／L399：问 AI 页纯函数（aicomp.js）。
// 重试 2、4、8 秒共 3 次；排队最多 3 条且同句防重；芯片按序；详略置灰只对两类领导和运维显示；岗位显示表。
const L = require('./lib_d313x');
L.mutate({
  gap: ['miniprogram/pages/aiask/aicomp.js', 'RETRY_GAP = [2, 4, 8]', 'RETRY_GAP = [1, 1, 1]'],
  max: ['miniprogram/pages/aiask/aicomp.js', 'RETRY_MAX = 3,', 'RETRY_MAX = 9,'],
  dup: ['miniprogram/pages/aiask/aicomp.js', "|| l.some(x => x.text === t && x.st === 'wait')", ''],
  qmax: ['miniprogram/pages/aiask/aicomp.js', 'Q_MAX = 3', 'Q_MAX = 30'],
  sendtake: ['miniprogram/pages/aiask/aicomp.js', "x && x.st === 'wait' ? {", 'x ? {'],
  lowshow: ['miniprogram/pages/aiask/aicomp.js', "const show = role === 'boss' || role === 'admin';", 'const show = true;'],
  procwho: ['miniprogram/pages/aiask/aicomp.js', "proc: ['@top', 'admin']", "proc: ['@top', 'admin', 'sales']"],
  voicefill: ['miniprogram/pages/aiask/aicomp.js', 'String(input || \'\') + t', 't']
});
const A = require('../miniprogram/pages/aiask/aicomp.js');
L.ok([1, 2, 3].map(A.retryGap).join() === '2,4,8' && A.RETRY_MAX === 3, '1 重试间隔 2、4、8 秒，共 3 次');
L.ok(A.retryCells(2, 4).map(c => c.k + '=' + c.v).join() === '第几次=2,共（次）=3,倒计时（秒）=4' && A.retryEnd().map(c => c.k).join() === '已重试（次）,共（次）', '2 重试数格：标签带单位');
L.ok(A.retryable(null) && A.retryable({ ok: false }) && !A.retryable({ ok: false, limit: true }) && !A.retryable({ ok: false, msg: '今天的次数用完了' }) && !A.retryable({ ok: true }), '3 只有网络类失败才重试，额度用完、功能关闭、有明确原因的不重试');
let q = A.qAdd([], '甲'); q = A.qAdd(q, '甲'); L.ok(q.length === 1, '4 同一句连点只入一次（防重）');
q = A.qAdd(q, '乙'); q = A.qAdd(q, '丙'); q = A.qAdd(q, '丁'); L.ok(q.length === 3, '5 最多排 3 条');
const id1 = q[0].id; const r = A.qTake(q, id1); L.ok(r.text === '甲' && r.rest.length === 2, '6 取回：文字回输入栏、从队列拿走');
const sd = A.qSending(q, id1); const r2 = A.qTake(sd, id1); L.ok(r2.text === '' && r2.rest.length === 3 && A.qHead(sd).text === '乙', '7 发送中的不能取回，队首跳过它');
L.ok(A.qDone(sd, id1).length === 2, '8 发完移出队列');
L.ok(A.imgChips(3).map(c => c.t).join() === '图 1,图 2,图 3' && A.imgChips(20).length === 9 && A.imgPrefix(A.imgChips(1)) === '' && A.imgPrefix(A.imgChips(2)) === '（图 1、图 2）', '9 图 N 芯片按序，最多 9 张');
L.ok(A.modeReq('fast', false) === 'fast' && A.modeReq('', true) === 'deep' && A.modeReq('', false) === '' && A.modeOf('x').k === 'auto', '10 档位请求：自动不带参数，深度开关等同多想');
const o1 = A.detailOpts('boss', 1), o2 = A.detailOpts('sales', 1), o3 = A.detailOpts('boss', 5);
L.ok(!o1[0].off && o1[1].off && o1[1].low && o2[1].off && !o2[1].low && !o3[1].off, '11 额度不足：正式、讲解置灰；只有两类领导与运维看到「额度不足」');
L.ok(A.detailPick('简洁', '讲解', 'boss', 1) === '简洁' && A.detailPick('简洁', '讲解', 'boss', 9) === '讲解', '12 置灰的选不上');
const f = A.foldSteps([{ tool: 'getStock', at: '09:01', ms: 1000, model: '程序' }, { tool: 'getStock', at: '09:02', ms: 3000, model: '程序' }, { tool: 'getPrices', at: '09:03', ms: 500, model: 'hunyuan' }]);
L.ok(f.length === 2 && f[0].n === 2 && f[0].ms === 4000 && f[0].items.length === 2 && A.procSum({ n: 3, ms: 4500, model: 'hunyuan' }).map(c => c.v).join() === '3,4.5', '13 过程：重复调用折叠，汇总数格（问444：不再出「模型」格）');
L.ok(A.voiceFill('你好', '库存').input === '你好库存' && A.voiceFill('你好', '库存').cursor === 4 && A.voiceFill('x', '').input === 'x', '14 语音：识别文字接在后面、光标在末尾，空识别不动');
L.ok(A.remindCells({ days: [1, 3], time: '08:30', what: '看库存' }).map(c => c.v).join() === '周一、周三,08:30,看库存' && A.remindCells({ days: [0, 1, 2, 3, 4, 5, 6] })[0].v === '每天', '15 提醒回显：周期／时间／事项');
L.ok(A.verLabel(0, 3) === '1/3' && A.verLabel(2, 3) === '3/3' && A.verLabel(0, 1) === '', '16 重答版本标签 1/3、3/3，只有一版不显示');
const who = (f2, role, tier) => A.can(f2, role, tier);
L.ok(who('proc', 'boss', 'top') && who('proc', 'admin', 'admin') && !who('proc', 'sales', 'sales') && !who('proc', 'keeper', 'keeper') && !who('proc', 'purchase', ''), '17 过程：只有公司领导与运维');
L.ok(who('deep', 'boss', 'top') && !who('deep', 'boss', 'boss') && !who('deep', 'sales', 'sales') && who('mode', 'boss', 'boss') && !who('mode', 'sales', 'sales'), '18 深度查证只给 top 档；档位只给领导');
L.ok(who('queue', 'sales', '') && who('queue', 'purchase', '') && !who('queue', 'keeper', '') && who('voice', 'keeper', '') && who('voice', 'sales', '') && !who('voice', 'guest', ''), '19 排队给业务经理、物采；语音给库管、业务经理；客户都没有');
L.ok(['remind', 'deep', 'queue', 'chips', 'full', 'mode', 'proc', 'voice', 'vers'].every(k => !A.can(k, 'wxtask_none', '')), '20 其他岗位一律没有新控件');
L.done(__filename, { gap: 1, max: 1, dup: 1, qmax: 1, sendtake: 1, lowshow: 1, procwho: 1, voicefill: 1 });
