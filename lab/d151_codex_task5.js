// d151 · 补 Codex 计划 Task 5 验证（2026-09-23 待办 0.10）：它打了勾没验，这里逐条做成演练。
// ① 客户存货状态机每步只有该角色能推  ② 重复确认只记一笔、不存在的单好好回话
// ③ 闻喜库同时传两辆车互不覆盖  ④ 出库超余额被拒、办理中出库占用计入
// ⑤ 业务经理知道别人单号也读不到；别人的车、客户查不到（页面、导出、AI 三路）
// ⑥ app.json 页面注册、wxml 绑定方法完整
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
const aiData = load('cloudfunctions/ai/data.js');
const asst = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'assistant.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const exp = async (who, ev) => { as(who); return ex.main(ev); };
const job = id => (S.customer_stock_jobs || []).find(x => x._id === id);

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent && stub.__clearSent();
  S.users = [
    { _id: 'g', _openid: 'o-g', name: '客户甲', role: 'guest', status: 'active', phoneVerified: true, company: '客户甲公司' },
    { _id: 'g2', _openid: 'o-g2', name: '客户乙', role: 'guest', status: 'active', phoneVerified: true, company: '客户乙公司' },
    { _id: 'b', _openid: 'o-b', name: '领导甲', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '闻喜库甲', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'w2', _openid: 'o-w2', name: '闻喜库乙', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 's1', _openid: 'o-s1', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 's2', _openid: 'o-s2', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true }
  ];
  S.customer_stock_jobs = []; S.customer_stock_ledger = [];
  S.orders = []; S.plans = []; S.counters = []; S.oplogs = []; S.exportLogs = []; S.requests = []; S.prices = [];
}
const rowsOf = (pcs, w) => [{ spec: 'Φ16×9000', pieces: pcs, weight: w }];
async function toWenxi(id) {
  await exp('o-k', { type: 'custstocknotice', jobId: id });
  return call('o-k', { action: 'exportCustStock', id: id });
}
const upload = (who, id, pcs) => call(who, { action: 'uploadWenxiBill', id: 'cs_' + id,
  bill: ['cloud://bill-' + id], stamp: ['cloud://stamp-' + id], head: ['cloud://head-' + id], tail: ['cloud://tail-' + id],
  pieces: [{ spec: 'Φ16×9000', pieces: pcs }] });

(async function () {
  console.log('\n【d151】补 Codex Task 5 验证');

  console.log('\n① 客户存货状态机：每一步只有该角色能推');
  seed();
  let r = await call('o-k', { action: 'submitCustStock', direction: 'in', truck: '晋A1', rows: rowsOf(10, 20) });
  ok(!r.ok, '库管不能替客户提交：' + r.msg);
  r = await call('o-g', { action: 'submitCustStock', direction: 'in', truck: '晋A1', rows: rowsOf(10, 20) });
  const inId = r.data && r.data.id;
  ok(r.ok && job(inId).status === 'pending_approval', '客户提交入库 → 待领导审批');
  for (const who of ['o-g', 'o-k', 'o-w', 'o-s1', 'o-p']) {
    r = await call(who, { action: 'reviewCustStock', id: inId, pass: true });
    ok(!r.ok && job(inId).status === 'pending_approval', who + ' 不能审批入库：' + r.msg);
  }
  r = await call('o-k', { action: 'exportCustStock', id: inId });
  ok(!r.ok, '没审批就不能导通知单：' + r.msg);
  r = await call('o-b', { action: 'reviewCustStock', id: inId, pass: true });
  ok(r.ok && job(inId).status === 'keeper_export', '领导批 → 待库管导通知单');
  r = await call('o-b', { action: 'reviewCustStock', id: inId, pass: true });
  ok(!r.ok, '同一张不能批两次：' + r.msg);
  r = await call('o-k', { action: 'exportCustStock', id: inId });
  ok(!r.ok && /通知单/.test(r.msg), '没先生成通知单文件不能转闻喜库：' + r.msg);
  for (const who of ['o-g', 'o-b', 'o-w', 'o-s1']) {
    await exp('o-k', { type: 'custstocknotice', jobId: inId });
    r = await call(who, { action: 'exportCustStock', id: inId });
    ok(!r.ok && job(inId).status === 'keeper_export', who + ' 不能导通知单：' + r.msg);
  }
  r = await toWenxi(inId);
  ok(r.ok && job(inId).status === 'wenxi_pending', '库管导出 → 待闻喜库核实');
  for (const who of ['o-g', 'o-k', 'o-b', 'o-s1']) {
    r = await upload(who, inId, 10);
    ok(!r.ok && job(inId).status === 'wenxi_pending', who + ' 不能代闻喜库上传：' + r.msg);
  }
  r = await call('o-k', { action: 'confirmCustStock', id: inId });
  ok(!r.ok && job(inId).status === 'wenxi_pending', '闻喜库没传就不能确认：' + r.msg);
  r = await upload('o-w', inId, 10);
  ok(r.ok && job(inId).status === 'keeper_confirm', '闻喜库上传 → 待库管确认');
  for (const who of ['o-g', 'o-b', 'o-w', 'o-s1']) {
    r = await call(who, { action: 'confirmCustStock', id: inId });
    ok(!r.ok && job(inId).status === 'keeper_confirm', who + ' 不能确认入账：' + r.msg);
  }
  r = await call('o-k', { action: 'confirmCustStock', id: inId });
  ok(r.ok && job(inId).status === 'completed', '库管确认 → 已完成');
  r = await call('o-g', { action: 'submitCustStock', direction: 'out', truck: '晋A2', rows: rowsOf(2, 4) });
  const outId = r.data && r.data.id;
  ok(r.ok && job(outId).status === 'keeper_export', '出库不经领导：客户提交 → 待库管导通知单');
  r = await call('o-b', { action: 'reviewCustStock', id: outId, pass: true });
  ok(!r.ok && job(outId).status === 'keeper_export', '出库没有领导审批这一步，领导批不动：' + r.msg);

  console.log('\n② 重复确认只记一笔；不存在的单好好回话');
  const n0 = S.customer_stock_ledger.length;
  const both = await Promise.all([call('o-k', { action: 'confirmCustStock', id: inId }), call('o-k', { action: 'confirmCustStock', id: inId })]);
  ok(both.every(x => x.ok && x.data.already) && S.customer_stock_ledger.length === n0, '已完成的再点两下：台账不多一笔');
  await toWenxi(outId); await upload('o-w', outId, 2);
  const twice = await Promise.all([call('o-k', { action: 'confirmCustStock', id: outId }), call('o-k', { action: 'confirmCustStock', id: outId })]);
  const outRows = S.customer_stock_ledger.filter(x => x.jobId === outId).length;
  // 2026-09-26 第 78 条（规格-78 §三之二、d338 B4-4）：确认改为事务前占单，并发的第二下没占到时回 already 或「这笔业务刚被处理过，请刷新」
  ok(twice.filter(x => x.ok && !(x.data && x.data.already)).length === 1 && twice.every(x => x.ok || x.msg === '这笔业务刚被处理过，请刷新') && outRows === 1,
    '同时点两下确认：只记一笔、一个办成（' + outRows + ' 条；' + twice.map(x => x.ok ? 'ok' + (x.data.already ? '·already' : '') : x.msg).join(' / ') + '）');
  r = await call('o-k', { action: 'confirmCustStock', id: 'no-such-job' });
  ok(!r.ok && r.msg === '无权限或不存在', '不存在的单：回「无权限或不存在」，不冒英文报错：' + r.msg); /* 2026-09-24 C7 批 E4 对齐：无权与不存在一律「无权限或不存在」（NOT_YOURS / NOT_UNIT 已撤） */
  r = await call('o-k', { action: 'confirmCustStock', id: '' });
  ok(!r.ok && r.msg === '无权限或不存在', '空单号同样：' + r.msg);

  console.log('\n③ 闻喜库同时传两辆车，互不覆盖');
  // ★ 边界：演练桩里的事务是串行执行的，Promise.all 验的是「两次写合起来不丢」，不是真的抢锁。
  // 真并发靠云端 runTransaction（api actUploadWenxiBill 那段注释 S14），要真机两台手机同时传才算验过。
  seed();
  // 公司单：一单两车
  S.orders = [{ _id: 'o2c', code: 'SJTH-202609-050', mode: 'out', voided: false, date: '2026-09-22', party: '客户甲公司',
    truck: '晋B12345、晋B67890', exported: true, wenxiBills: [], warehouseBills: [],
    items: [{ spec: 'Φ16×9000', weight: 20, pieces: 10, truck: '晋B12345' }, { spec: 'Φ16×9000', weight: 20, pieces: 10, truck: '晋B67890' }] }];
  const ups = await Promise.all([
    call('o-w', { action: 'uploadWenxiBill', id: 'o2c', truck: '晋B12345', bill: ['bA-bill'], stamp: ['bA-st'], head: ['bA-h'], tail: ['bA-t'], pieces: [{ spec: 'Φ16×9000', pieces: 10 }] }),
    call('o-w2', { action: 'uploadWenxiBill', id: 'o2c', truck: '晋B67890', bill: ['bB-bill'], stamp: ['bB-st'], head: ['bB-h'], tail: ['bB-t'], pieces: [{ spec: 'Φ16×9000', pieces: 10 }] })
  ]);
  const o2 = S.orders[0], wb = o2.wenxiBills || [];
  ok(ups.every(x => x.ok), '两个闻喜库账号同时传同一单的两辆车：都成功' + ups.map(x => x.ok ? '' : '：' + x.msg).join(''));
  ok(wb.some(x => x.truck === '晋B12345') && wb.some(x => x.truck === '晋B67890'), '两辆车的资料都在（' + wb.map(x => x.truck).join('、') + '）');
  const b1 = wb.find(x => x.truck === '晋B12345') || {}, b2 = wb.find(x => x.truck === '晋B67890') || {};
  ok(JSON.stringify(b1).indexOf('bB-') < 0 && JSON.stringify(b2).indexOf('bA-') < 0, '各车照片没串到另一辆上');
  // 客户存货：一车一张，两张同时传
  S.customer_stock_ledger = [{ _id: 'L151-a', customerOpenid: 'o-g', direction: 'in', spec: 'Φ16×9000', pieces: 50, weight: 100 }];   // 清单 206（审核 205 核后顺手）：台账种子写显式 _id（真库每行都有），LAB_NO_FILL_IDS=1 也要全过
  r = await call('o-g', { action: 'submitCustStock', direction: 'out', truck: '晋C1', rows: rowsOf(2, 4) }); const c1 = r.data.id;
  r = await call('o-g', { action: 'submitCustStock', direction: 'out', truck: '晋C2', rows: rowsOf(3, 6) }); const c2 = r.data.id;
  await toWenxi(c1); await toWenxi(c2);
  const cu = await Promise.all([upload('o-w', c1, 2), upload('o-w2', c2, 3)]);
  ok(cu.every(x => x.ok), '客户存货两车同时上传：都成功');
  ok(JSON.stringify(job(c1).wenxiBills).indexOf(c2) < 0 && JSON.stringify(job(c2).wenxiBills).indexOf(c1) < 0
     && job(c1).actualRows[0].pieces === 2 && job(c2).actualRows[0].pieces === 3, '各自的照片和件数没串');

  console.log('\n④ 出库超余额被拒，办理中的出库占用计入');
  seed();
  S.customer_stock_ledger = [{ _id: 'L151-b', customerOpenid: 'o-g', direction: 'in', spec: 'Φ16×9000', pieces: 10, weight: 20 }];   // 清单 206（审核 205 核后顺手）：台账种子写显式 _id（真库每行都有），LAB_NO_FILL_IDS=1 也要全过
  r = await call('o-g', { action: 'submitCustStock', direction: 'out', truck: '晋D1', rows: rowsOf(11, 22) });
  ok(!r.ok && /不足/.test(r.msg), '一次就超余额：拒');
  r = await call('o-g', { action: 'submitCustStock', direction: 'out', truck: '晋D2', rows: rowsOf(6, 12) });
  ok(r.ok, '第一张 12 吨在余额内：过');
  r = await call('o-g', { action: 'submitCustStock', direction: 'out', truck: '晋D3', rows: rowsOf(5, 10) });
  ok(!r.ok && /不足/.test(r.msg), '第二张 10 吨：余额 20 − 办理中 12 = 8，不够，拒：' + r.msg);
  r = await call('o-g', { action: 'submitCustStock', direction: 'out', truck: '晋D4', rows: rowsOf(4, 8) });
  ok(r.ok, '第二张改成 8 吨：刚好够，过');
  // 2026-09-23 待办 5.1 加了件数吨数校验：样本按理重配对（Φ16×9000 一件 2.56 吨），好真走到「余额不足」那道
  r = await call('o-g2', { action: 'submitCustStock', direction: 'out', truck: '晋D5', rows: rowsOf(1, 2.56) });
  ok(!r.ok && /不足/.test(r.msg), '别家客户的存货不能拿来出：客户乙余额 0，拒');
  r = await call('o-g2', { action: 'custStockList' });
  ok(r.ok && !r.data.jobs.length && !Object.keys(r.data.balance || {}).some(k => r.data.balance[k].weight > 0), '客户乙看不到客户甲的业务和结存');

  console.log('\n⑤ 业务经理：知道别人单号也读不到；别人的车、客户查不到');
  seed();
  S.orders = [
    { _id: 'mine', code: 'SJTH-202609-061', mode: 'out', voided: false, date: '2026-09-20', party: '甲的客户', truck: '晋E1', driver: '甲的司机',
      salesOpenid: 'o-s1', salesManager: '业务甲', saleSettleStatus: 'settled', items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3000 }] },
    { _id: 'other', code: 'SJTH-202609-062', mode: 'out', voided: false, date: '2026-09-20', party: '乙的客户', truck: '晋E2', driver: '乙的司机',
      salesOpenid: 'o-s2', salesManager: '业务乙', saleSettleStatus: 'settled', items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3000 }] },
    { _id: 'orphan', code: 'SJTH-202609-063', mode: 'out', voided: false, date: '2026-09-20', party: '没归属的客户', truck: '晋E3', driver: '孤儿司机',
      salesManager: '业务甲', saleSettleStatus: 'settled', items: [{ spec: 'Φ16×9000', weight: 10, salePrice: 3000 }] }
  ];
  S.plans = [{ _id: 'pl-other', schemeCode: 'SH-9', salesOpenid: 'o-s2', customerName: '乙的计划客户', truckNo: '晋E9', driver: '乙计划司机', status: 'approved', rows: [] }];
  r = await call('o-s1', { action: 'qOrderDoc', id: 'other' });
  ok(!r.ok, '拿别人单的 id 读详情：拒（' + r.msg + '）');
  r = await call('o-s1', { action: 'qOrderDoc', id: 'orphan' });
  ok(!r.ok, '只有名字对上、没账号归属的老单：拒（' + r.msg + '）');
  r = await call('o-s1', { action: 'qOrderDoc', id: 'mine' });
  ok(r.ok, '自己的单：能读');
  for (const t of ['salebill', 'jtoutbill', 'finrecon']) {
    r = await exp('o-s1', { type: t, orderId: 'other' });
    ok(!r.ok, '导出别人单的 ' + t + '：拒');
  }
  r = await call('o-s1', { action: 'qPlanSuggest' });
  const sug = JSON.stringify(r.data || {});
  ok(r.ok && sug.indexOf('晋E1') >= 0 && ['晋E2', '晋E3', '晋E9', '乙的客户', '乙的计划客户', '没归属的客户'].every(x => sug.indexOf(x) < 0),
     '录计划备选：只有自己的车和客户，别人的、没归属的都没有');
  const aiOrders = await aiData.scopedOrders({ _openid: 'o-s1', role: 'sales', name: '业务甲' });
  ok(aiOrders.map(o => o._id).join() === 'mine', 'AI 取数：只有自己那一单（' + aiOrders.map(o => o._id).join() + '）');
  const aiPlans = await aiData.scopedPlans({ _openid: 'o-s1', role: 'sales', name: '业务甲' });
  ok(!aiPlans.some(p => p._id === 'pl-other'), 'AI 取计划：没有别人的');
  const ans = await asst.answer({ role: 'sales', _openid: 'o-s1', name: '业务甲' }, 'mySales', {}, '2026-09-23', {}).catch(e => ({ text: 'ERR ' + e.message }));
  const at = JSON.stringify(ans || {});
  ok(at.indexOf('乙的客户') < 0 && at.indexOf('没归属的客户') < 0, 'AI 问「我的销售」：答案里没有别人的客户');

  // 2026-09-23 待办 0.9 补：ai 云函数里两处——qChecks 车牌核对结果、approveRisk 的 ownsPlan 名字兜底
  const aiFn = load('cloudfunctions/ai/index.js');
  S.aiconfig = [{ _id: 'CONFIG', enabled: true }]; S.ailogs = [];
  S.aichecks = [{ _id: 'c1', type: 'plate', orderId: 'other', truck: '晋E2', status: 'ok', reason: '' },
                { _id: 'c2', type: 'plate', orderId: 'mine', truck: '晋E1', status: 'ok', reason: '' },
                { _id: 'c3', type: 'plate', orderId: 'orphan', truck: '晋E3', status: 'ok', reason: '' }];
  as('o-s1');
  r = await aiFn.main({ action: 'qChecks', orderIds: ['other', 'mine', 'orphan'] });
  const ck = ((r && r.data) || []).map(x => x.orderId).join();
  ok(r.ok && ck === 'mine', 'AI 车牌核对结果：业务经理传别人单 id 拿不到，只回自己的（' + ck + '）');
  as('o-k');
  r = await aiFn.main({ action: 'qChecks', orderIds: ['other', 'mine', 'orphan'] });
  ok(r.ok && r.data.length === 3, '库管照常拿全部');
  S.plans.push({ _id: 'pl-name', schemeCode: 'SH-N', salesManager: '业务甲', customerName: '只写名字的计划', status: 'customer_submitted', rows: [], totalWeight: 1 });
  as('o-s1');
  r = await aiFn.main({ action: 'approveRisk', planId: 'pl-name' });
  ok(!r.ok && /无权/.test(r.msg || ''), 'AI 审批风险：只写他名字、没账号归属的计划，业务经理触发被拒：' + (r.msg || ''));

  console.log('\n⑥ app.json 页面注册、wxml 绑定方法完整');
  const MP = path.join(__dirname, '..', 'miniprogram');
  const appj = JSON.parse(fs.readFileSync(path.join(MP, 'app.json'), 'utf8'));
  const pages = appj.pages.concat(...(appj.subpackages || appj.subPackages || []).map(s => s.pages.map(p => s.root.replace(/\/$/, '') + '/' + p)));
  const missing = pages.filter(p => ['.js', '.wxml', '.json'].some(ext => !fs.existsSync(path.join(MP, p + ext))));
  ok(!missing.length, 'app.json 里 ' + pages.length + ' 个页面，js/wxml/json 都在' + (missing.length ? '，缺：' + missing.join('、') : ''));
  const onDisk = fs.readdirSync(path.join(MP, 'pages')).filter(d => fs.existsSync(path.join(MP, 'pages', d, 'index.js'))).map(d => 'pages/' + d + '/index');
  const unreg = onDisk.filter(p => pages.indexOf(p) < 0);
  ok(pages.indexOf('pages/custstock/index') < 0 && !fs.existsSync(path.join(MP, 'pages/custstock')), 'custstock 页已撤（改单位寄存货），app.json 无残留' + (unreg.length ? '（另有未注册目录：' + unreg.join('、') + '，不在本条范围）' : ''));
  const R = require('../miniprogram/utils/role.js');
  const tabPaths = [];
  Object.keys(R.ROLE_TABS || {}).forEach(k => (R.ROLE_TABS[k] || []).forEach(t => tabPaths.push(t.path.replace(/^\//, ''))));
  ok(tabPaths.every(p => pages.indexOf(p) >= 0), '所有页签指向的页面都已注册');
  // 绑定方法：新增 / 这次动过的页面，wxml 里 bindtap/catchtap 等引用的方法在 Page 里都有
  const bad6 = [];
  for (const p of ['pages/unitstock/index', 'pages/customer/index', 'pages/register/index', 'pages/mine/index', 'pages/wxtask/index', 'pages/approve/index', 'pages/stock/index', 'pages/plan/index']) {
    const w = fs.readFileSync(path.join(MP, p + '.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    const j = require('./pagesrc').readPageSrc(path.join(MP, p + '.js'));   // 2026-09-24 C2：连带真正 require 的 logic.js（显式读，不拦截加载）
    const names = new Set();
    w.replace(/\b(?:bind|catch)(?::)?[a-z]+="([A-Za-z_$][\w$]*)"/g, (_, n) => names.add(n));
    names.forEach(n => { if (!new RegExp('(^|[\\s,{])' + n + '\\s*(\\(|:)', 'm').test(j)) bad6.push(p + ' → ' + n); });
  }
  ok(!bad6.length, 'wxml 绑定的方法在 js 里都有' + (bad6.length ? '，缺：' + bad6.join('、') : ''));

  console.log(bad ? ('\n❌ d151 有 ' + bad + ' 处不对') : '\n✅ d151 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
