// d145 · 单号查重防护（2026-09-21 重号 bug）
// 验证：nextCode 和 nextPlanCode 在发号后都有查重+跳号重试逻辑
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const api = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');

console.log('【d145】单号查重防护');

console.log('\n① nextCode 发号后查重');
ok(/nextCode 撞号/.test(api),
   'nextCode 包含撞号重试逻辑');
ok(/_.or\(\[\{ code: code \}, \{ ticketNo: code \}\]\)/.test(api),
   'nextCode 同时查 code 和 ticketNo 两栏');
ok(/单号连续 5 次撞号/.test(api),
   'nextCode 最多重试 5 次后报错');

console.log('\n② nextPlanCode 发号后查重');
ok(/nextPlanCode 撞号/.test(api),
   'nextPlanCode 包含撞号重试逻辑');
ok(/collection\(PLANS\)\.where\(\{ schemeCode: code \}\)/.test(api),
   'nextPlanCode 查 PLANS.schemeCode');
ok(/计划号连续 5 次撞号/.test(api),
   'nextPlanCode 最多重试 5 次后报错');

console.log('\n③ _nextCodeRaw 拆分');
ok(/async function _nextCodeRaw\(/.test(api),
   'counters/countWay 逻辑拆到 _nextCodeRaw');
ok(/const raw = await _nextCodeRaw\(/.test(api),
   'nextCode 调用 _nextCodeRaw 取原始号');

console.log('\n④ 自检 action');
ok(/async function actAuditDupCode\(/.test(api),
   'actAuditDupCode 函数存在');
ok(/case 'auditDupCode'/.test(api),
   'dispatch 里注册了 auditDupCode');
ok(/group1_dupCode.*group2_dupTicket/.test(api),
   '自检同时查 code 和 ticketNo 重复');
ok(/dupPlanCodes/.test(api),
   '自检也查 PLANS schemeCode 重复');
ok(/collection\(COUNTERS\)/.test(api) && /counters.*collection/.test(api),
   '自检报告 counters 集合状态');

console.log('\n⑤ 自检只读（不含任何写操作）');
const fn = api.match(/async function actAuditDupCode\(me\)\s*\{([\s\S]*?)\n\}\n/);
if (fn) {
  const body = fn[1];
  ok(!/\.update\(/.test(body), '自检函数体无 .update()');
  ok(!/\.add\(/.test(body), '自检函数体无 .add()');
  ok(!/\.remove\(/.test(body), '自检函数体无 .remove()');
  ok(!/\.set\(/.test(body), '自检函数体无 .set()');
} else {
  ok(false, '未能提取 actAuditDupCode 函数体');
}

console.log('\n⑥ 自检新增组（exports 孤儿 + 无 SJTH 号）');
ok(/group5_exportOrphans/.test(api),
   '自检返回 group5_exportOrphans');
ok(/group6_noPickupCode/.test(api),
   '自检返回 group6_noPickupCode');
ok(/collection\('exports'\)/.test(
    (api.match(/async function actAuditDupCode[\s\S]*?\nexports\.main/) || [''])[0]),
   '自检扫描 exports 集合');

console.log('\n⑦ counters 检测：collection 与 doc 分离');
ok(/collectionExists === false/.test(api),
   '_looksAbsent → collection: false（集合不存在正确识别）');
ok(/collectionExists.*true/.test(api) && /docExists/.test(api),
   '集合存在时逐 key 查 docExists');
ok(!/\.catch\(function \(\) \{ return null; \}\)/.test(
    (api.match(/async function actAuditDupCode[\s\S]*?\n\}\n/) || [''])[0]),
   '自检内 counters 查询不再吞异常');

console.log('\n⑧ settle 查重循环');
const settle = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'settle', 'index.js'), 'utf8');
ok(/settle nextCode 撞号/.test(settle),
   'settle nextCode 有查重重试');
ok(/settle nextNoticeNo 撞号/.test(settle),
   'settle nextNoticeNo 有查重重试');
ok(/跨函数/.test(settle),
   'settle 注释标明跨函数残余风险');

console.log('\n⑨ preset 占位符不会静默通过');
ok(/占位符/.test(api) && /自检结果/.test(api),
   'actFix 遇占位符 _id 时明确报错拒绝');
ok(/\/\^__\.\*__\$\//.test(api),
   'actFix 用正则拦截 __xxx__ 格式的占位符');

console.log('\n⑩ closeAll 漏闭环自检（group8）');
ok(/group8_closeAllLeak/.test(api),
   '自检返回 group8_closeAllLeak');
ok(/exportBy.*系统批量闭环/.test(api),
   '按 exportBy=系统批量闭环 签名筛选 closeAll 遗留');
ok(/orderExists/.test(api),
   'group8 报告 order 存在性（区分孤儿链接 vs 重复单）');

// ——— 以下是行为验证（真跑 actAuditDupCode）———
console.log('\n⑪ 行为验证：多车计划 planOrderCode 各取自己那车的号');
const { load: _load, S, as } = require('./load');
const apiFn = _load('cloudfunctions/api/index.js');
['users','orders','plans','counters','exports','oplog'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });

;(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-a', _openid: 'o-a', uid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true }
  ];
  S.orders = [
    { _id: 'ord-014', code: 'SJTH-202609-014', ticketNo: 'SJTH-202609-014', mode: 'out', date: '2026-09-10', truck: '晋L001', party: '客户A', voided: false, totalWeight: 10, totalPieces: 3, items: [{ spec: 'Φ16×12000', weight: 10, pieces: 3 }] },
    { _id: 'ord-015', code: 'SJTH-202609-015', ticketNo: 'SJTH-202609-015', mode: 'out', date: '2026-09-11', truck: '晋L002', party: '客户A', voided: false, totalWeight: 12, totalPieces: 4, items: [{ spec: 'Φ16×12000', weight: 12, pieces: 4 }] },
    { _id: 'ord-016', code: 'SJTH-202609-016', ticketNo: 'SJTH-202609-016', mode: 'out', date: '2026-09-12', truck: '晋L003', party: '客户A', voided: false, totalWeight: 15, totalPieces: 5, items: [{ spec: 'Φ16×12000', weight: 15, pieces: 5 }] }
  ];
  S.plans = [{
    _id: 'pl-009', schemeCode: 'JH-202609-009', status: 'approved', exported: true,
    customerName: '客户A', planDate: '2026-09-10', totalWeight: 37,
    code: 'SJTH-202609-014',
    codes: ['SJTH-202609-014', 'SJTH-202609-015', 'SJTH-202609-016'],
    orderId: 'ord-014',
    orderIds: ['ord-014', 'ord-015', 'ord-016'],
    rows: [{ spec: 'Φ16×12000', weight: 37, pieces: 12 }]
  }];
  S.counters = [];
  S.exports = [];
  S.oplog = [];

  as('o-a');
  var r = await apiFn.main({ action: 'auditDupCode' });
  ok(r.ok, '自检返回 ok');

  var d = r.data || {};
  var rows = d.allRows || [];
  var r014 = rows.find(function (x) { return x.id === 'ord-014'; });
  var r015 = rows.find(function (x) { return x.id === 'ord-015'; });
  var r016 = rows.find(function (x) { return x.id === 'ord-016'; });
  ok(r014 && r014.planOrderCode === 'SJTH-202609-014', 'ord-014 planOrderCode=014：' + (r014 && r014.planOrderCode));
  ok(r015 && r015.planOrderCode === 'SJTH-202609-015', 'ord-015 planOrderCode=015：' + (r015 && r015.planOrderCode));
  ok(r016 && r016.planOrderCode === 'SJTH-202609-016', 'ord-016 planOrderCode=016：' + (r016 && r016.planOrderCode));

  var g4 = d.group4_planOrderMismatch || [];
  var g4ids = g4.map(function (x) { return x.id; });
  ok(g4ids.indexOf('ord-014') < 0, 'g4 不误报 ord-014');
  ok(g4ids.indexOf('ord-015') < 0, 'g4 不误报 ord-015');
  ok(g4ids.indexOf('ord-016') < 0, 'g4 不误报 ord-016');

  console.log('\n⑫ 行为验证：RK/ZF counters 按天查');
  // beijingToday() 用的是 UTC+8，这里也用 UTC+8 构造 key
  var now = new Date(Date.now() + 8 * 3600000);
  var todayKey = 'RK-' + now.toISOString().slice(0, 10).replace(/-/g, '');
  S.counters = [
    { _id: todayKey, seq: 7 }
  ];
  as('o-a');
  var r2 = await apiFn.main({ action: 'auditDupCode' });
  var d2 = r2.data || {};
  var cs = d2.counters;
  ok(cs && cs.collection === true, 'counters 集合存在');
  var rkKey = (cs && cs.keys || []).find(function (k) { return /^RK-/.test(k.key); });
  ok(rkKey && rkKey.seq === 7, 'RK 按天查到 seq=7：' + (rkKey && rkKey.seq));
  ok(rkKey && rkKey.key.length === 11, 'RK key 长度 11（RK-YYYYMMDD）：' + (rkKey && rkKey.key));

  console.log('\n⑬ 行为验证：第 8 组放宽——孤儿计划各场景');
  // 清数据
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-a', _openid: 'o-a', uid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true }];
  S.counters = []; S.exports = []; S.oplog = [];
  var PARTY = '山西立昂钢铁有限公司';
  S.orders = [
    { _id: 'real007', code: 'SJTH-202609-007', ticketNo: 'SJTH-202609-007', mode: 'out', date: '2026-09-04',
      voided: false, party: PARTY, truck: '晋L65338', totalWeight: 37.439, totalPieces: 12,
      wbConfirmed: true, wxStatus: 'done', saleSettleStatus: 'settled',
      items: [{ spec: 'Φ16×12000', weight: 24.65, pieces: 10 }, { spec: 'Φ28×9000', weight: 2.565, pieces: 1 }, { spec: 'Φ20×9000', weight: 10.224, pieces: 4 }] },
    { _id: 'normal-flow', code: 'SJTH-202609-050', ticketNo: 'SJTH-202609-050', mode: 'out', date: '2026-09-20',
      voided: false, party: '另一客户', truck: '晋LA1111', totalWeight: 20, totalPieces: 5,
      wbConfirmed: false, wxStatus: '', saleSettleStatus: 'none',
      items: [{ spec: 'Φ16×12000', weight: 20, pieces: 5 }] }
  ];
  S.plans = [
    // (a) exportBy 不是系统批量闭环，orderId 指向不存在的单
    { _id: 'pl-manual', schemeCode: 'JH-202609-020', status: 'approved', exported: true, exportBy: '李杰',
      customerName: PARTY, planDate: '2026-09-04', totalWeight: 37.439,
      orderId: 'ghost-manual', code: 'SJTH-202609-007',
      rows: [{ spec: 'Φ16×12000', weight: 24.65, pieces: 10 }, { spec: 'Φ28×9000', weight: 2.565, pieces: 1 }, { spec: 'Φ20×9000', weight: 10.224, pieces: 4 }] },
    // (b) 两个字段都空的 approved 计划
    { _id: 'pl-nolink', schemeCode: 'JH-202609-021', status: 'approved', exported: false,
      customerName: PARTY, planDate: '2026-09-04', totalWeight: 37.439,
      orderId: '', code: '',
      rows: [{ spec: 'Φ16×12000', weight: 24.65, pieces: 10 }, { spec: 'Φ28×9000', weight: 2.565, pieces: 1 }, { spec: 'Φ20×9000', weight: 10.224, pieces: 4 }] },
    // (c) 正常在走流程的计划——挂着存在的单、不是系统批量闭环
    { _id: 'pl-normal', schemeCode: 'JH-202609-050', status: 'approved', exported: true, exportBy: '运维',
      customerName: '另一客户', planDate: '2026-09-20', totalWeight: 20,
      orderId: 'normal-flow', code: 'SJTH-202609-050',
      rows: [{ spec: 'Φ16×12000', weight: 20, pieces: 5 }] }
  ];
  as('o-a');
  var r3 = await apiFn.main({ action: 'auditDupCode' });
  var d3 = r3.data || {};
  var g8 = d3.group8_closeAllLeak || [];
  var g8plans = g8.map(function (x) { return x.planId; });
  ok(g8plans.indexOf('pl-manual') >= 0, 'exportBy=李杰 的孤儿计划进第 8 组');
  ok(g8plans.indexOf('pl-nolink') >= 0, '两字段都空的计划进第 8 组');
  ok(g8plans.indexOf('pl-normal') < 0, '正常在走流程的计划不进第 8 组');

  // 验证自动配对：pl-manual 和 pl-nolink 都能配上 real007
  var manualEntry = g8.find(function (x) { return x.planId === 'pl-manual'; });
  ok(manualEntry && manualEntry.relink && manualEntry.relink.status === 'auto', 'pl-manual 自动配对到 real007：' + (manualEntry && manualEntry.relink && manualEntry.relink.status));
  ok(manualEntry && manualEntry.relink && manualEntry.relink.targetId === 'real007', 'pl-manual 配对目标是 real007');

  console.log('\n' + (bad ? '❌ ' + bad + ' 项失败' : '✅ 全部通过'));
  process.exit(bad ? 1 : 0);
})();
