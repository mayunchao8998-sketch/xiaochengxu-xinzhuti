// d288 · 2026-09-24 云会话代码：第 5 批 F5 / F6 补齐（演练断言-第5-8批「第 5 批」两张表里 d253 草稿没覆盖的行）
// 时点项四段、改单 diff 与标记、库管同意重新占用 / 可用不足、入库改规格要领导、退回、过期「第 N 版」、同一 reqId 不多一版、
// 撤单在前导出回「客户已撤单」；F6 没停用不能导第 2 版、生成新版 → 导出新版、闻喜库锁定行、旧版提交照实留存开差异、无权的不留存、申请取消走完释放占用
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
const ST12 = require('../miniprogram/utils/state12.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司', SP = 'Φ20×12', SQ = 'Φ16×12';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const job = (id, status, x) => Object.assign({ _id: id, code: 'KH-' + id, customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: status,
  truck: '晋测·A0001', rows: [{ spec: SP, pieces: 30, weight: 12 }], wenxiBills: [], logs: [], rev: 1 }, x || {});
function seed(jobs, ledgerW) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: '电商分公司' }), U('k', 'keeper'), U('k2', 'keeper'), U('w', 'wenxi'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('h', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_jobs = jobs;
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 200, weight: ledgerW === undefined ? 80 : ledgerW }];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
}
const J = id => S.customer_stock_jobs.find(j => j._id === id);
const call = async (who, ev) => { as(who); return api.main(ev); };
const acts = async (who, id) => { const r = await call(who, { action: 'qCustStockDoc', id: id }); return (r.ok && r.data.job.acts) || []; };
const fl = id => ST12.flags('custstock', J(id)).map(x => x.label).join('、');
const W1 = { spec: SP, pieces: 25, weight: 10 };
const UP = x => Object.assign({ action: 'uploadWenxiBill', id: 'cs_ex', pieces: [{ spec: SP, pieces: 30 }], bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] }, x || {});

(async () => {
  console.log('\n【d288】F5 / F6 补齐');

  console.log('\n一 · 时点项（「更多」只出当时能做的）');
  seed([job('ne', 'keeper_export'), job('ex', 'wenxi_pending', { exported: true }), job('wk', 'wenxi_pending', { exported: true, wenxiBills: [{ ver: 1, current: true, head: ['h'] }] }),
    job('kc', 'keeper_confirm', { exported: true, wenxiBills: [{ ver: 1, current: true }] }), job('dn', 'completed', { ledgered: true })]);
  ok((await acts('o-g', 'ne')).sort().join() === 'applyCustChange,cancelCustStock', '未导出：撤单、改单');
  ok((await acts('o-g', 'ex')).sort().join() === 'requestCustCancel,requestCustChange', '已导出现场没动：申请变更、申请取消，没有撤单');
  ok((await acts('o-g', 'wk')).join() === 'requestCustPause' && (await acts('o-g', 'kc')).join() === 'requestCustPause', '现场已开始 / 待库管确认：只有申请暂停');
  ok((await acts('o-g', 'dn')).join() === 'reportDiff', '已完成：只有报差异');
  let r = await call('o-g', { action: 'requestCustCancel', id: 'wk', reason: '不要了' });
  ok(!r.ok && /当前状态不能申请取消/.test(r.msg), '现场已开始：服务端也不收申请取消（' + r.msg + '）');

  console.log('\n二 · 改单：追加版本、标记、库管同意');
  seed([job('ne', 'keeper_export', { noticeGenerated: true, noticeFileID: 'cloud://n1' })]);
  r = await call('o-g', { action: 'applyCustChange', id: 'ne', rows: [W1], reason: '少要点', reqId: 'rq-d288-0000000001' });
  const v = J('ne').versions || [];
  ok(r.ok && v.length === 2 && v[0].status === 'base' && v[0].rows[0].weight === 12 && JSON.stringify(v[1].diff.filter(d => d.field === 'rows.0.weight')) === '[{"field":"rows.0.weight","from":12,"to":10}]', '第 2 版 diff rows.0.weight 12 → 10，原版留着');
  ok(J('ne').status === 'keeper_export' && J('ne').rows[0].weight === 12 && /改单待确认/.test(fl('ne')), '主状态不动、原内容不动，标「改单待核对」（' + fl('ne') + '）');
  r = await call('o-g', { action: 'applyCustChange', id: 'ne', rows: [W1], reason: '少要点', reqId: 'rq-d288-0000000001' });
  ok((J('ne').versions || []).length === 2, '同一 reqId 断网重交：不多一版');
  r = await call('o-k', { action: 'exportCustStock', id: 'ne' });
  ok(!r.ok && r.msg === '客户有改单在等处理，先处理改单' && J('ne').status === 'keeper_export', '改单在等：库管转闻喜库拒（别按旧内容发出去）');
  const rev0 = J('ne').rev;
  r = await call('o-g', { action: 'applyCustChange', id: 'ne', rows: [{ spec: SP, pieces: 20, weight: 8 }], reason: '再少点', reqId: 'rq-d288-0000000002' });
  ok(r.ok && J('ne').versions.length === 3 && J('ne').versions[1].status === 'superseded', '改了内容换新键：多一版（第 3 版），第 2 版标已被替换');
  r = await call('o-k', { action: 'reviewCustChange', id: 'ne', pass: true, seenRev: rev0 });
  ok(!r.ok && r.msg === '这张单刚被客户改过（第 3 版），请刷新' && J('ne').rows[0].weight === 12, '库管拿旧页面同意：拒「这张单刚被客户改过（第 3 版）」（' + r.msg + '）');
  r = await call('o-k', { action: 'reviewCustChange', id: 'ne', pass: true });
  ok(r.ok && J('ne').rows[0].weight === 8 && !J('ne').changePending && J('ne').noticeGenerated === false && J('ne').versions[2].status === 'applied', '库管同意：按第 3 版生效，通知单要按新版重新生成');
  as('o-g'); r = await api.main({ action: 'custStockList' });
  ok(r.data.balance[SP].reserved === 8 && r.data.balance[SP].avail === 72, '重新占用：占用 8、可用 72');

  console.log('\n三 · 可用不足、入库改规格、退回');
  seed([job('ne', 'keeper_export'), job('o2', 'keeper_export', { rows: [{ spec: SP, pieces: 100, weight: 60 }] })], 80);
  await call('o-g', { action: 'applyCustChange', id: 'ne', rows: [{ spec: SP, pieces: 60, weight: 24 }], reason: '多要点' });
  r = await call('o-k', { action: 'reviewCustChange', id: 'ne', pass: true });
  ok(!r.ok && r.msg === '可用不足' && J('ne').rows[0].weight === 12 && J('ne').changePending, '改大超出可用（80 − 60 − 12 + 12 < 24）：拒「可用不足」，改单还在等');
  seed([job('in1', 'keeper_export', { direction: 'in' })]);
  await call('o-g', { action: 'applyCustChange', id: 'in1', rows: [{ spec: SQ, pieces: 30, weight: 12 }], reason: '规格报错了' });
  ok(J('in1').changePending.needBoss === true && /改单待领导审批/.test(fl('in1')), '入库改规格：标「改单待领导审批」');
  r = await call('o-k', { action: 'reviewCustChange', id: 'in1', pass: true });
  const r2 = await call('o-bE', { action: 'reviewCustChange', id: 'in1', pass: true });
  ok(!r.ok && !r2.ok && J('in1').rows[0].spec === SP, '库管、分公司领导：不能批');
  r = await call('o-bt', { action: 'reviewCustChange', id: 'in1', pass: true });
  ok(r.ok && J('in1').rows[0].spec === SQ, '公司领导同意：按新规格生效');
  seed([job('ne', 'keeper_export')]);
  await call('o-g', { action: 'applyCustChange', id: 'ne', rows: [W1], reason: '少要点' });
  r = await call('o-k', { action: 'reviewCustChange', id: 'ne', pass: false, note: '' });
  ok(!r.ok && J('ne').changePending, '退回不写原因：拒');
  r = await call('o-k', { action: 'reviewCustChange', id: 'ne', pass: false, note: '这车已排好了' });
  const g = (await call('o-g', { action: 'qCustStockDoc', id: 'ne' })).data.job;
  ok(r.ok && J('ne').rows[0].weight === 12 && g.changeReturned && g.changeReturned.note === '这车已排好了' && g.changeReturned.who === '库管', '退回：原申请照旧有效，客户看「改单被退回：这车已排好了」（岗位名「库管」）');
  ok(!/人k|人g/.test(JSON.stringify(g.versions)) && g.versions.length === 2 && g.versions[1].who === '客户', '客户看改单对照：只岗位名，没有人名（D13）');

  console.log('\n四 · 抢先');
  seed([job('ne', 'keeper_export', { noticeGenerated: true, noticeFileID: 'cloud://n1' })]);
  await call('o-g', { action: 'cancelCustStock', id: 'ne', reason: '计划改了' });
  r = await call('o-k', { action: 'exportCustStock', id: 'ne' });
  as('o-k'); const re = await ex.main({ type: 'custstocknotice', jobId: 'ne' });
  ok(!r.ok && r.msg === '客户已撤单' && !re.ok && re.msg === '客户已撤单', '撤单在前：转闻喜库、生成通知单都回「客户已撤单」');
  seed([job('ne', 'keeper_export', { noticeGenerated: true, noticeFileID: 'cloud://n1' })]);
  await call('o-k', { action: 'exportCustStock', id: 'ne' });
  r = await call('o-g', { action: 'cancelCustStock', id: 'ne', reason: '计划改了' });
  ok(!r.ok && J('ne').status === 'wenxi_pending' && (await acts('o-g', 'ne')).indexOf('requestCustCancel') >= 0, '导出在前：客户点撤单不直接取消，「更多」换成申请取消（' + r.msg + '）');

  console.log('\n五 · F6 版本：没停用不能导第 2 版');
  seed([job('ne', 'keeper_export')]);
  as('o-k'); await ex.main({ type: 'custstocknotice', jobId: 'ne' });
  ok((J('ne').notices || []).length === 1 && J('ne').notices[0].ver === 1 && J('ne').notices[0].status === 'active' && J('ne').noticeFileID, '生成通知单：第 1 版 active');
  await call('o-k', { action: 'exportCustStock', id: 'ne' });
  as('o-k'); r = await ex.main({ type: 'custstocknotice', jobId: 'ne' });
  ok(!r.ok && J('ne').notices.length === 1, '已转闻喜库、第 1 版没停用：生成不了第 2 版');
  await call('o-g', { action: 'requestCustChange', id: 'ne', rows: [W1], reason: '改' });
  await call('o-k', { action: 'reviewCustChange', id: 'ne', pass: true });
  ok(J('ne').notices[0].status === 'voiding' && /通知单作废中/.test(fl('ne')) && (await acts('o-k', 'ne')).indexOf('exportNoticeV2') < 0 && (await acts('o-k', 'ne')).indexOf('stopNotice') >= 0, '同意变更：第 1 版作废中；库管「更多」有现场已停用、没有导出新版');
  as('o-w'); let t = (await api.main({ action: 'qWenxiTasks' })).data.find(x => x._id === 'cs_ne');
  ok(t && t.stopped === true && !t.locked && t.lockText === '本车已停用，等库管新通知单', '闻喜库：这一车停用（还在待办段，不算已完成），锁定行文字服务端给');
  as('o-k'); r = await ex.main({ type: 'custstocknotice', jobId: 'ne' });
  ok(!r.ok, '作废中（没点现场已停用）：生成不了第 2 版');
  const rv = J('ne').rev;
  await call('o-k', { action: 'stopNotice', id: 'ne', how: '电话', who: '闻喜库 · 赵刚' });
  ok(J('ne').notices[0].status === 'void' && J('ne').notices[0].stopWho === '闻喜库 · 赵刚' && J('ne').notices[0].stopHow === '电话' && J('ne').notices[0].stopBy === '人k', '现场已停用：void，记方式、通知了谁、谁点的');
  r = await call('o-k', { action: 'exportNoticeV2', id: 'ne' });
  ok(!r.ok && /请先生成/.test(r.msg), '没生成新版就点导出新版：拒（' + r.msg + '）');
  as('o-k'); r = await ex.main({ type: 'custstocknotice', jobId: 'ne' });
  ok(r.ok && J('ne').notices[1].ver === 2 && J('ne').notices[1].status === 'draft' && J('ne').noticeFileID !== J('ne').notices[1].fileID, '生成第 2 版：先记 draft，当前版文件不换');
  r = await call('o-k', { action: 'exportNoticeV2', id: 'ne', seenRev: rv });
  ok(!r.ok && J('ne').notices[1].status === 'draft', '导出新版带旧 seenRev：拒');
  r = await call('o-w', { action: 'exportNoticeV2', id: 'ne' });
  const r3 = await call('o-g', { action: 'stopNotice', id: 'ne', how: '电话', who: 'x' });
  ok(!r.ok && !r3.ok, '闻喜库点导出新版、客户点现场已停用：拒');
  r = await call('o-k', { action: 'exportNoticeV2', id: 'ne' });
  ok(r.ok && J('ne').notices[1].status === 'active' && J('ne').noticeVer === 2 && J('ne').noticeFileID === J('ne').notices[1].fileID, '导出新版：第 2 版 active，转闻喜库');
  as('o-w'); t = (await api.main({ action: 'qWenxiTasks' })).data.find(x => x._id === 'cs_ne');
  ok(t && !t.stopped && !t.lockText, '闻喜库：新版来了就解锁');

  console.log('\n六 · 旧版提交照实留存');
  seed([job('ex', 'wenxi_pending', { exported: true, notices: [{ ver: 1, status: 'voiding' }] })]);
  r = await call('o-w', UP());
  ok(r.ok && r.data.oldVersion && J('ex').status === 'wenxi_pending' && !(J('ex').wenxiBills || []).length && (J('ex').oldSubmits || []).length === 1 && J('ex').oldSubmits[0].seenVer === 1 && J('ex').oldSubmits[0].by === '人w',
    '作废中闻喜库照旧传：服务端不拒，照实留存（所见第 1 版、谁传的），不改主状态、不落到当前版');
  ok(S.diff_cases.length === 1 && S.diff_cases[0].kind === '旧版通知单提交' && !S.customer_stock_ledger.some(x => x.jobId === 'ex'), '开差异事项「旧版通知单提交」，不改账');
  for (const who of ['o-g', 'o-h', 'o-fake']) { r = await call(who, UP()); }
  ok((J('ex').oldSubmits || []).length === 1 && S.diff_cases.length === 1, '客户、别家客户、伪造身份发来的：不留存、不开差异');
  seed([job('ex', 'wenxi_pending', { exported: true, notices: [{ ver: 1, status: 'void' }, { ver: 2, status: 'active' }], noticeVer: 2 })]);
  r = await call('o-w', UP({ noticeVer: 1 }));
  ok(r.ok && r.data.oldVersion && J('ex').status === 'wenxi_pending' && S.diff_cases.length === 1, '新版已转来、断网补发按第 1 版的：同样留存开差异，不落到第 2 版');
  r = await call('o-w', UP({ noticeVer: 2 }));
  ok(r.ok && !r.data.oldVersion && J('ex').status === 'keeper_confirm', '按第 2 版传的：正常走');

  console.log('\n七 · 申请取消走完');
  seed([job('ex', 'wenxi_pending', { exported: true, notices: [{ ver: 1, status: 'active' }] })]);
  as('o-g'); const av0 = (await api.main({ action: 'custStockList' })).data.balance[SP].avail;
  await call('o-g', { action: 'requestCustCancel', id: 'ex', reason: '工地停工' });
  ok(/申请取消待处理/.test(fl('ex')) && J('ex').status === 'wenxi_pending', '申请取消：只加标记，主状态不动');
  await call('o-k', { action: 'reviewCustChange', id: 'ex', pass: true });
  ok(J('ex').notices[0].status === 'voiding' && J('ex').status === 'wenxi_pending' && (await acts('o-k', 'ex')).indexOf('exportNoticeV2') < 0, '库管同意：第 1 版作废中，还没取消');
  await call('o-k', { action: 'stopNotice', id: 'ex', how: '当面', who: '闻喜库 · 赵刚' });
  as('o-g'); const av1 = (await api.main({ action: 'custStockList' })).data.balance[SP].avail;
  ok(J('ex').status === 'canceled' && av1 === av0 + 12 && (await acts('o-k', 'ex')).indexOf('exportNoticeV2') < 0, '现场已停用：才取消，占用释放（可用 ' + av0 + ' → ' + av1 + '），不出导出新版');

  // 2026-09-25 审核 5f 第 9 条 / 5i 第 3 条：改单页补齐字段；入库改了货物 / 数量 / 车辆回领导，只改司机电话等库管核对
  console.log('\n七之三 · 改单补齐字段、回领导的条件（审核 5i 第 3 条）');
  const R0 = [{ spec: SP, pieces: 30, weight: 12 }];
  const chg = async (x) => { seed([job('in1', 'keeper_export', { direction: 'in', driver: '张三', driverPhone: '13900000000' })]); return call('o-g', Object.assign({ action: 'applyCustChange', id: 'in1', rows: R0, reason: '改' }, x)); };
  r = await chg({ rows: [{ spec: SP, pieces: 25, weight: 10 }] });
  ok(r.ok && J('in1').changePending.needBoss === true, '5i3-1 入库只改数量：回公司领导重审（原来只看规格）');
  r = await chg({ truck: '晋测·B0002' });
  ok(r.ok && J('in1').changePending.needBoss === true && J('in1').versions.slice(-1)[0].diff.some(d => d.field === 'truck' && d.to === '晋测·B0002'), '5i3-2 入库改车辆：回领导，diff 里有车号');
  r = await chg({ driverPhone: '13911112222', remark: '下午到', planTime: '2026-09-26 14:00' });
  const d3 = J('in1').versions.slice(-1)[0].diff;
  ok(r.ok && J('in1').changePending.needBoss === false && d3.some(d => d.field === 'driverPhone' && !/13911112222/.test(d.to)) && d3.some(d => d.field === 'remark') && d3.some(d => d.field === 'planTime'), '5i3-3 只改司机电话、计划时间、备注：库管核对；diff 收进来，电话打码');
  // 2026-09-25 审核 5u / 5v 第 49 条：入库只改司机姓名不算实质（现场核的是车辆、货主、规格、件数），导出前库管核对；车号一起改照旧回领导；导出以后回领导；原单留变更记录
  const STUB = require('./load').stub;
  STUB.__clearSent();
  const r49a = await chg({ driver: '李四' });
  const to49 = STUB.__sent().map(x => JSON.stringify(x.arg));
  ok(r49a.ok && J('in1').changePending.needBoss === false && to49.length > 0 && to49.every(t => /o-k2?"/.test(t) && !/o-bt|o-bE/.test(t)), '★ 49-1 入库导出前只改司机姓名：库管核对（needBoss 假），通知库管不通知领导（' + (r49a.msg || to49.length + ' 条') + '）');
  const r49b = await chg({ driver: '李四', truck: '晋测·B0009' });
  ok(r49b.ok && J('in1').changePending.needBoss === true, '49-2 车号 + 司机一起改：回领导');
  seed([job('in2', 'wenxi_pending', { direction: 'in', exported: true, driver: '张三', reviewByOpenid: 'o-bt', reviewBy: '人bt' })]);
  const r49c = await call('o-g', { action: 'requestCustChange', id: 'in2', rows: R0, driver: '李四', reason: '换司机' });
  ok(r49c.ok && J('in2').changePending.needBoss === true, '49-3 入库已导出通知单以后只改司机姓名（变更）：回领导（' + (r49c.msg || 'ok') + '）');
  // 2026-09-25 审核 5z 49a / 49b
  const r49e = await chg({ driver: '李四', driverPhone: '13911112222' });
  ok(r49e.ok && J('in1').changePending.needBoss === true, '★ 49a 导出前姓名 + 电话同一版一起改：回领导（姓名改动不得顺带改电话）');
  seed([job('in3', 'wenxi_pending', { direction: 'in', exported: true, driver: '张三', remark: '' })]);
  const r49f = await call('o-g', { action: 'requestCustChange', id: 'in3', rows: R0, remark: '晚点到', reason: '改备注' });
  const nb49f = J('in3').changePending && J('in3').changePending.needBoss;
  seed([job('in4', 'wenxi_pending', { direction: 'in', exported: true, driver: '张三', driverPhone: '13900000000' })]);
  const r49g = await call('o-g', { action: 'requestCustChange', id: 'in4', rows: R0, driverPhone: '13922223333', reason: '换号' });
  ok(r49f.ok && nb49f === false && r49g.ok && J('in4').changePending.needBoss === false, '★ 49b 已导出只改备注 / 只改司机电话：照旧库管（F5F6 §1 第 3 行）（' + (r49f.msg || 'ok') + ' / ' + (r49g.msg || 'ok') + '）');
  seed([job('in2', 'wenxi_pending', { direction: 'in', exported: true, driver: '张三', reviewByOpenid: 'o-bt', reviewBy: '人bt' })]);
  await call('o-g', { action: 'requestCustChange', id: 'in2', rows: R0, driver: '李四', reason: '换司机' });
  const b49 = await call('o-bt', { action: 'qCustStockDoc', id: 'in2' });
  const v49 = (b49.ok && b49.data.job.versions) || [];
  ok(v49.some(v => (v.diff || []).some(d => d.field === 'driver' && d.from === '张三' && d.to === '李四')), '49-4 原单留变更记录：审批过这张的领导打开详情，改单记录里有「司机 张三 → 李四」');
  seed([job('in1', 'keeper_export', { direction: 'in', driver: '张三', driverPhone: '13900000000' })]);
  await call('o-g', { action: 'applyCustChange', id: 'in1', rows: R0, reason: '改', driverPhone: '13911112222', remark: '下午到', planTime: '2026-09-26 14:00' });
  r = await call('o-k', { action: 'reviewCustChange', id: 'in1', pass: true });
  ok(r.ok && J('in1').driverPhone === '13911112222' && J('in1').remark === '下午到' && J('in1').planTime === '2026-09-26 14:00', '5i3-4 库管同意：单头一起生效（' + (r.msg || 'ok') + '）');
  r = await chg({ rows: [{ spec: SP, pieces: 30, weight: 12 }, { spec: SQ, pieces: 10, weight: 4 }] });
  ok(r.ok && J('in1').changePending.needBoss === true, '5i3-5 加一行（新规格）：回领导');
  seed([job('o1', 'keeper_export')]);
  r = await call('o-g', { action: 'applyCustChange', id: 'o1', rows: R0, truck: '晋测·B0003', reason: '换车' });
  ok(r.ok && J('o1').changePending.needBoss === false, '5i3-6 出库改车辆：照旧库管核对（不加领导）（' + (r.msg || 'ok') + '）');
  seed([job('o1', 'keeper_export'), job('hx', 'keeper_export', { customerOpenid: 'o-h', companyKey: B, company: B, truck: '晋测·H0001' })]);
  r = await call('o-g', { action: 'applyCustChange', id: 'o1', rows: R0, truck: '晋测·H0001', reason: '换车' });
  ok(!r.ok && /别的客户/.test(r.msg) && !J('o1').changePending, '5i3-8 换成正给别家办业务的车：拒（' + r.msg + '）');
  const PG9 = require('fs').readFileSync(require('path').join(__dirname, '../miniprogram/pages/detail/index.js'), 'utf8'), WX9 = require('fs').readFileSync(require('path').join(__dirname, '../miniprogram/pages/detail/index.wxml'), 'utf8');
  ok(/bindtap="c8AddRow">加一行/.test(WX9) && /bindtap="c8DelRow">删/.test(WX9) && /data-f="spec" bindinput="onC8Row"/.test(WX9) && /data-f="c8Truck"/.test(WX9) && /truck: String\(d\.c8Truck/.test(PG9), '5i3-7 改单页：规格能改、加行删行、车号 / 司机 / 司机电话，一起交');

  // 2026-09-25 返修 36（审核 5k）：异常期间（原状态待现场核实）通知单作废中 / 已停用，按旧版上传仍走旧版那一支
  console.log('\n七之二 · 异常期间的旧版上传（返修 36）');
  seed([job('ex', 'exception', { prevState: 'wenxi_pending', exported: true, excType: '资料缺失', notices: [{ ver: 1, status: 'voiding' }] })]);
  r = await call('o-w', UP({ noticeVer: 1 }));
  ok(r.ok && r.data.oldVersion && J('ex').status === 'exception' && J('ex').prevState === 'wenxi_pending' && !(J('ex').wenxiBills || []).length && S.diff_cases.length === 1 && (J('ex').oldSubmits || []).length === 1, '36-1 异常 + 作废中：按旧版上传照实留存、开差异，不记进 wenxiBills、不推 prevState（' + (r.msg || 'ok') + '）');
  seed([job('ex', 'exception', { prevState: 'wenxi_pending', exported: true, excType: '资料缺失', notices: [{ ver: 1, status: 'void' }, { ver: 2, status: 'active' }], noticeVer: 2 })]);
  r = await call('o-w', UP({ noticeVer: 1 }));
  ok(r.ok && r.data.oldVersion && !(J('ex').wenxiBills || []).length && J('ex').prevState === 'wenxi_pending', '36-2 异常 + 新版已转来、按第 1 版传：走旧版那一支');
  seed([job('ex', 'exception', { prevState: 'wenxi_pending', exported: true, excType: '资料缺失', notices: [{ ver: 1, status: 'void' }] })]);
  as('o-w'); t = (await api.main({ action: 'qWenxiTasks' })).data.find(x => x._id === 'cs_ex');
  ok(t && t.stopped === true && t.lockText === '本车已停用，等库管新通知单', '36-3 异常 + 已停用：闻喜库那一车照样停用');
  seed([job('ex', 'exception', { prevState: 'wenxi_pending', exported: true, excType: '资料缺失', notices: [{ ver: 1, status: 'active' }] })]);
  r = await call('o-w', UP({ noticeVer: 1 }));
  ok(r.ok && !r.data.oldVersion && (J('ex').wenxiBills || []).length === 1 && J('ex').status === 'exception' && J('ex').prevState === 'keeper_confirm', '36-4 异常、当前版有效：照返修 1 正常留存（prevState 推到待库管确认）');

  // 2026-09-25 审核 5f F6：生成通知单加 rev、新 rev 回给前端；「转闻喜库」用回来的 rev
  console.log('\n八 · 生成通知单加 rev（审核 5f F6）');
  seed([job('ne', 'keeper_export', { rev: 3 })]);
  as('o-k'); r = await ex.main({ type: 'custstocknotice', jobId: 'ne', seenRev: 3 });
  ok(r.ok && r.rev === 4 && J('ne').rev === 4, '5f6-1 生成：库里 rev 3 → 4，回包带 rev 4');
  r = await call('o-k', { action: 'exportCustStock', id: 'ne', seenRev: 4 });
  ok(r.ok && J('ne').status === 'wenxi_pending', '5f6-2 转闻喜库带回来的 rev 4：通过（不被自己刚生成的那一下判过期）');
  seed([job('ne', 'keeper_export', { rev: 3 })]);
  as('o-k'); r = await ex.main({ type: 'custstocknotice', jobId: 'ne', seenRev: 2 });
  ok(!r.ok && /刚被改过/.test(r.msg) && J('ne').rev === 3 && !J('ne').noticeGenerated, '5f6-3 页面过期（seenRev 2 ≠ 3）：拒，不生成、库不动（' + r.msg + '）');
  as('o-k'); r = await ex.main({ type: 'custstocknotice', jobId: 'ne', seenRev: undefined });
  ok(!r.ok && r.msg === '请更新小程序后再试' && J('ne').rev === 3 && !J('ne').noticeGenerated, '5f6-4 没带 seenRev（老版本小程序）：拒「请更新」，库不动');
  seed([job('ne', 'keeper_export', { rev: 3 })]);
  as('o-k'); r = await ex.main({ type: 'custstocknotice', jobId: 'ne', seenRev: 3 });
  r = await call('o-k', { action: 'exportCustStock', id: 'ne', seenRev: 3 });
  ok(!r.ok && J('ne').status === 'keeper_export', '5f6-5 生成以后还拿生成前的 rev 转：拒（生成确实算一次改动）');
  seed([job('c1', 'keeper_export', { rev: 1, applyCode: 'SQ-1', carSeq: 1 }), job('c2', 'keeper_export', { rev: 5, applyCode: 'SQ-1', carSeq: 2 })]);
  as('o-k'); r = await ex.main({ type: 'custstocknotice', jobId: 'c1', seenRev: 1 });
  ok(r.ok && r.rev === 2 && J('c1').rev === 2 && J('c2').rev === 6 && J('c2').noticeGenerated === true, '5f6-6 一张申请多车：同车 rev +1，同一份文件写到的另一车也 +1');
  const PG = require('fs').readFileSync(require('path').join(__dirname, '../miniprogram/pages/detail/index.js'), 'utf8');
  ok((PG.match(/type: 'custstocknotice', jobId: [a-z.]+, seenRev: Number\(rv\) \|\| 0 \}/g) || []).length === 2 && (PG.match(/rv = Number\(d\.rev\) \|\| 0;/g) || []).length === 2 && (PG.match(/seenRev: Number\(rv\) \|\| 0 \}\)\)/g) || []).length === 2, '5f6-7 两处页面（客户存货页已撤）：生成带所见版本，转闻喜库 / 导出新版用生成回来的 rev');

  console.log(bad ? '\n❌ d288 有 ' + bad + ' 处不对' : '\n✅ d288 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
