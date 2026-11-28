// 我的待办：一笔业务没走完就一直挂着，不能挂起不管（2026-08-31 用户定）。
// 验四件：① 每个角色只看见卡在自己这儿的 ② 领导多一档「等我批」且能看全链
// ③ 压的天数按单据日期算 ④ 全走完时是空态不是空白
// 2026-09-28 V4 0929 发布前（第十二轮；Codex）：时钟拨死在北京 2026-09-15 中午，不跟真实日期走——原来赶上月末最后 3 天，库管多一条装订提醒，① 就红
const { setClock } = require('./fixclock');
setClock('2026-09-15T04:00:00Z');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

S.users = [
  { _id: 'u1', _openid: 'o-k', name: '张库管', role: 'keeper',   status: 'active', orgUnit: '贸易分公司' },
  { _id: 'u2', _openid: 'o-s', name: '王业务', role: 'sales',    status: 'active', orgUnit: '贸易分公司' },
  { _id: 'u3', _openid: 'o-p', name: '李物采', role: 'purchase', status: 'active', orgUnit: '贸易分公司' },
  { _id: 'u4', _openid: 'o-b', name: '马超',   role: 'boss',     status: 'active' },
  { _id: 'u5', _openid: 'o-g', name: '客户甲', role: 'guest',    status: 'active' },
  { _id: 'u6', _openid: 'o-w', name: '闻喜库', role: 'wenxi',    status: 'active' },
  { _id: 'u7', _openid: 'o-a', name: '运维',   role: 'admin',    status: 'active' }
];
// n 天前的日期。**必须按北京时间生成**：daysSince 是按 +08:00 解析的，
// 这里若用 toISOString()（UTC）造日期，北京时间过了零点之后每条都差一天，
// 断言全红，看着像算法错，其实是测试自己的时区错。
const D = (n) => new Date(Date.now() - n * 86400000 + 8 * 3600000).toISOString().slice(0, 10);
const wb = { at: new Date(), rows: [{ spec: 'Φ28×12000', weight: 19.472 }] };

S.orders = [
  // 库管：提货单导出了、盖章单没传（压 3 天）
  { _id: 'A', mode: 'out', voided: false, date: D(3), code: 'SJTH-202608-001', party: '西安五创',
    totalWeight: 36.965, saleSettleStatus: 'none' },
  // 库管：入库单没核实（压 6 天）
  { _id: 'B', mode: 'in', voided: false, date: D(6), code: 'RK-001', party: '山西建龙',
    totalWeight: 36.442, verified: false, settleStatus: 'settled', invoiceStatus: 'invoiced' },
  // 业务经理：盖章单传了、结算单没开（压 5 天）
  { _id: 'C', mode: 'out', voided: false, date: D(5), code: 'SJTH-202608-002', party: '超跃', salesOpenid: 'o-s',  // 2026-09-23 待办 0.3：只按账号认单（0.9）
    totalWeight: 33, warehouseBill: wb, exported: true, wbConfirmed: true, saleSettleStatus: 'none' },
  // 业务经理：结算了、销项票没开
  { _id: 'E', mode: 'out', voided: false, date: D(1), code: 'SJTH-202608-003', party: '超跃', salesOpenid: 'o-s',
    totalWeight: 20, warehouseBill: wb, saleSettleStatus: 'settled', saleInvoiceStatus: 'none' },
  // 物采：没对结算（压 9 天）
  { _id: 'F', mode: 'in', voided: false, date: D(9), code: 'RK-002', party: '山西建龙',
    totalWeight: 36.442, verified: true, settleStatus: 'none' },
  // 物采：结算了、进项票没核销
  { _id: 'G', mode: 'in', voided: false, date: D(2), code: 'RK-003', party: '山西建龙',
    totalWeight: 36.442, verified: true, settleStatus: 'settled', invoiceStatus: 'none' },
  // 作废单不许出现在任何人的待办里
  { _id: 'Z', mode: 'out', voided: true, date: D(30), code: 'SJTH-202608-099', party: '作废',
    totalWeight: 99, saleSettleStatus: 'none' }
];
S.plans = [
  { _id: 'p1', orderId: 'A', status: 'approved', exported: true, code: 'TZ-001', totalWeight: 36.965 },
  { _id: 'p2', status: 'approved', exported: false, code: 'TZ-002', customerName: '西安五创',
    totalWeight: 73.269, date: D(4) },                        // 库管：批了没导出，压 4 天
  { _id: 'p3', status: 'pending', code: 'TZ-003', customerName: '超跃', totalWeight: 20, date: D(2) }
];
S.requests = [{ _id: 'r1', status: 'pending' }];

const labels = x => x.mine.map(y => y.label);

(async () => {
  console.log('\n【d27】我的待办');

  console.log('\n══ ① 各人只看自己那一段 ══');
  const k = (await call('o-k', { action: 'qTodo' })).data;
  // 2026-09-11 C-34 起库管多一类「入库单到了，到货通知单还没导出」；
  // 2026-09-13 马超归位：盖章单那条归闻喜库、库管这里两条；09-17 核实到货改归库管，变三条
  // 2026-09-29 审核（用户：「库管不需要再拍照核实到货」）：核实到货那条撤了，回到两条；上面那张没核实的入库单也不再冒出来
  ok(k.mine.length === 2 && !labels(k).some(x => /核实/.test(x)), '库管 2 条、★ 没有核实到货：' + labels(k).join(' / '));
  ok(!k.mine.some(x => x.go === 'binder'), '非月末（北京 09-15）：库管没有装订提醒');
  ok(k.mine.every(x => x.who === 'keeper'), '库管看到的全是 keeper 的');
  ok(k.others.length > 0 && k.others.every(x => x.who !== 'keeper' && x.whoName),
     '库管也看得到别人卡着的，且都标着是谁的（马超 09-13）');

  const sa = (await call('o-s', { action: 'qTodo' })).data;
  ok(sa.mine.length === 2, '业务经理 2 条：' + labels(sa).join(' / '));
  ok(sa.mine.every(x => x.who === 'sales'), '全是 sales 的');

  const pu = (await call('o-p', { action: 'qTodo' })).data;
  ok(pu.mine.length === 2, '物采 2 条：' + labels(pu).join(' / '));
  ok(pu.mine.some(x => /进项发票/.test(x.label)), '带上了进项票没核销这条');

  console.log('\n══ ② 领导：先是等我批的，再是全链 ══');
  const b = (await call('o-b', { action: 'qTodo' })).data;
  ok(b.mine.some(x => /计划等我审批/.test(x.label)), '有待批的计划');
  ok(b.mine.some(x => /改单申请等我审批/.test(x.label)), '有待批的改单');
  ok(b.others.length >= 6, '全链看得到别人卡的 ' + b.others.length + ' 处');
  ok(b.others.every(x => x.whoName), '每条都标着卡在谁那儿');

  console.log('\n══ ③ 压了多久 ══');
  // 闻喜库账号服务端只放行三个动作（WENXI_ALLOW），qTodo 调不到——他看的是「提货任务」页的待上传。
  // 这里用运维切成闻喜库视角核这一类归位。
  const wxBlocked = await call('o-w', { action: 'qTodo' });
  ok(!wxBlocked.ok, '闻喜库账号本身调不到 qTodo（fail-closed 没被放宽）');
  const wx0 = (await call('o-a', { action: 'qTodo', as: 'wenxi' })).data;
  ok(wx0.mine.length === 1 && wx0.mine[0].who === 'wenxi',
     '闻喜库视角 1 条：' + labels(wx0).join(' / '));
  const wbItem = wx0.mine.find(x => /盖章出库单还没传/.test(x.label));
  ok(wbItem && wbItem.maxDays === 3, '盖章单那条压了 3 天　得 ' + (wbItem && wbItem.maxDays));
  const setItem = pu.mine.find(x => /对结算/.test(x.label));
  ok(setItem && setItem.maxDays === 9, '对结算那条压了 9 天　得 ' + (setItem && setItem.maxDays));

  console.log('\n══ ④ 作废单与空态 ══');
  ok(!JSON.stringify(k).includes('SJTH-202608-099'), '作废单不进任何人的待办');
  S.orders = []; S.plans = []; S.requests = [];
  const empty = (await call('o-s', { action: 'qTodo' })).data;
  ok(empty.mine.length === 0 && empty.total === 0, '全走完时 total=0，前端出空态文案');

  console.log('\n══ ⑤ 客户不许看 ══');
  const g = await call('o-g', { action: 'qTodo' });
  ok(g.ok === false, '客户被拒：' + g.msg);

  console.log('\n══ ⑥ 真实形状的计划：压单天数不能恒为 0 ══');
  // 上面 ①~④ 的样单给 plans 造了 date 字段，可**线上的 plans 根本没有这个字段**——
  // submitPlan 只写 createTime，reviewPlan 只写 reviewTime。于是「压了 N 天」永远是 0，
  // 红标签永远不出，最该显眼的那几档反而看不见（2026-09-03 补跑客户与账号页那片抓到）。
  // 造样单一定要造一份「老形态」的，别只造新逻辑写出来的那种漂亮数据（自检表 3.7）。
  const dayMs = 86400000;
  S.orders = [];
  S.requests = [];
  S.plans = [
    // 批了没导出：只有 createTime + reviewTime，没有 date / approvedDate（老单就长这样）
    { _id: 'q1', status: 'approved', exported: false, code: 'TZ-101', customerName: '西安五创',
      totalWeight: 30, createTime: new Date(Date.now() - 9 * dayMs),
      reviewTime: new Date(Date.now() - 6 * dayMs) },
    // 等审批：只有 createTime
    { _id: 'q2', status: 'pending', code: 'TZ-102', customerName: '超跃',
      totalWeight: 20, createTime: new Date(Date.now() - 5 * dayMs) }
  ];
  const kk = (await call('o-k', { action: 'qTodo' })).data;
  const expItem = kk.mine.find(x => /提货申请单还没导出/.test(x.label));
  ok(expItem && expItem.maxDays >= 6,
     '批了没导出：退到 reviewTime 算 6 天，不是 0　得 ' + (expItem && expItem.maxDays));
  const bb = (await call('o-b', { action: 'qTodo' })).data;
  const waitItem = bb.mine.find(x => /等我审批/.test(x.label));
  ok(waitItem && waitItem.maxDays >= 5,
     '等我审批：退到 createTime 算 5 天，不是 0　得 ' + (waitItem && waitItem.maxDays));
  // 新单会写 approvedDate，优先级最高
  S.plans = [{ _id: 'q3', status: 'approved', exported: false, code: 'TZ-103', customerName: '立昂',
    totalWeight: 10, approvedDate: D(3), createTime: new Date(Date.now() - 30 * dayMs) }];
  const kk2 = (await call('o-k', { action: 'qTodo' })).data;
  const e3 = kk2.mine.find(x => /提货申请单还没导出/.test(x.label));
  ok(e3 && e3.maxDays === 3, 'approvedDate 优先于 createTime　得 ' + (e3 && e3.maxDays));
  // 服务端确实在批准时写这个字段，别只在读的那头兜底
  const apiSrc = require('fs').readFileSync(require('path').resolve(__dirname, '../cloudfunctions/api/index.js'), 'utf8');   // 2026-09-28 0929 定版候选 2：不依赖仓库文件夹名
  ok(/approvedDate: date/.test(apiSrc), 'reviewPlan 批准时真的写了 approvedDate');

  console.log('\n══ ⑦ 月末装订提醒（固定时钟，北京时间每月最后 3 天）══');
  const binderOf = x => (x && x.mine || []).filter(y => y.go === 'binder');
  const CLK = [
    ['2026-09-15T04:00:00Z', '北京 09-15（非月末）', false],
    ['2026-09-27T04:00:00Z', '北京 09-27（倒数第 4 天）', false],
    ['2026-09-28T04:00:00Z', '北京 09-28（倒数第 3 天）', true],
    ['2026-09-30T04:00:00Z', '北京 09-30（最后一天）', true],
    ['2026-02-27T04:00:00Z', '北京 2026-02-27（2 月只有 28 天）', true],
    ['2026-09-30T16:30:00Z', '北京 10-01 00:30（UTC 还是 09-30）', false]];
  for (const [iso, name, want] of CLK) {
    setClock(iso);
    S.plans = []; S.requests = [];
    S.orders = [
      { _id: 'M1', mode: 'out', voided: false, date: D(0), code: 'SJTH-M-1', party: '甲', totalWeight: 10, saleSettleStatus: 'none' },
      { _id: 'M2', mode: 'out', voided: false, date: D(0), code: 'SJTH-M-2', party: '甲', totalWeight: 10, warehouseBill: wb, saleSettleStatus: 'none' },
      { _id: 'M8', mode: 'in', voided: false, date: D(0), code: 'RK-M-8', party: '乙', totalWeight: 10, verified: true, settleStatus: 'settled', invoiceStatus: 'invoiced' },
      { _id: 'M9', mode: 'out', voided: true, date: D(0), code: 'SJTH-M-9', party: '甲', totalWeight: 10 }];
    const kb = binderOf((await call('o-k', { action: 'qTodo' })).data);
    const bb2 = binderOf((await call('o-b', { action: 'qTodo' })).data);
    const sb = binderOf((await call('o-s', { action: 'qTodo' })).data);
    if (want) ok(kb.length === 1 && kb[0].n === 2 && kb[0].count === 1 && /其中 1 张缺盖章件/.test(kb[0].hint) && bb2.length === 1 && sb.length === 0,
      name + '：库管、领导各一条装订提醒，本月出库 2 张（作废、入库不算）、1 张缺盖章，红点算 1；业务经理没有');
    else ok(kb.length === 0 && bb2.length === 0, name + '：没有装订提醒');
  }
  setClock('2026-09-30T04:00:00Z'); S.orders = [];
  ok(binderOf((await call('o-k', { action: 'qTodo' })).data).length === 0, '月末但本月一张出库单都没有：不提');

  console.log(bad ? '\nd27 不通过：' + bad + ' 项' : '\n✅ d27 全过');
  process.exit(bad ? 1 : 0);
})();
