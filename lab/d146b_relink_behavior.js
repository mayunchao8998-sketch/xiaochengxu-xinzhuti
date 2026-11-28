// 演练一四六b · 2026-09-21 审核写：重挂计划链接的行为验证。
// d146 只用正则搜源码里有没有报错文案，一次没真调过函数——那种写法对着字段名全读错的版本也照样全绿。
// 这里造真实字段名的数据、真调 relinkPlan、看它放行谁拒谁，并断言重挂后 qPlans 真把那张卡滤掉。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

const PARTY = '山西立昂钢铁有限公司';
function seed(over) {
  over = over || {};
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'a', _openid: 'o-a', uid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true }
  ];
  S.orders = [Object.assign({
    _id: 'real007', code: 'SJTH-202609-003', ticketNo: 'SJTH-202609-007', mode: 'out', date: '2026-09-04',
    voided: false, party: PARTY, truck: '晋L65338', totalWeight: 37.439,
    wbConfirmed: true, wxStatus: 'done', saleSettleStatus: 'settled', todoSealed: true,
    items: [{ spec: 'Φ16×12000', weight: 24.65, pieces: 10 }, { spec: 'Φ28×9000', weight: 2.565, pieces: 1 },
            { spec: 'Φ20×9000', weight: 10.224, pieces: 4 }]
  }, over.order || {})];
  S.plans = [Object.assign({
    _id: 'pl003', schemeCode: 'JH-202609-003', status: 'approved', exported: true, exportBy: '系统批量闭环',
    customerName: PARTY, planDate: '2026-09-04', totalWeight: 37.439,
    orderId: 'ghost-gone', codes: ['SJTH-202609-003'],
    rows: [{ spec: 'Φ16×12000', weight: 24.65, pieces: 10 }, { spec: 'Φ28×9000', weight: 2.565, pieces: 1 },
           { spec: 'Φ20×9000', weight: 10.224, pieces: 4 }]
  }, over.plan || {})];
  (over.extraPlans || []).forEach(p => S.plans.push(p));
}
async function relink(who, extra) {
  as(who);
  return api.main(Object.assign({ action: 'relinkPlan', plan: 'JH-202609-003', target: 'real007' }, extra || {}));
}
async function cardVisible() {
  as('o-k');
  const r = await api.main({ action: 'qPlans', status: 'approved' });
  return (r.data || []).some(p => p.schemeCode === 'JH-202609-003');
}

(async () => {
  console.log('\n【d146b】重挂计划链接 · 真跑行为验证');

  console.log('\n① 正路：孤儿计划重挂到真实那笔');
  seed();
  ok(await cardVisible(), '重挂前：孤儿卡在提货页上（复现用户看到的现象）');
  let r = await relink('o-a');
  ok(r.ok, '试跑放行：' + (r.msg || (r.data && r.data.msg) || ''));
  ok(S.plans[0].orderId === 'ghost-gone', '试跑不写库：orderId 仍是原来那个');
  ok(await cardVisible(), '试跑后卡片仍在（没写就不该变）');
  r = await relink('o-a', { apply: 'RELINK-GO' });
  ok(r.ok, '带口令执行成功：' + (r.msg || ''));
  ok(S.plans[0].orderId === 'real007', '写入：plan.orderId → real007');
  ok((S.plans[0].codes || []).indexOf('SJTH-202609-007') >= 0, 'codes 改成目标单的 showCode（007，不是 code 字段里的 003）');
  ok(!(await cardVisible()), '★ 重挂后卡片从提货页消失（用户要的就是这个）');
  ok(JSON.stringify(S.plans[0].logs || []).indexOf('重挂') >= 0, '计划侧留痕');
  ok(JSON.stringify(S.orders[0].logs || []).indexOf('重挂') >= 0, '目标单侧留痕');

  console.log('\n② 权限');
  seed(); r = await relink('o-b', { apply: 'RELINK-GO' });
  ok(!r.ok && S.plans[0].orderId === 'ghost-gone', '领导调用被拒且没写：' + r.msg);
  seed(); r = await relink('o-k', { apply: 'RELINK-GO' });
  ok(!r.ok && S.plans[0].orderId === 'ghost-gone', '库管调用被拒且没写：' + r.msg);

  console.log('\n③ 不是孤儿不许动');
  seed({ plan: { orderId: 'real007' } });
  S.orders.push({ _id: 'other', code: 'X', mode: 'out', date: '2026-09-04', party: PARTY, totalWeight: 1, items: [] });
  S.plans[0].orderId = 'other';
  r = await relink('o-a', { apply: 'RELINK-GO' });
  ok(!r.ok && S.plans[0].orderId === 'other', '当前指向的单存在 → 拒：' + r.msg);

  console.log('\n④ 对暗号（每条都真造一个不一样的，必须拒、必须没写）');
  const mustReject = async (label, over) => {
    seed(over); const x = await relink('o-a', { apply: 'RELINK-GO' });
    ok(!x.ok && S.plans[0].orderId === 'ghost-gone', label + ' → 拒：' + x.msg);
  };
  await mustReject('客户不同', { order: { party: '山西超跃贸易有限公司' } });
  await mustReject('吨数不同', { order: { totalWeight: 38.681 } });
  await mustReject('规格不同', { order: { items: [{ spec: 'Φ12×12000', weight: 37.439, pieces: 16 }] } });
  await mustReject('发货早于下计划', { order: { date: '2026-09-02' } });
  await mustReject('发货晚于下计划 8 天', { order: { date: '2026-09-12' } });
  await mustReject('计划客户为空', { plan: { customerName: '' } });
  await mustReject('目标单客户为空', { order: { party: '' } });
  await mustReject('计划日期为空', { plan: { planDate: '' } });

  console.log('\n⑤ 窗口内的合法偏差要放行（别把正路也拒了）');
  seed({ order: { date: '2026-09-05' } });
  r = await relink('o-a');
  ok(r.ok, '下计划 09-04、次日 09-05 发货 → 放行：' + (r.msg || ''));

  console.log('\n⑥ 一单不许挂两计划');
  seed({ extraPlans: [{ _id: 'plX', schemeCode: 'JH-202609-099', status: 'approved', orderId: 'real007', customerName: PARTY }] });
  r = await relink('o-a', { apply: 'RELINK-GO' });
  ok(!r.ok && S.plans[0].orderId === 'ghost-gone', '目标单已被别的计划挂着 → 拒：' + r.msg);

  console.log('\n⑦ 自检第 8 组的自动配对与重挂是同一套判据（真调 auditDupCode，经过它自己的 .field() 投影）');
  // 2026-09-21 线上实况：自检取计划时 .field() 漏了 customerName/planDate/totalWeight/rows，
  // matchPlanOrder 拿到空客户名，于是自检里永远「未找到匹配的目标单」，而单独调 relinkPlan 能过。
  // 只单测 matchPlanOrder 会绕过这层投影，所以这里必须经 action 真跑。
  seed();
  as('o-a');
  const au = await api.main({ action: 'auditDupCode' });
  const g8 = ((au.data || {}).group8_closeAllLeak || []).filter(x => x.planCode === 'JH-202609-003');
  ok(au.ok && g8.length === 1, '第 8 组列出了 JH-202609-003（孤儿）');
  const tgt = g8[0] && g8[0].relink && g8[0].relink.targetId;
  ok(tgt === 'real007', '★ 自检给出的候选就是 007 那笔（实得 ' + tgt + '）');
  if (tgt) {
    const rr = await relink('o-a', { target: tgt });
    ok(rr.ok, '拿自检给出的候选去重挂，试跑放行——两边判据一致');
  }

  console.log('\n⑧ 老计划字段值与出库单写法不同，比之前先归一（2026-09-21 JH-202609-003 上线后仍配不上）');
  // 每条都走两条路真跑：自检第 8 组给出的候选 + relinkPlan 试跑，两边必须都认
  const bothWays = async (label, over) => {
    seed(over);
    as('o-a');
    const a = await api.main({ action: 'auditDupCode' });
    const row = ((a.data || {}).group8_closeAllLeak || []).filter(x => x.planCode === 'JH-202609-003')[0];
    const t = row && row.relink && row.relink.targetId;
    ok(t === 'real007', label + ' → 自检配上 007（实得 ' + (t || (row && row.relink && row.relink.reason)) + '）');
    const x = await relink('o-a');
    ok(x.ok, label + ' → relinkPlan 试跑放行' + (x.ok ? '' : '：' + x.msg));
  };
  const cyr = s => s.replace('Φ', 'Ф');
  await bothWays('计划规格用俄文 Ф、单用希腊 Φ', { plan: { rows: [
    { spec: cyr('Φ16×12000'), weight: 24.65, pieces: 10 }, { spec: cyr('Φ28×9000'), weight: 2.565, pieces: 1 },
    { spec: cyr('Φ20×9000'), weight: 10.224, pieces: 4 }] } });
  await bothWays('计划规格写「Φ16×12米」', { plan: { rows: [
    { spec: 'Φ16×12米', weight: 24.65, pieces: 10 }, { spec: 'Φ28×9米', weight: 2.565, pieces: 1 },
    { spec: 'Φ20 × 9米', weight: 10.224, pieces: 4 }] } });
  await bothWays('计划没有 totalWeight、rows 求和对得上', { plan: { totalWeight: undefined } });
  await bothWays('客户名两头带空格', { plan: { customerName: '  ' + PARTY + ' ' } });

  seed({ order: { party: '山西超跃贸易有限公司' } });
  as('o-a');
  const au8 = await api.main({ action: 'auditDupCode' });
  const row8 = ((au8.data || {}).group8_closeAllLeak || []).filter(x => x.planCode === 'JH-202609-003')[0] || {};
  const rl = row8.relink || {};
  ok(rl.status === 'manual' && !rl.targetId, '客户名不同 → 配不上（实得 ' + rl.status + '）');
  ok(/客户不一致/.test(rl.reason || ''), '★ 弹窗原因里出现「客户不一致」：' + rl.reason);
  ok(/^未找到 · 最接近 SJTH-202609-007：/.test(rl.reason || ''), '原因点名最接近的是 007（按吨数相同找出来的）');
  // 弹窗那行就是 mine 页把 reason 原样拼在 ⊘ 后面（pages/mine/index.js:198），前端不用改
  const line = ' ⊘' + rl.reason;
  ok(line.indexOf('⊘未找到 · 最接近 SJTH-202609-007：客户不一致') >= 0, '弹窗文字：' + line.trim());

  console.log('\n⑨ JH-202609-003 确定性修复（fixJH003）：不比规格/吨数/日期，身份靠 ticketNo 唯一 + 三方确认');
  // 线上真因（2026-09-21 自检报出）：这张 09-04 老计划没存 planDate。其余写法差异也一起造上，断言照样修得成。
  const OLD003 = { plan: { customerName: '  ' + PARTY + ' ', totalWeight: undefined, planDate: '',
    rows: [{ spec: cyr('Φ16×12000'), weight: 24.65 }, { spec: cyr('Φ28×9000'), weight: 2.565 }, { spec: cyr('Φ20×9000'), weight: 10.224 }] } };
  const fix = async who => { as(who); return api.main({ action: 'fixJH003' }); };

  seed(OLD003);
  const pre = await relink('o-a');
  ok(!pre.ok && S.plans[0].orderId === 'ghost-gone', '前提：这份老数据走模糊配对（relinkPlan 试跑）确实配不上：' + pre.msg);
  ok(await cardVisible(), '修复前：孤儿卡在提货页上');
  r = await fix('o-a');
  ok(r.ok, '★ 俄文 Ф + 无 totalWeight + 客户名带空格 + planDate 为空 → 照样修成：' + (r.msg || (r.data && r.data.msg)));
  ok(S.plans[0].orderId === 'real007', '写入：plan.orderId → real007（按 ticketNo 找到的那条的 _id）');
  ok(JSON.stringify(S.plans[0].codes) === '["SJTH-202609-007"]', 'codes → ["SJTH-202609-007"]（实得 ' + JSON.stringify(S.plans[0].codes) + '）');
  ok(/三方确认/.test(JSON.stringify(S.plans[0].logs || [])) && /三方确认/.test(JSON.stringify(S.orders[0].logs || [])), '两边 logs 留痕，写明三方确认');
  ok(!(await cardVisible()), '★ 修复后卡片从提货页消失');
  as('o-a');
  let au9 = await api.main({ action: 'auditDupCode' });
  ok(!((au9.data || {}).group8_closeAllLeak || []).some(x => x.planCode === 'JH-202609-003'), '★ 修复后重跑自检，第 8 组没有 JH-202609-003 了');
  r = await fix('o-a');
  ok(!r.ok && S.plans[0].orderId === 'real007', '再点一次 → 拒（已不是孤儿），没写：' + r.msg);

  seed(OLD003); S.plans[0].orderIds = ['ghost-gone'];
  r = await fix('o-a');
  ok(r.ok && JSON.stringify(S.plans[0].orderIds) === '["real007"]', '老计划带着指向孤儿的 orderIds → 一起换成 real007（否则自检第 8 组还会列它）');

  seed(OLD003); S.orders.push({ _id: 'alive', code: 'X', mode: 'out', date: '2026-09-04', party: PARTY, totalWeight: 1, items: [] });
  S.plans[0].orderId = 'alive';
  r = await fix('o-a');
  ok(!r.ok && S.plans[0].orderId === 'alive', '计划当前 orderId 存在 → 拒，没写：' + r.msg);

  seed(OLD003); S.orders.push(Object.assign({}, S.orders[0], { _id: 'dup007' }));
  r = await fix('o-a');
  ok(!r.ok && S.plans[0].orderId === 'ghost-gone', '两条 ticketNo=SJTH-202609-007 → 拒，没写：' + r.msg);

  seed(OLD003); S.orders[0].ticketNo = 'SJTH-202609-008';
  r = await fix('o-a');
  ok(!r.ok && S.plans[0].orderId === 'ghost-gone', '找不到 SJTH-202609-007 → 拒，没写：' + r.msg);

  seed(Object.assign({}, OLD003, { extraPlans: [{ _id: 'plX', schemeCode: 'JH-202609-099', status: 'approved', orderId: 'real007', customerName: PARTY }] }));
  r = await fix('o-a');
  ok(!r.ok && S.plans[0].orderId === 'ghost-gone', '007 已被别的计划挂着 → 拒，没写：' + r.msg);

  for (const [who, name] of [['o-b', '领导'], ['o-k', '库管']]) {
    seed(OLD003); r = await fix(who);
    ok(!r.ok && S.plans[0].orderId === 'ghost-gone', name + '调用 → 拒，没写：' + r.msg);
  }

  console.log('\n⑩ 自检弹窗里那颗「修复」按钮：加载「我的」页真本，点自检 → 点修复 → 自动重跑自检');
  // 页面走 mpload 真加载；它的 call 桩直接转给上面这份真 api（运维身份），不是喂假数据
  const { mkPage } = require('./mpload');
  const modals = [], alerts = [];
  const callReal = async (action, data) => {
    as('o-a');
    const x = await api.main(Object.assign({ action }, data || {}));
    if (!x.ok) throw new Error(x.msg || '操作失败');
    return x.data;
  };
  const openPage = role => {
    wx.setStorageSync('user_role', role);
    return mkPage('pages/mine/index.js', { call: callReal, alert: (t, e) => alerts.push(String(t) + ' ' + String((e && e.message) || e || '')),  // 10-10 随 S 路 d1350：mine 改按真 api.alert(标题, 正文) 调用，桩跟着取标题+正文
      modal: o => { modals.push(o); } });
  };
  const flush = () => new Promise(res => setTimeout(res, 30));

  seed(OLD003);
  let pg = openPage('admin');
  pg.auditDupCode(); await flush();
  let m1 = modals[modals.length - 1] || {};
  ok(m1.confirmText === '修复', '运维看到的自检弹窗，确认键是「修复」（实得 ' + m1.confirmText + '）');
  ok(/点「修复」＝把 JH-202609-003 挂到 SJTH-202609-007/.test(m1.content || ''), '弹窗正文点明这颗修的是哪一张');
  const before = modals.length;
  m1.success && m1.success({ confirm: true }); await flush(); await flush();
  ok(S.plans[0].orderId === 'real007', '★ 点一下「修复」直接写进去（没有再弹试跑）');
  ok(alerts.some(a => /已挂到 SJTH-202609-007/.test(a)), '提示修好了：' + alerts[alerts.length - 1]);
  const m2 = modals[modals.length - 1] || {};
  ok(modals.length > before && !/JH-202609-003/.test(m2.content || ''), '★ 自动重跑了自检，第 8 组不再有 JH-202609-003');
  ok(m2.confirmText !== '修复', '重跑后不再给「修复」键（实得 ' + m2.confirmText + '）');

  seed(OLD003); modals.length = 0;
  pg = openPage('boss');
  pg.auditDupCode(); await flush();
  ok(modals.length && modals[0].confirmText !== '修复' && !/点「修复」/.test(modals[0].content || ''), '领导视角看不到「修复」键');

  console.log('\n——— d146b 结果：' + (bad ? bad + ' 处不通过' : '全通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('演练崩溃', e); process.exit(1); });
