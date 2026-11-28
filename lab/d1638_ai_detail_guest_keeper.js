// d1638 · E13c 条5（客户、库管详情）：客户 订单三行（订单状态／当前岗位／你的下一步）＋「进度」块（标题＋时间线）；库管块标题「要核实的」；物采／库管／客户按钮字面
const X = require('./e13c_h.js'); const { ok, detail, secs, done, plain } = X;
// 样本补全：给客户／库管／物采的案例挂原计划／原单（plans/orders 有记录、任务带 linkedBusinessRefs），才有进度时间线和带路由的按钮
X.setHook(S => {
  const k = Object.keys(S); const col = n => k.find(x => /cases$/.test(x) && x === n) || n;
  S.plans = [{ _id: 'MS-1', companyKey: 'co-g1', status: 'pending', date: '2026-10-05', neededBy: '2026-10-12', salesOpenid: 'oT-S1' }];
  S.orders = [{ _id: 'MS-1', no: 'XS-1001', warehouse: '一号库', orgUnit: '物资贸易总部' }];
  (S.ai_trade_cases || []).forEach(c => { if (c.type === 'CUSTOMER_PLAN_HELP' || c.type === 'STOCK_CHECK' || c.type === 'SLOW_STOCK') c.primaryBusinessRef = 'MS-1'; });
  (S.ai_trade_tasks || []).forEach(t => { if (['guest', 'keeper', 'purchase'].includes(t.role)) t.linkedBusinessRefs = [{ kind: 'order', id: 'MS-1', at: t.createdAt }]; });
});
(async () => {
  const g = await detail('guest'); const gs = secs(g.h);
  ok(gs.includes('订单') && gs.includes('进度') && gs.indexOf('订单') < gs.indexOf('进度'), '客户：块序 ' + gs.join('／'));
  const t = plain(g.h);
  ok(/\|订单状态\|[^|]*\|当前岗位\|[^|]*\|你的下一步\|/.test(t), '客户：订单是三行（标签—值），不是三格');
  ok(/\|已提交\|/.test(t), '客户：进度时间线「已提交」');
  ok(!/class="ng"/.test(g.h), '客户：没有三格容器');
  const b = (g.i.data.rb.btns || []).map(x => x.t);
  ok(b[0] === '查本公司允许订单' && b[1] === '追问状态', '客户按钮：' + b.join('／') + '（「不再需要」＝服务端结果表给了才出，P049，保留）');
  const k = await detail('keeper'); ok(secs(k.h).includes('要核实的') && !secs(k.h).includes('要核实'), '库管：块标题「要核实的」');
  const kb = k.i.data.rb.btns.map(x => x.t); ok(kb.includes('问AI') && kb[0] === '查看原单', '库管按钮：' + kb.join('／'));
  const p = await detail('purchase'); const pb = p.i.data.rb.btns.map(x => x.t);
  ok(pb[0] === '条件变化' && pb.includes('进入原采购或结算') && pb[pb.length - 1] === '问AI', '物采按钮：' + pb.join('／') + '（「需要说明」＝服务端结果表给了才出，P049，保留）');
  done('d1638');
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
