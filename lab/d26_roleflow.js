// d26 · 四个角色的实操主线：一键扫描 / 导入 / 导出 / 领导那条线
require('./clock_after_launch');   // 2026-09-17 封账线挪到 9-18：本演练的「当天结算后撤销」按上线后时间跑
//
// 2026-08-30 用户定的演练重点：「这几个角色在实际操作中会遇到的问题，
// 比如一键扫描，导入，导出，这几个是重点，还有领导会用到什么。都要考虑到。」
//
// 前面那些演练验的是单点逻辑（吨数算得对不对、日志记没记）。这一份验的是
// **一个人拿着手机，从头到尾能不能把自己的活干完**，以及**能不能干别人的活**。
// 拆岗最容易出的两种事故都在这儿：
//   一是入口被藏死，他该干的活没地方点（planexport 那条断链就是这么来的）；
//   二是入口留着但服务端拒，他填完一屏才被告知没权限（「死按钮」）。
//
// 扫描类（OCR）要连腾讯云，演练台跑不了真识别，所以这里验两件：
// 一是**这个角色调不调得动那个 action**（权限层），二是**解析函数喂真实版式对不对**（逻辑层）。
// 中间那段「拍照上传到云存储」只能真机验，最后一节列出来交代清楚。
const fs = require('fs'), path = require('path');
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
const apiFn = load('cloudfunctions/api/index.js');
const settleFn = load('cloudfunctions/settle/index.js');

['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock', 'oplogs']
  .forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  OK  ' : '  XX  ') + m); if (!c) FAIL++; };
const eq = (m, got, want) => ok(String(got) === String(want), m + '  得 ' + JSON.stringify(got) + ' / 期 ' + JSON.stringify(want));
const NAME = { keeper: '张库管', purchase: '李物采', sales: '王业务', boss: '马超', guest: '客户甲' };
function login(role) {
  const oid = 'lab-' + role;
  if (!S.users.some(u => u._openid === oid)) {
    S.users.push({ _id: 'u-' + oid, _openid: oid, name: NAME[role], role: role, status: 'active' });
  }
  sdk.__setOpenid(oid);
}
const find = id => S.orders.find(o => o._id === id);
// 只看权限层拦没拦：报错文案里带岗位字样的才算被权限拒
const denied = r => !r.ok && /物采|业务经理|库管|领导|负责人|岗位|业务岗|仅限|客户账号/.test(String(r.msg || ''));
const can = async (role, ev, label) => {
  login(role);
  const r = await apiFn.main(ev);
  ok(!denied(r), label + (r.ok ? '' : '（非权限原因：' + String(r.msg || '').slice(0, 26) + '）'));
  return r;
};
const cannot = async (role, ev, label) => {
  login(role);
  const r = await apiFn.main(ev);
  ok(denied(r), label + '  ' + (r.msg || '（居然放行了）'));
  return r;
};
// settle 云函数的动作（扫描、批量导入那一类）走它自己的 main
const canS = async (role, ev, label) => {
  login(role);
  const r = await settleFn.main(ev);
  const bad = !r.ok && /仅限/.test(String(r.msg || ''));
  ok(!bad, label + (r.ok ? '' : '（非权限原因：' + String(r.msg || '').slice(0, 26) + '）'));
  return r;
};
const cannotS = async (role, ev, label) => {
  login(role);
  const r = await settleFn.main(ev);
  ok(!r.ok && /仅限/.test(String(r.msg || '')), label + '  ' + (r.msg || '（居然放行了）'));
  return r;
};

// 照实物单排的假 OCR 结果（cells 带坐标，跟真识别返回的形状一样）
function cells(lines) {
  const out = [];
  lines.forEach((L, i) => L.split('|').forEach((seg, j) => {
    out.push({ text: seg.trim(), cx: 100 + j * 400, cy: 40 + i * 40, h: 20 });
  }));
  return out;
}

(async () => {
  console.log('\n【d26】四个角色的实操主线');

  console.log('\n======== 物采：对建龙那一头 ========');
  console.log('\n-- 一键扫描 --');
  await canS('purchase', { action: 'ocrPrice', fileID: 'x' }, '扫指导价');
  await cannotS('sales', { action: 'ocrPrice', fileID: 'x' }, '业务经理扫不了指导价：');
  await cannotS('keeper', { action: 'ocrPrice', fileID: 'x' }, '库管也扫不了：');
  await canS('purchase', { action: 'ocrMill', fileID: 'x' }, '扫建龙厂库存');
  await cannotS('sales', { action: 'ocrMill', fileID: 'x' }, '业务经理扫不了厂库存：');

  console.log('\n-- 导入 --');
  await canS('purchase', { action: 'shipParse', fileID: 'x' }, '解析建龙发货表');
  await cannotS('sales', { action: 'shipParse', fileID: 'x' }, '业务经理解析不了发货表：');
  await canS('purchase', { action: 'shipImport', rows: [] }, '一键导入发货表');
  await cannotS('keeper', { action: 'shipImport', rows: [] }, '库管导不了发货表：');
  await canS('purchase', { action: 'apply', fileID: 'x' }, '回填建龙结算单');
  await cannotS('sales', { action: 'apply', fileID: 'x' }, '业务经理回填不了建龙结算：');
  // parse 是解析的默认分支，返回里带全部采购单价金额，2026-08-30 之前漏在归岗表外
  await cannotS('sales', { action: 'parse', fileID: 'x' }, '业务经理解析不了建龙表（防拉走采购成本）：');
  await cannotS('keeper', { action: 'parse', fileID: 'x' }, '库管也不行：');
  await canS('purchase', { action: 'invoiceApply', fileID: 'x' }, '认领进项发票');
  await cannotS('sales', { action: 'invoiceApply', fileID: 'x' }, '业务经理认领不了进项票：');

  console.log('\n-- 录入 --');
  const PRICE = { action: 'savePrices', date: '2026-08-31', spread: 103,
    list: [{ diameter: 32, category: '螺纹钢', mill: 3175, net: 3550 },
           { diameter: 20, category: '螺纹钢', mill: 3175, net: 3550 }] };
  let r = await can('purchase', PRICE, '录指导价');
  ok(r.ok, '  落库成功');
  await cannot('sales', { action: 'savePrices', date: '2026-09-01', spread: 103,
    list: [{ diameter: 32, category: '螺纹钢', mill: 3175, net: 3550 }] }, '业务经理录不了指导价：');
  await can('purchase', { action: 'qPrices' }, '查指导价');
  await can('purchase', { action: 'qLastIn' }, '查最近入库（指导价页默认日期）');
  await cannot('sales', { action: 'qLastIn' }, '业务经理查不了：');

  console.log('\n======== 库管：实物那一环 ========');
  console.log('\n-- 登记与核实 --');
  r = await can('keeper', { action: 'addOrder', order: {
    mode: 'in', stockOwner: '', date: '2026-08-28', truck: '晋M60001', supplier: '山西建龙实业有限公司',
    grade: 'HRB400E', ticketNo: 'SFN20260828001',
    items: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 80, pieces: 32 }]
  } }, '登记入库单');   // 09-06 加库存，够主线 36 吨计划过库存闸
  const inId = r.data && r.data.id;
  await cannot('sales', { action: 'addOrder', order: {
    mode: 'in', date: '2026-08-28', truck: '晋M60002', supplier: '山西建龙实业有限公司',
    grade: 'HRB400E', items: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 30 }]
  } }, '业务经理登记不了入库：');
  r = await can('keeper', { action: 'verifyOrder', id: inId, photo: 'cloud://p.jpg' }, '核实到货');
  ok(r.ok, '  核实成功');
  await cannot('purchase', { action: 'verifyOrder', id: inId, photo: 'cloud://p.jpg' }, '物采核实不了到货：');

  console.log('\n-- 扫盖章出库单（库管专属，别人代不了）--');
  await cannotS('sales', { action: 'ocrOutBill', fileID: 'x' }, '业务经理扫不了出库单：');
  await cannotS('purchase', { action: 'ocrOutBill', fileID: 'x' }, '物采也扫不了：');
  await canS('keeper', { action: 'ocrOutBill', fileID: 'x' }, '库管能扫');
  const bNew = settleFn.__parseOutBillImage(cells([
    '山晋国际·闻喜库出库明细',
    '发货单位：西安五创万鑫供应链管理有限公司|单据编号：SJTH-202608-002',
    '收货单位：山西省运城市闻喜县|发货时间：2026-8-27',
    '产品名称|规格|件数|重量（吨）|车号：晋M06865D',
    '螺纹钢|Φ32*12000|15|37.485',
    '合计|15|37.485'
  ]));
  eq('新版式：单号', bNew.billNo, 'SJTH-202608-002');
  eq('新版式：吨数', bNew.rows[0].weight, 37.485);
  const bOld = settleFn.__parseOutBillImage(cells([
    '山晋国际·闻喜库出库明细',
    '发货单位：山晋国际贸易（海南）有限公司|单据编号：CK20260826-001',
    '收货单位：西安五创万鑫供应链管理有限公司|发货时间：2026-08-26|车号：晋M05377D',
    '产品名称|规格|件数|重量（吨）',
    '螺纹钢|HRB400E/Φ28/12|8|19.472',
    '螺纹钢|HRB400E/Φ32/12|7|17.493',
    '合计|15|36.965'
  ]));
  eq('旧版式：单号（库房那本连打纸）', bOld.billNo, 'CK20260826-001');
  eq('旧版式：米制定尺换成毫米', bOld.rows[0].spec, 'Φ28×12000');
  eq('旧版式：两行都认出来', bOld.rows.length, 2);
  ok(bOld.sumOk, '旧版式：合计 36.965 自校验通过（跟大表、跟原件都一致）');

  console.log('\n======== 业务经理：对客户那一头 ========');
  console.log('\n-- 扫描与导入 --');
  await canS('sales', { action: 'planParse', fileID: 'x' }, '解析客户计划单');
  await cannotS('purchase', { action: 'planParse', fileID: 'x' }, '物采解析不了计划单：');
  await canS('sales', { action: 'outParse', fileID: 'x' }, '解析出库清单');
  // 2026-09-27 第 74 条（审核 5dv ①）：导入出库清单 outImport 已下线，谁调都回「这个功能已停用」（岗位闸之前）
  for (const who of ['sales', 'purchase']) { login(who); const r0 = await settleFn.main({ action: 'outImport', rows: [] }); ok(!r0.ok && r0.msg === '这个功能已停用', who + ' 调导入出库清单：已停用  ' + (r0.msg || '（居然放行了）')); }
  await canS('sales', { action: 'ocrSaleQuote', fileID: 'x' }, '扫定价单');
  await cannotS('purchase', { action: 'ocrSaleQuote', fileID: 'x' }, '物采扫不了定价单：');
  await canS('sales', { action: 'ocrSaleInvoice', fileID: 'x' }, '扫销项发票');
  await cannotS('keeper', { action: 'ocrSaleInvoice', fileID: 'x' }, '库管扫不了销项票：');

  console.log('\n-- 主线：客户下计划 → 领导批 → 库管导单传凭证 → 业务经理开单 --');
  login('sales');
  r = await apiFn.main({ action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'SH-FLOW-1', delivery: 'self',
    customerName: '西安五创万鑫供应链管理有限公司',
    rows: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 36, quotePrice: 3400 }] });
  ok(r.ok, '① 业务经理提计划：' + (r.msg || ''));
  const pid = r.data.id;
  await cannot('purchase', { action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'SH-X', delivery: 'self',
    customerName: '西安五创万鑫供应链管理有限公司',
    rows: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 36 }] }, '  物采提不了计划：');

  login('boss');
  r = await apiFn.main({ action: 'reviewPlan', id: pid, pass: true, note: '按报价走' });
  ok(r.ok, '② 领导批准，生成提货单 ' + (r.data && r.data.code));
  const oid = r.data.orderId;

  await cannot('sales', { action: 'markPlanExported', id: pid,
    rows: [{ truck: '晋M06865D', driver: '张仁贵', driverPhone: '13850000005' }] },
    '  业务经理导不了提货申请单：');
  r = await can('keeper', { action: 'markPlanExported', id: pid,
    rows: [{ truck: '晋M06865D', driver: '张仁贵', driverPhone: '13850000005' }] },
    '③ 库管导提货申请单发库房');
  ok(r.ok, '  导出成功');

  // 关键：导完提货单之后，库管还得能传盖章单（这条链断过一次）
  r = await can('keeper', { action: 'uploadWarehouseBill', id: oid, files: ['cloud://wb.jpg'],
    billNo: 'SJTH-202608-002', shipDate: '2026-08-27', truck: '晋M06865D',
    ocr: [{ spec: 'Φ32×12000', pieces: 15, weight: 37.485 }],
    rows: [{ spec: 'Φ32×12000', pieces: 15, weight: 37.485 }] }, '④ 库管传库房盖章出库单');
  ok(r.ok, '  实发 37.485 已核定（计划是 36）');
  eq('  出库单吨数按盖章单订正', find(oid).totalWeight, 37.485);

  await can('keeper', { action: 'keeperConfirmBill', id: oid }, '库管确认出库单');   // 09-06 库管确认闸
  r = await can('sales', { action: 'issueSaleBill', id: oid,
    rows: [{ spec: 'Φ32×12000', weight: 36, price: 3400 }] }, '⑤ 业务经理开销售结算单');
  ok(r.ok, '  单号 ' + (r.data && r.data.saleNo));
  eq('  吨数听盖章单的，不听业务经理填的 36', r.data.totalWeight, 37.485);
  eq('  单据置已结算', find(oid).saleSettleStatus, 'settled');

  console.log('\n-- 这一单经了谁的手（留痕）--');
  const pl = S.plans.find(p => p._id === pid);
  const line = (pl.logs || []).map(x => x.act).join(' > ');
  eq('计划时间线五步齐', line,
     '提交需用计划 > 批准计划 > 导出提货申请单发库房 > 上传库房出库单 > 库管确认出库单 > 开销售结算单');
  const who = (pl.logs || []).map(x => x.by + '(' + x.byRole + ')').join(' > ');
  console.log('    ' + who);
  ok(/王业务\(sales\)/.test(who) && /马超\(boss\)/.test(who) && /张库管\(keeper\)/.test(who),
     '四个人各签各的那一笔');

  console.log('\n======== 领导：审批、看数、兜底 ========');
  console.log('\n-- 他要用的 --');
  // 看板走 qBoot 一次取齐（2026-08-30 查卡顿时改的：原来并发四次，
  // 一次往返热实例两三百毫秒、冷启动一到三秒，四次里赶上一次冷启动整页就卡住）
  // 只验权限层：qBoot 里的看板聚合走 aggregate()，演练台的桩没实现，跑不到底。
  // 「一次带回四样」这件事由前端那头的 probe_calls.js 验（看板 1 次调用）。
  await can('boss', { action: 'qBoot', start: '2026-08-01', end: '2026-08-31' }, '看板（一次取齐）');
  await can('boss', { action: 'qStock', start: '2026-08-01', end: '2026-08-31' }, '看板聚合（单独调也还在）');
  await can('boss', { action: 'qFlow', start: '2026-08-01', end: '2026-08-31', page: 0 }, '流水（看全部，不分进出）');
  await can('boss', { action: 'qTrace', start: '2026-08-01', end: '2026-08-31' }, '经营报告的人员维度');
  await can('boss', { action: 'qPlans', status: 'pending' }, '待审批的计划');
  await can('boss', { action: 'qPendingReq', id: oid }, '待审批的改单申请');
  await can('boss', { action: 'setFundLimit', fundLimit: 5000000 }, '改预付额度');
  // 马超 2026-09-11：9-11 之前结算的锁死；这张是演练当场结算的（9-11 之后），领导可以撤
  { login('boss');
    const rb = await apiFn.main({ action: 'unsettleSale', id: oid });
    ok(rb.ok, '领导能撤 9-11 之后结算的销售结算  ' + (rb.msg || ''));
    eq('  撤销后状态复位', find(oid).saleSettleStatus, 'none'); }

  console.log('\n-- 他不下场干活 --');
  await cannot('boss', PRICE, '领导录不了指导价：');
  await cannot('boss', { action: 'addOrder', order: {
    mode: 'out', date: '2026-08-28', truck: '晋M70001', party: '西安五创万鑫供应链管理有限公司',
    channel: 'external', grade: 'HRB400E',
    items: [{ cat: '螺纹钢', spec: 'Φ32×12000', grade: 'HRB400E', weight: 30, salePrice: 3400 }]
  } }, '领导建不了单：');
  await cannot('boss', { action: 'uploadWarehouseBill', id: oid, files: ['cloud://x.jpg'],
    rows: [{ spec: 'Φ32×12000', weight: 30 }] }, '领导传不了盖章出库单：');

  console.log('\n-- 业务岗碰不了领导的事 --');
  await cannot('sales', { action: 'setFundLimit', fundLimit: 9000000 }, '业务经理改不了预付额度：');
  await cannot('keeper', { action: 'setFundLimit', fundLimit: 9000000 }, '库管也改不了：');
  await cannot('sales', { action: 'reviewPlan', id: pid, pass: true }, '业务经理批不了计划：');
  // 写死闭环后拒绝理由是「已闭环」而非岗位字样，不走 cannot 的权限判定，只验被拒
  { login('keeper');
    const rk = await apiFn.main({ action: 'unsettleSale', id: oid });
    ok(!rk.ok, '库管撤不了销售结算：  ' + (rk.msg || '（居然放行了）')); }

  console.log('\n======== 客户：只看现货 ========');
  await cannot('guest', { action: 'qFlow', start: '2026-08-01', end: '2026-08-31', page: 0 }, '客户看不到流水：');
  await cannot('guest', { action: 'qTrace', start: '2026-08-01', end: '2026-08-31' }, '客户看不到人员统计：');
  // 09-05 客户可自助提计划、09-06 须先绑公司全称：没绑公司 → 被公司闸拦（不是权限拒）
  login('guest');
  // 2026-09-23 待办 0.3：load.js 会给没写 company 的客户补默认公司，这里显式写空，才是「没绑公司」
  S.users.filter(u => u.role === 'guest').forEach(u => { u.company = ''; u.companyKey = ''; });
  { const rg = await apiFn.main({ action: 'submitPlan', salesManager: '演练经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'SH-G', delivery: 'self',
      customerName: 'x', rows: [{ cat: '螺纹钢', spec: 'Φ32×12000', weight: 10 }] });
    ok(!rg.ok && /公司全称/.test(rg.msg || ''), '客户没绑公司全称，自助提计划先被拦：' + (rg.msg || '')); }

  console.log('\n======== 导出：谁能导什么（口径备忘）========');
  const EXPORTS = [
    ['inbill 入库单', '物采'], ['arrival 到货通知单', '物采'], ['settle 采购结算表', '物采'],
    ['pickup 提货申请单', '库管'], ['outbill 出库单', '库管 + 业务经理'],
    ['salebill 销售结算单', '业务经理'],
    ['ledger 库存台账', '三个岗 + 领导'], ['report 经营报告', '三个岗 + 领导'],
    ['flow 出入库流水表', '按角色裁进出']
  ];
  EXPORTS.forEach(function (x) { console.log('    ' + (x[0] + '                      ').slice(0, 22) + '-> ' + x[1]); });
  ok(true, '导出口径已列（每张表跟大表的核对在 recon_tables.py 里，不在这儿）');

  console.log('\n======== 这份演练验不到的（只能真机看）========');
  console.log('    . 拍照 -> 上传云存储 -> 腾讯云识别 这一段（要真密钥、真图片）');
  console.log('    . canvas 画销售结算单 PDF、openDocument 打开导出的表');
  console.log('    . 页面渲染：按钮位置、灰态、弹窗文案');
  console.log('    . 订阅消息推送（审批通知）');

  console.log(FAIL ? '\nd26 不通过：' + FAIL + ' 项' : '\nd26 通过');
  process.exit(FAIL ? 1 : 0);
})();
