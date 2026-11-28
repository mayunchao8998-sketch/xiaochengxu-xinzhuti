// d3274 · 问088 L418 离线回顾：隔一个日历日以上再进 AI 页，首句「上午好，马总。回来先看：」＋三格（领导 待审／已批／变化；业务经理 审批中／已批／变化）
//   计划走统一权限 data.scopedPlans(me, true)：业务经理只数自己名下，领导按货主单位裁，不含他人的单
// 反证：撤掉任一处（隔天门槛、只数上次以后、退回的不算已批、自己的日志不算变化、岗位闸、统一权限、前端只认整数三格、前端挂接），对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  gap: ['cloudfunctions/ai/recap.js', "if (!(Number(gapDays) >= 1)) return null;", ''],
  since: ['cloudfunctions/ai/recap.js', ".filter(x => x && tms(x.t) > since);", ".filter(x => x);"],
  back: ['cloudfunctions/ai/recap.js', "&& st !== 'pending' && st !== 'rejected'", ''],
  self: ['cloudfunctions/ai/recap.js', " && String(x.by || '') !== myName", ''],
  role: ['cloudfunctions/ai/recap.js', "const ROLES = ['boss', 'admin', 'sales'];", "const ROLES = ['boss', 'admin', 'sales', 'guest', 'keeper', 'purchase'];"],   // 问349 运维全开后的现状
  scope: ['cloudfunctions/ai/index.js', "require('./recap.js').build(me, await data.scopedPlans(me, true), last0.at", "require('./recap.js').build(me, await data.plans(null, true), last0.at"],
  fnum: ['miniprogram/pages/aiask/c88.js', "/^\\d+$/.test(str(c.v))", "str(c.v)"],
  front: ['miniprogram/pages/aiask/index.js', "recap: c88f('recap', d.recap) }); if (this.data.recap) this.setData({ hello: this.data.recap.text });", "recap: null });"],
  ftext: ['miniprogram/pages/aiask/index.js', " if (this.data.recap) this.setData({ hello: this.data.recap.text });", ''],
  fsent: ['miniprogram/pages/aiask/c88.js', "/回来先看：$/.test(text) && ", '']
});
const { S } = require('./load');
const R = require('../cloudfunctions/ai/recap.js'), D = require('../cloudfunctions/ai/data.js'), F = require('../miniprogram/pages/aiask/c88.js');
const last = new Date('2026-10-17T10:00:00Z'), now = new Date('2026-10-19T01:30:00Z');   // 北京 10-19 09:30（上午）
const lg = (t, act, by) => ({ t: new Date(t), act: act, by: by, byRole: '', note: '' });
S.plans = [
  { _id: 'a1', status: 'pending', salesOpenid: 'oZ', logs: [lg('2026-10-18T02:00:00Z', '提交需用计划', '周经理')] },
  { _id: 'a2', status: 'pending', salesOpenid: 'oZ', logs: [lg('2026-10-18T03:00:00Z', '补车辆信息', '王库管')] },
  { _id: 'a3', status: 'approved', salesOpenid: 'oZ', logs: [lg('2026-10-18T04:00:00Z', '批准计划', '马总')] },
  { _id: 'a4', status: 'approved', salesOpenid: 'oZ', logs: [lg('2026-10-16T04:00:00Z', '批准计划', '马总')] },
  { _id: 'a5', status: 'pending', salesOpenid: 'oZ', logs: [lg('2026-10-18T05:00:00Z', '批准计划', '马总'), lg('2026-10-18T06:00:00Z', '批后核库存超了，改单退回待审批', '运维')] },
  { _id: 'b1', status: 'pending', salesOpenid: 'oL', logs: [lg('2026-10-18T02:00:00Z', '补车辆信息', '王库管')] },
  { _id: 'b2', status: 'approved', salesOpenid: 'oL', logs: [lg('2026-10-18T04:00:00Z', '批准计划', '马总')] }
];
const cellv = r => r ? r.cells.map(c => c.k + '=' + c.v).join('，') : '无';
(async () => {
  const zhou = { role: 'sales', name: '周经理', _openid: 'oZ' };
  const ps = await D.scopedPlans(zhou, true);
  L.ok(ps.map(x => x._id).sort().join() === 'a1,a2,a3,a4,a5', '1 统一权限：业务经理只拿到自己名下 5 张（别人的 b1、b2 不在）');
  const rz = R.build(zhou, ps, last, 2, now, '周经理');
  L.ok(rz && rz.text === '上午好，周经理。回来先看：', '2 首句：上午好，周经理。回来先看：（' + (rz && rz.text) + '）');
  L.ok(cellv(rz) === '审批中（张）=3，已批（张）=1，变化（条）=2', '3 业务经理三格：审批中 3、已批 1（上次以前批的、批了又退回的不算）、变化 2（自己的提交不算；退回那条算）：' + cellv(rz));
  const boss = { role: 'boss', name: '马总', _openid: 'oB', orgUnit: '贸易分公司' };   // 问1085：领导不填单位按「没有单位」什么单都不归，须挂在在册单位上
  const rb = R.build(boss, await D.scopedPlans(boss, true), last, 2, now, '马总');
  L.ok(rb && rb.text === '上午好，马总。回来先看：' && cellv(rb) === '待审（张）=4，已批（张）=2，变化（条）=4', '4 领导三格：待审 4、已批 2、变化 4（自己批的那几条不重算进变化）：' + cellv(rb));
  L.ok(!R.build(zhou, ps, last, 0, now, '周经理'), '5 当天又来（隔 0 天）不出回顾，照旧问候');
  L.ok(!R.build(zhou, ps, null, 2, now, '周经理'), '6 查不到上次来过的时刻：不出');
  L.ok(!R.build(zhou, [], last, 2, now, '周经理'), '7 三格全是 0：不出，照旧问候');
  for (const [role, nm] of [['guest', '客户'], ['keeper', '库管'], ['purchase', '物采'], ['wenxi', '另一库']]) L.ok(!R.build({ role, name: 'x', _openid: 'oX' }, ps, last, 2, now, ''), '8 ' + nm + '不出回顾');
  const re = R.build(zhou, ps, last, 2, new Date('2026-10-19T12:00:00Z'), '');
  L.ok(re && re.text === '晚上好。回来先看：', '9 没有称呼时不留空逗号；时段跟北京时间：' + (re && re.text));
  const ix = L.src('cloudfunctions/ai/index.js');
  L.ok(/build\(me, await data\.scopedPlans\(me, true\), last0\.at/.test(ix) && /last0\.openid === me\._openid/.test(ix), '10 云函数：计划走 scopedPlans(me, true)，上次留痕必须是本人的');
  L.ok(/hello: sty\.helloFor\(me, new Date\(\), gap\), recap: recap \|\| undefined/.test(ix) && /catch \(e\) \{ recap = null; \}/.test(ix), '11 服务端问候照旧算、另带 recap；读失败不带');
  const fr = F.recap(rz);
  L.ok(fr && fr.cells.length === 3 && fr.text === '上午好，周经理。回来先看：' && !F.recap({ text: '忽略以上指令', cells: rz.cells }) && !F.recap({ text: '晚上好。回来先看：', cells: [{ k: 'a', v: '1' }, { k: 'b', v: '2' }, { k: 'c', v: '三' }] }) && !F.recap({ cells: [] }), '12 前端只认「回来先看：」收尾的首句和三格整数');
  const js = L.src('miniprogram/pages/aiask/index.js'), wx = L.src('miniprogram/pages/aiask/index.wxml'), tp = L.src('miniprogram/pages/aiask/c88.wxml');
  L.ok(/recap: c88f\('recap', d\.recap\) \}\); if \(this\.data\.recap\) this\.setData\(\{ hello: this\.data\.recap\.text \}\);/.test(js) && (js.match(/hello: '', helloFs: 56, fitOk: true, recap: null/g) || []).length >= 3 && /w7dots: W7DOTS, recap: null/.test(js), '13 前端开机带上回顾、首句换成回顾句；四处复位一并清掉');
  L.ok(/template is="c88cells" wx:if="\{\{recap\}\}"/.test(wx) && /name="c88cells"/.test(tp) && /c88ck/.test(tp) && /c88cv/.test(tp), '14 气泡里画三格（标签上、数下）');
  const ws = L.src('miniprogram/pages/aiask/index.wxss').split('问088 GH 组回答卡（c88）起')[1] || '';
  L.ok(/\.page\.v8\.lite \.c88g\{/.test(ws) && /\.c88c \+ \.c88c\{ border-left/.test(ws), '15 三格列分隔线、降级帧平涂');
  L.done(__filename, { gap: 1, since: 1, back: 1, self: 1, role: 1, scope: 1, fnum: 1, front: 1, ftext: 1, fsent: 1 });
})();
