// 0.7 落地复核：老账号补资料提醒（R4/R5/R8/R10/R11）+ 客户「我的存货」入口（S2-S6）—— 2026-09-23
//   cd docs/ui-preview/rt && node render2.js ../20260923-复核-补资料与存货入口.html ./flow61-复核-补资料与存货入口.js
// 提示条文案、副行文案不手写：直接调真代码 utils/orgask.js bar() 与 customer/index.js mineLine() 算出来。
const fs = require('fs'), path = require('path'), Module = require('module');
const MP = path.join(__dirname, '../../../miniprogram/');
// —— 真 bar()：桩掉 api/go（只用纯函数部分）
const _load = Module._load;
Module._load = function (r) { if (/\/api\.js$/.test(r)) return { call() {}, modal() {}, alert() {} }; if (/\/go\.js$/.test(r)) return { go() {} }; return _load.apply(this, arguments); };
const O = require(MP + 'utils/orgask.js');
Module._load = _load;
// —— 真 mineLine()：从页面源码截出纯函数段
const src = fs.readFileSync(MP + 'pages/customer/index.js', 'utf8');
const mineLine = new Function(src.slice(src.indexOf('const CS_WAIT'), src.indexOf('Page({')) + ';return mineLine;')();
const { ORG_UNITS, ORG_MSG, INTERNAL_COMPANY } = require(MP + 'utils/orgunits.js');

const D1 = require('./data.js'), D2 = require('./data2.js');
const IN = { role: 'keeper', needsOrgProfile: true }, GU = { role: 'guest', needsOrgProfile: true };
const REQ_IN = { req: { _id: 'r1', type: 'org', diffs: [{ label: '公司全称', from: INTERNAL_COMPANY, to: INTERNAL_COMPANY }, { label: '所属单位', from: '未填写', to: '资源供应部' }] } };
const REQ_IN2 = { req: { _id: 'r1', type: 'org', diffs: [{ label: '公司全称', from: '未填写', to: INTERNAL_COMPANY }, { label: '所属单位', from: '未填写', to: '资源供应部' }] } };
const REQ_GU = { req: { _id: 'r2', type: 'org', diffs: [{ label: '公司全称', from: '未填写', to: '运城中铁建设有限公司' }] } };
const REJ = { req: null, rejected: { _id: 'j1', reviewNote: '单位选错了，你在资源供应部' } };
const REJ_GU = { req: null, rejected: { _id: 'j2', reviewNote: '公司名要和营业执照一致' } };

// ── 我的（库管）
const mineBase = Object.assign({}, D1.keeper.mine.data, { tdMine: [], tdOthers: [], tdTotal: 0, ustat: '', canCustStock: true, canSfc: true });
const mine = (bar, cap) => ({ nav: '我的', data: Object.assign({}, mineBase, { profReq: bar }) });

// ── 现货（客户）
const BAL = { 'Φ12×9米': { weight: 20.5 }, 'Φ16×12米': { weight: 16 } };
const JOBS = {
  rej:  { jobs: [{ status: 'rejected', currentRole: 'guest', code: 'RK-0921-001' }, { status: 'keeper_export', code: 'RK-0923-002' }], balance: BAL },
  one:  { jobs: [{ status: 'keeper_export', code: 'RK-0923-002' }, { status: 'completed', code: 'RK-0901-001' }], balance: BAL },
  two:  { jobs: [{ status: 'pending_approval', code: 'RK-0923-003' }, { status: 'wenxi_pending', code: 'CK-0922-001' }], balance: BAL },
  bal:  { jobs: [{ status: 'completed', code: 'RK-0901-001' }], balance: BAL },
  none: { jobs: [], balance: {} },
};
const cust = (bar, jk, sc) => { const m = jk === 'fail' ? { text: '寄存在库的货，可申请入库、出库', dot: false } : mineLine(JOBS[jk]);
  return { nav: '现货一览', scroll: sc || 0, data: Object.assign({}, D2.lib2.customer, { profReq: bar, mineText: m.text, mineDot: m.dot }) }; };
const SC = 560;

// ── 注册页
const ROLES = [
  { key: 'keeper', name: '库管', desc: '核实到货、登记入库、导提货单、上传库房出库单' },
  { key: 'purchase', name: '物采', desc: '对建龙：提货申请、指导价、结算与进项票' },
  { key: 'sales', name: '业务经理', desc: '对客户：计划单、出库直发、报价、销售结算与销项票' },
  { key: 'boss', name: '领导', desc: '审批业务、查看经营信息与审批记录' },
  { key: 'guest', name: '客户', desc: '只看各规格现货结存，不涉及金额、流水与单据' }];
const rbase = { gx: 0, gy: 0, loading: false, netErr: false, lastReject: '', subOn: false, editMode: false, orgMode: false,
  roleName: '', nameChanged: false, reason: '', name: '', phone: '', phoneVerified: false, needPhone: false, company: '',
  internalCompany: INTERNAL_COMPANY, orgMsg: ORG_MSG, orgUnit: '', orgIndex: 0, orgUnits: ORG_UNITS, role: '', internalPick: false,
  roles: ROLES, saving: false, first: false, agreed: false, ferr: {}, profReq: null, me: null, internalRole: false };
const meK = { status: 'active', role: 'keeper', name: '马超', needsOrgProfile: true, orgProfileBlocked: false };
const meG = { status: 'active', role: 'guest', name: '李明', needsOrgProfile: true, orgProfileBlocked: false };
const reg = (o, nav, sc) => ({ nav: nav || '账号资料', back: true, scroll: sc || 0, data: Object.assign({}, rbase, o) });
const edK = { editMode: true, me: meK, name: '马超', phone: '138****5678', phoneVerified: true, company: INTERNAL_COMPANY, role: 'keeper', roleName: '库管', internalRole: true };
const edG = { editMode: true, me: meG, name: '李明', phone: '139****1234', phoneVerified: true, company: '', role: 'guest', roleName: '客户' };

// ── 客户存货页（二级页）
const cs = { nav: '客户存货', back: true, data: { role: 'guest', loading: false, focusCode: '', direction: 'in', truck: '', driver: '', driverPhone: '', saving: false,
  rows: [{ spec: '', pieces: '', weight: '' }],
  balance: [{ spec: 'Φ12×9米', weight: '20.500', pieces: 60 }, { spec: 'Φ16×12米', weight: '16.000', pieces: 40 }],
  jobs: [{ _id: 'a', code: 'RK-0923-002', statusText: '待库管导出通知单', status: 'keeper_export', coLabel: '运城中铁建设有限公司', dirText: '入库', truck: '晋M12345', totalWeight: '32.000', nextNode: '库管导出通知单' },
         { _id: 'b', code: 'RK-0921-001', statusText: '已驳回', status: 'rejected', coLabel: '运城中铁建设有限公司', dirText: '入库', truck: '晋M66666', totalWeight: '18.000', nextNode: '客户修改后重提' }] } };

module.exports = {
  title: '0.7 复核 · 补资料提醒 + 我的存货入口',
  intro: '<div class="x-intro"><h1>0.7 落地复核：老账号补资料提醒（R4/R5/R8/R10/R11）＋ 客户「我的存货」入口（S2–S6）</h1>'
    + '<p>提示条文案与存货卡副行都由真代码（utils/orgask.js <code>bar()</code>、customer/index.js <code>mineLine()</code>）算出，不手写。弹窗（wx.showModal）画不出，已在 node 里跑真 <code>maybeAsk()</code> 核文案与 3 天限频。</p></div>',
  rows: [
    ['① 我的（库管）· 用户卡下提示条', '四态互斥 + 改姓名那条', 'keeper', [
      ['mine', '① 没补：去补全 ›'], ['mine#p', '② 等审批：撤回（无 ›）'], ['mine#p2', '②′ 老账号公司名为空时的等审批'],
      ['mine#r', '③ 被驳回：重新填 ›'], ['mine#ok', '④ 已通过：不显示'], ['mine#n', '改姓名那条（原样保留）']]],
    ['② 现货（客户）· 页顶提示条', '四态', 'guest', [
      ['customer', '① 没补'], ['customer#p', '② 等审批'], ['customer#r', '③ 被驳回'], ['customer#ok', '④ 已通过：不显示']]],
    ['③ 现货（客户）· 「我的存货」卡五档 + 取数失败', '滚到绿卡下方', 'guest', [
      ['customer#m1', '驳回（琥珀点）'], ['customer#m2', '1 张在办：单号 等谁'], ['customer#m3', '≥2 张在办'],
      ['customer#m4', '只有存货'], ['customer#m5', '什么都没有'], ['customer#m6', '取数失败（不许 0 吨）']]],
    ['④ 注册页（账号资料 / 补资料）', 'R8 / R10 / 裁定置灰', 'x', [
      ['register', 'R10 内部岗编辑态：所属单位行'], ['register#e2', 'R10 所属单位未选'], ['register#g', '客户编辑态：不加所属单位'],
      ['register#o1', 'org 模式·内部·在等批：R8 撤回'], ['register#o2', 'org 模式·客户·在等批'], ['register#o3', 'org 模式·内部·未选单位'],
      ['register#n1', '首次注册·内部·未选单位（置灰+常显）'], ['register#n2', '首次注册·内部·已选单位']]],
    ['⑤ 客户存货页（二级页）', '无页签条、底部安全区', 'x', [['custstock', '客户进来'], ['custstock#b', '滚到底']]],
  ],
  keeper: { todo: 0,
    mine: mine(O.bar(IN, { req: null })), 'mine#p': mine(O.bar(IN, REQ_IN)), 'mine#p2': mine(O.bar(IN, REQ_IN2)),
    'mine#r': mine(O.bar(IN, REJ)), 'mine#ok': mine(O.bar({ role: 'keeper', needsOrgProfile: false }, { req: null })),
    'mine#n': mine(O.bar({ role: 'keeper', needsOrgProfile: false }, { req: { _id: 'n', type: '', diffs: [{ label: '姓名', from: '马超', to: '马朝' }] } })) },
  guest: { todo: 0,
    customer: cust(O.bar(GU, { req: null }), 'bal'), 'customer#p': cust(O.bar(GU, REQ_GU), 'bal'), 'customer#r': cust(O.bar(GU, REJ_GU), 'bal'),
    'customer#ok': cust(null, 'bal'),
    'customer#m1': cust(null, 'rej', SC), 'customer#m2': cust(null, 'one', SC), 'customer#m3': cust(null, 'two', SC),
    'customer#m4': cust(null, 'bal', SC), 'customer#m5': cust(null, 'none', SC), 'customer#m6': cust(null, 'fail', SC) },
  x: { todo: 0,
    register: reg(Object.assign({}, edK, { orgUnit: '资源供应部' })),
    'register#e2': reg(Object.assign({}, edK, { orgUnit: '' })),
    'register#g': reg(Object.assign({}, edG, { company: '运城中铁建设有限公司' })),
    'register#o1': reg(Object.assign({}, edK, { orgMode: true, orgUnit: '资源供应部', orgIndex: ORG_UNITS.indexOf('资源供应部'), profReq: { _id: 'r1', type: 'org' } })),
    'register#o2': reg(Object.assign({}, edG, { orgMode: true, company: '运城中铁建设有限公司', profReq: { _id: 'r2', type: 'org' } })),
    'register#o3': reg(Object.assign({}, edK, { orgMode: true, orgUnit: '' })),
    'register#n1': reg({ role: 'keeper', internalPick: true, agreed: true, name: '马超', phone: '138****5678', phoneVerified: true }, '注册', 420),
    'register#n2': reg({ role: 'keeper', internalPick: true, agreed: true, name: '马超', phone: '138****5678', phoneVerified: true, orgUnit: '资源供应部' }, '注册', 420),
    custstock: cs, 'custstock#b': Object.assign({}, cs, { scroll: 900 }) },
};
