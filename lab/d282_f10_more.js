// d282 · 2026-09-24 云会话代码：第 3-4 批 F10 补（d251 草稿没盖到的：演练断言 3.3～3.5）
// 休假代办：看得到在途、看不到历史、价格不下发、能报领导（经办记「代办人（代原人）」、归属不变）、不能开销售结算；到期 / 结束休假就没了
// 强制停用：临时接管后按单转派（撤 tempGrant、改 salesOpenid、记交接）；转派失败进队列 → 24 工作小时再提醒 → 运维重试补上
// 单个停用 retireUser：有在途拒（同 3.0 闸）、交接完放行；范围：分公司领导只对本单位、只能选本单位接手人；审计：设代办、强停、转派各一条
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, stub, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const Uo = id => S.users.find(u => u._id === 'u-' + id);
const P = id => S.plans.find(p => p._id === id);
const T0 = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), T9 = new Date(Date.now() + 8 * 3600000 + 6 * 86400000).toISOString().slice(0, 10);
const ROWS = [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 1, pieces: 1, quotePrice: 3500 }];
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bTop', 'boss', { orgUnit: '公司领导' }), U('bBr', 'boss', { orgUnit: '集采分公司' }), U('bYc', 'boss', { orgUnit: '贸易分公司' }),
    U('sA', 'sales', { orgUnit: '集采分公司', name: '王磊' }), U('sB', 'sales', { orgUnit: '集采分公司', name: '杨晓锋' }), U('sC', 'sales', { orgUnit: '贸易分公司' }),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  const PL = (id, st, x) => Object.assign({ _id: id, schemeCode: 'JH-' + id, _openid: 'o-g', companyKey: A, customerName: A, salesOpenid: 'o-sA', salesManager: '王磊', orgUnit: '集采分公司', stockOwner: '集采分公司',
    status: st, projectName: '项目', address: '山西省运城市闻喜县', planDate: T0, rows: ROWS, trucks: [], logs: [], rev: 1 }, x || {});
  S.plans = [PL('P1', 'customer_submitted'), PL('P2', 'pending', { price: 3500 }), PL('PH', 'rejected')];
  S.orders = [{ _id: 'O1', mode: 'out', code: 'SJTH-T-1', salesOpenid: 'o-sA', orgUnit: '集采分公司', stockOwner: '集采分公司', voided: false, saleSettleStatus: 'none', items: [{ spec: 'Φ16×9000', weight: 1, salePrice: 3500, saleAmount: 3500 }], logs: [] },
    { _id: 'IN0', code: 'RK-0', mode: 'in', stockOwner: '集采分公司', date: '2026-09-01', voided: false, verified: true, items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 500, pieces: 250 }], totalWeight: 500, logs: [] }];
  S.prices = [{ _id: 'PR', date: T0, spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.requests = []; S.customer_stock_jobs = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = []; S.pendingReassign = []; S.diff_cases = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: 'x', at: new Date() }] }];
  S.__missing = [];
}
const audits = k => (S.oplogs || []).filter(l => l.kind === k);

(async () => {
  console.log('\n【d282】F10 补');

  console.log('\n一 · 休假代办');
  seed();
  as('o-bBr'); let r = await api.main({ action: 'setAway', id: 'u-sA', from: T0, to: T9, cover: 'u-sB' });
  ok(!r.ok && !Uo('sA').away, '问1004-61：分公司领导不能设休假代办（只有运维）');
  as('o-a'); r = await api.main({ action: 'setAway', id: 'u-sA', from: T0, to: T9, cover: 'u-sB' });
  ok(r.ok && audits('away').length === 1, '设代办：记一条审计');
  as('o-sB'); r = await api.main({ action: 'qPlanDoc', id: 'P2' });
  ok(r.ok && !/3500|quotePrice|price/.test(JSON.stringify(r.data)) && /王磊/.test(r.data.plan.coverFor || ''), '代办看在途 P2：价格类服务端不下发，标明代谁（' + (r.data && r.data.plan && r.data.plan.coverFor) + '）');
  as('o-sB'); r = await api.main({ action: 'qPlanDoc', id: 'PH' });
  ok(!r.ok && r.msg === '无权限或不存在', '代办看历史单（已退回）：看不到');
  as('o-sB'); r = await api.main({ action: 'qPlanDoc', id: 'P1' });
  ok(r.ok && (r.data.plan.acts || []).join() === 'confirmPlan,rejectCustomerPlan', '代办看待确认的 P1：按钮只有报领导、退回客户');
  as('o-sB'); r = await api.main({ action: 'confirmPlan', planId: 'P1', projectName: '项目', address: '山西省运城市闻喜县', rows: ROWS });
  const lg = (P('P1').logs || []).slice(-1)[0] || {};
  ok(r.ok && P('P1').status === 'pending' && P('P1').salesOpenid === 'o-sA' && P('P1').salesManager === '王磊' && /杨晓锋（代王磊）/.test(lg.by || ''), '代办报领导：成功，归属仍是原人，经办记「杨晓锋（代王磊）」（' + (r.msg || lg.by) + '）');
  as('o-g'); r = await api.main({ action: 'qPlanDoc', id: 'P1' });
  ok(r.ok && !/杨晓锋|王磊/.test(JSON.stringify((r.data.plan || {}).stHist || [])), '客户看不到内部姓名');
  // 2026-09-24 返修 22 / 23（审核 5e-22、5e-23）
  seed(); Uo('sA').away = { from: T0, to: T9, cover: 'o-sB', coverName: '杨晓锋', byRole: 'admin' };
  Object.assign(P('P2'), { freight: 999, payMode: 'credit', reviewNote: '按 3480 批', logs: [{ t: new Date(), by: '王磊', act: '改价', note: '单价改成 3480' }], delivery: 'ship', region: '运城' });
  as('o-sB'); r = await api.main({ action: 'qPlanDoc', id: 'P2' });
  const cj = JSON.stringify(r.data || {});
  ok(r.ok && !/3480|999|credit|logs|reviewNote|freight|payMode/.test(cj) && r.data.plan.schemeCode === 'JH-P2', '22-1 代办看在途：白名单下发——操作记录、价格批注、运费、回款方式都不给（' + (cj.match(/3480|999|credit|logs|reviewNote|freight|payMode/) || ['无'])[0] + '）');
  as('o-sB'); r = await api.main({ action: 'confirmPlan', planId: 'P1', projectName: '项目', address: '山西省运城市闻喜县', channel: 'internal', payMode: 'credit', delivery: 'ship', freight: 999, region: '远方',
    rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 1, pieces: 1, quotePrice: 1 }] });
  ok(r.ok && P('P1').rows[0].quotePrice === 3500 && P('P1').payMode === 'prepay' && P('P1').freight === 0 && P('P1').delivery === 'self' && P('P1').salesOpenid === 'o-sA',
    '★ 23-1 代办报 1 元赊销、运费 999：价格、回款方式、送货、运费一律沿用原单（3500 / 预付 / 自提 / 0），归属仍是原人（' + (r.msg || P('P1').rows[0].quotePrice) + '）');
  // 2026-09-25 审核 5l 第 22 条：代办 confirmPlan 的业务经理沿用原单（事件里带的不认）
  seed(); Uo('sA').away = { from: T0, to: T9, cover: 'o-sB', coverName: '杨晓锋', byRole: 'admin' };
  const sm0 = P('P1').salesManager;
  as('o-sB'); r = await api.main({ action: 'confirmPlan', planId: 'P1', projectName: '项目', address: '山西省运城市闻喜县', salesManager: '李冒名', rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 1, pieces: 1 }] });
  ok(r.ok && P('P1').salesManager === sm0 && sm0, '22-5 代办报领导事件里带别的业务经理名：落库仍是原单的（' + (r.msg || P('P1').salesManager) + '）');
  // 2026-09-25 审核 5l 第 22 条：代办白名单补打码证件号、「报价齐不齐」；页面据此给「确认报领导」
  seed(); Uo('sA').away = { from: T0, to: T9, cover: 'o-sB', coverName: '杨晓锋', byRole: 'admin' };
  Object.assign(P('P1'), { driverIdNo: '140000199001011234' });
  as('o-sB'); r = await api.main({ action: 'qPlanDoc', id: 'P1' });
  const cp = (r.data && r.data.plan) || {};
  ok(r.ok && cp.quoteReady === true && cp.driverIdNo && cp.driverIdNo !== '140000199001011234' && !/199001011234/.test(JSON.stringify(r.data)), '22-6 代办看：带「报价齐」标记、证件号打码（' + cp.driverIdNo + '）');
  P('P1').rows = P('P1').rows.map(x => Object.assign({}, x, { quotePrice: 0 }));
  as('o-sB'); r = await api.main({ action: 'qPlanDoc', id: 'P1' });
  ok(r.ok && r.data.plan.quoteReady === false, '22-7 原单没报价：quoteReady false');
  const DJ = require('fs').readFileSync(require('path').join(__dirname, '../miniprogram/pages/detail/index.js'), 'utf8');
  ok(/if \(p\.coverFor\) pri = p\.quoteReady \? \{ key: 'confirm', label: '确认报领导' \} : null;/.test(DJ), '22-8 详情页：代办的单按「报价齐不齐」给「确认报领导」，不再把人送去提计划页');
  seed(); Uo('sA').away = { from: T0, to: T9, cover: 'o-sB', coverName: '杨晓锋', byRole: 'admin' };
  P('P1').rows = [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 1, pieces: 1 }];
  as('o-sB'); r = await api.main({ action: 'confirmPlan', planId: 'P1', projectName: '项目', address: '山西省运城市闻喜县', rows: [{ cat: '螺纹钢', spec: 'Φ16×9000', weight: 1, pieces: 1, quotePrice: 3600 }] });
  ok(!r.ok && r.msg === '这张单要本人或领导处理' && P('P1').status === 'customer_submitted', '23-2 原单没价：代办报不了（「这张单要本人或领导处理」），不能自己填价');
  as('o-sB'); r = await api.main({ action: 'issueSaleBill', id: 'O1', rows: [{ spec: 'Φ16×9000', weight: 1, price: 3500 }] });
  ok(!r.ok, '代办开销售结算单（要看价格）：拒（' + r.msg + '）');
  as('o-sC'); r = await api.main({ action: 'qPlanDoc', id: 'P2' });
  ok(!r.ok, '别的业务经理看不到');
  as('o-bBr'); r = await api.main({ action: 'endAway', id: 'u-sA' });
  as('o-sB'); const r2 = await api.main({ action: 'qPlanDoc', id: 'P2' });
  ok(r.ok && !r2.ok, '结束休假：代办立刻看不到');
  seed(); Uo('sA').away = { from: '2026-01-01', to: '2026-01-05', cover: 'o-sB', byRole: 'admin' };
  as('o-sB'); r = await api.main({ action: 'qPlanDoc', id: 'P2' });
  ok(!r.ok, '休假到期：自动失效（读时按日期判）');
  seed();
  as('o-bBr'); r = await api.main({ action: 'setAway', id: 'u-sA', from: T0, to: T9, cover: 'u-sC' });
  ok(!r.ok && !Uo('sA').away, '分公司领导选别单位的代办人：拒（' + r.msg + '）');
  as('o-bYc'); r = await api.main({ action: 'setAway', id: 'u-sA', from: T0, to: T9, cover: 'u-sB' });
  ok(!r.ok && r.msg === '无权限或不存在', '别单位的分公司领导给他设：「无权限或不存在」');

  console.log('\n二 · 交接范围');
  seed();
  as('o-bBr'); r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'role', to: 'u-sC', reason: '换岗' });
  ok(!r.ok && Uo('sA').status === 'active', '分公司领导交给别单位的人：拒（' + r.msg + '）');
  as('o-bTop'); r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'leave', to: 'u-sC', reason: '离职' });
  ok(!r.ok && r.msg === '接手人要选本单位的人' && Uo('sA').status === 'active' && P('P2').salesOpenid === 'o-sA' && P('P2').orgUnit === '集采分公司' && P('P2').companyKey === A, '公司领导也不跨单位交接（问1004-33）：拒，旧单 salesOpenid、orgUnit、companyKey 原样');
  seed();
  as('o-bTop'); r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'leave', to: 'u-sB', reason: '' });
  ok(!r.ok && Uo('sA').status === 'active', '不写原因：拒');
  as('o-sA'); r = await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'leave', to: 'u-sB', reason: '我要走' });
  ok(!r.ok && Uo('sA').status === 'active', '业务经理自己交接：拒');

  console.log('\n三 · 单个停用 retireUser');
  seed();
  // 2026-09-24 返修 20：分公司领导不能停用任何人（同 I8 返修 6）；公司领导照旧
  as('o-bBr'); r = await api.main({ action: 'retireUser', id: 'u-sA' });
  ok(!r.ok && r.msg === '无权限或不存在' && Uo('sA').status === 'active', '返修 20：分公司领导停用本单位的人：拒');
  as('o-bTop'); r = await api.main({ action: 'retireUser', id: 'u-sA' });
  ok(!r.ok && /先交接/.test(r.msg || '') && Uo('sA').status === 'active' && audits('inFlightDenied').length === 1, '名下有在途：拒「先交接」，记被拒审计');
  as('o-bBr'); await api.main({ action: 'handoverUser', id: 'u-sA', kind: 'role', to: 'u-sB', reason: '先交接' });
  as('o-bTop'); r = await api.main({ action: 'retireUser', id: 'u-sA' });
  ok(r.ok && Uo('sA').status === 'retired', '交接完：停用放行（' + (r.msg || 'ok') + '）');

  console.log('\n四 · 强制停用 → 临时接管 → 按单转派');
  seed();
  as('o-bTop'); r = await api.main({ action: 'forceRetire', id: 'u-sA', reason: '失联' });
  ok(r.ok && Uo('sA').status === 'retired' && P('P2').tempGrant && P('P2').tempGrant.to === 'o-bBr' && P('P2').salesOpenid === 'o-sA' && audits('forceRetire').length === 1, '强停：人停、在途给本单位领导临时接管、salesOpenid 不变、记审计');
  ok(!P('PH').tempGrant, '历史单不写临时接管');
  as('o-bYc'); r = await api.main({ action: 'reassignOne', kind: 'plan', id: 'P2', to: 'u-sC' });
  ok(!r.ok && r.msg === '无权限或不存在', '别单位的领导转派：「无权限或不存在」');
  as('o-bBr'); r = await api.main({ action: 'reassignOne', kind: 'plan', id: 'P2', to: 'u-sC' });
  ok(!r.ok && P('P2').salesOpenid === 'o-sA', '分公司领导转给别单位的人：拒');
  as('o-bBr'); r = await api.main({ action: 'reassignOne', kind: 'plan', id: 'P2', to: 'u-sB', reason: '王磊停用后转派' });
  ok(r.ok && P('P2').salesOpenid === 'o-sB' && !P('P2').tempGrant && (P('P2').handover || []).slice(-1)[0].kind === '转派', '接管的领导按单转派：改 salesOpenid、撤 tempGrant、记交接');
  as('o-sB'); r = await api.main({ action: 'qPlanDoc', id: 'P2' });
  ok(r.ok, '接手人看得到');
  as('o-bBr'); r = await api.main({ action: 'reassignOne', kind: 'plan', id: 'P2', to: 'u-sB' });
  ok(!r.ok, '已转派的再转：拒（没有临时接管了）');

  console.log('\n五 · 转派失败不沉没');
  seed();
  S.users = S.users.filter(u => u.role !== 'boss');   // 本单位、公司都没有在职领导：临时接管写不上
  stub.__clearSent();
  as('o-a'); r = await api.main({ action: 'forceRetire', id: 'u-sA', reason: '失联' });
  ok(r.ok && r.data.queued && Uo('sA').status === 'retired' && S.pendingReassign.length === 1 && S.pendingReassign[0].status === 'open', '写临时接管失败：人照样停用，进待转派队列');
  ok(stub.__sent().length > 0, '提醒运维 / 公司领导');
  const far = Date.now() + 5 * 86400000;
  S.pendingReassign[0].atMs = Date.now() - 3 * 86400000;
  stub.__clearSent();
  as(''); r = await api.main({ Type: 'Timer', now: far, nowMs: far });
  ok(r.ok && r.data.reassignTold >= 1 && stub.__sent().length > 0, '超 24 工作小时：再提醒一次（' + (r.data && r.data.reassignTold) + '）');
  S.users.push(U('bBr', 'boss', { orgUnit: '集采分公司' }));
  as('o-a'); r = await api.main({ action: 'retryReassign' });
  ok(r.ok && r.data.done === 1 && S.pendingReassign[0].status === 'done' && P('P2').tempGrant && P('P2').tempGrant.to === 'o-bBr', '有领导了运维重试：补上临时接管，队列清空');
  as('o-bBr'); r = await api.main({ action: 'retryReassign' });
  ok(!r.ok, '分公司领导不能重试');

  console.log(bad ? '\n❌ d282 有 ' + bad + ' 处不对' : '\n✅ d282 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
