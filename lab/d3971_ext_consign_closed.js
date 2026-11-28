// d3971 · 2026-10-30 用户令「外部寄存货先关闭」：EXT_CONSIGN_OPEN 没设＝关
// 关着时：外部寄存二十一个接口全拒；货源下拉不出外部货主、内部单位照旧在；外部账号提寄存计划拒；外部领导审批拒；
//         settle 导入外部货主拒；「我的」页两个入口常量为 false。开着时同一套数据能走通（证明拒是开关造成的）。
// 反证：开关去掉（roster 不判开关、包装不判开关、settle 不判开关、前端常量改 true），对应断言必须变红
process.env.EXT_CONSIGN_OPEN = '0';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const ROOT = path.join(__dirname, '..');
const H = '物资贸易总部', X1 = '外部甲货栈', SPEC = 'Φ20×12000';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
let LIST_OPEN = null, LIST_CLOSED = null;
let seq = 0; const rid = () => 'rq-d3971-' + String(++seq).padStart(8, '0');
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('b', 'boss', { name: '总领导', orgUnit: '公司领导' }), U('sh', 'sales', { name: 'H业务', orgUnit: H }),
    U('ge', 'guest', { name: '外部甲', company: '外部甲货栈有限公司', companyKey: 'kE1', extConsignor: 'ext1', extRole: 'sales' }),
    U('gb', 'guest', { name: '外部甲领导', company: '外部甲货栈有限公司', companyKey: 'kE1', extConsignor: 'ext1', extRole: 'boss' })];
  S.ext_consignors = [{ _id: 'ext1', name: X1, short: '甲', hostUnit: H, status: 'active', rates: [{ from: '2026-09-01', fen: 50 }], rev: 1, logs: [] }];
  S.ext_fee_bills = [{ _id: 'efb_ext1_202609_v1', consignorId: 'ext1', name: X1, hostUnit: H, month: '2026-09', status: 'issued', tonDays: 1, amountFen: 100, noRateDays: 0, rev: 2, days: [], rates: [], logs: [] }];
  S.orders = [{ _id: 'in-x1', code: 'RK-x1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: 10, pieces: 0 }], totalWeight: 10, stockOwner: X1, orgUnit: H, stockHost: H }];
  S.plans = [{ _id: 'pl-x1', code: 'JH-x1', status: 'pending_ext', stockOwner: X1, stockHost: H, orgUnit: H, rows: [{ spec: SPEC, weight: 1 }] }];
  S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = []; S.notices = []; S.switches = [];
}
const ACTS = ['qExtConsignors', 'qExtFeeBills', 'qExtFeeBill', 'qExtFeePreview', 'qExtFeeDue', 'qExtBindable', 'qExtBound', 'qExtMine', 'qExtFlows', 'qExtBills', 'qExtBill',
  'saveExtConsignor', 'setExtFeeRate', 'qExtPlans', 'extApprovePlan', 'extRejectPlan', 'bindExtUser', 'genExtFeeBill', 'issueExtFeeBill', 'markExtFeePaid', 'voidExtFeeBill'];
const ARGS = { qExtFeeBill: { id: 'efb_ext1_202609_v1' }, qExtBill: { id: 'efb_ext1_202609_v1' }, saveExtConsignor: { name: '新货栈', hostUnit: H }, setExtFeeRate: { id: 'ext1', from: '2026-10-01', yuan: 1, rev: 1 },
  bindExtUser: { userId: 'u-ge', consignorId: 'ext1', extRole: 'sales' }, genExtFeeBill: { consignorId: 'ext1', month: '2026-09' }, issueExtFeeBill: { id: 'efb_ext1_202609_v1', rev: 2 },
  markExtFeePaid: { id: 'efb_ext1_202609_v1', rev: 2 }, voidExtFeeBill: { id: 'efb_ext1_202609_v1', rev: 2, reason: '演练' }, extApprovePlan: { planId: 'pl-x1' }, extRejectPlan: { planId: 'pl-x1', reason: '演练' },
  qExtFeePreview: { consignorId: 'ext1', month: '2026-09' } };
const WHO = { qExtMine: 'o-ge', qExtFlows: 'o-ge', qExtBills: 'o-ge', qExtBill: 'o-ge', qExtPlans: 'o-gb', extApprovePlan: 'o-gb', extRejectPlan: 'o-gb' };

async function run(open) {
  process.env.EXT_CONSIGN_OPEN = open ? '1' : '0';
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  const api = load('cloudfunctions/api/index.js');
  let okCnt = 0;
  for (const a of ACTS) {
    reset(); as(WHO[a] || 'o-a');
    const r = await api.main(Object.assign({ action: a, reqId: rid() }, ARGS[a] || {}));
    if (r && r.ok) okCnt++;
    if (!open) ok(!r.ok && r.msg === '无权限或不存在', '关 · ' + a + ' 拒（' + (r.msg || 'ok') + '）');
  }
  if (open) ok(okCnt >= 10, '开 · 外部接口至少十个能走通（' + okCnt + '）——证明拒是开关造成的');
  reset(); as('o-b');
  const s = await api.main({ action: 'qPlanSuggest' });
  const owners = (s.ok && s.data && (s.data.stockOwners || s.data.owners)) || [];
  const hasExt = owners.some(o => o && (o.kind === 'ext' || o.name === X1));
  const nonExt = owners.filter(o => o && o.kind !== 'ext' && o.name !== X1).map(o => o.label).join('、');
  if (open) LIST_OPEN = nonExt; else LIST_CLOSED = nonExt;
  ok(open ? hasExt : (!hasExt && owners.length > 0 && owners[0].kind === 'self'), (open ? '开' : '关') + ' · 货源下拉外部货主' + (open ? '在' : '不在') + '，自营在首位（' + owners.map(o => o.label).join('、') + '）');
  reset(); as('o-ge');
  const p = await api.main({ action: 'submitPlan', consign: true, salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', deliveryDate: '2026-11-02',
    driverName: '司机', driverPhone: '13800000000', truckNo: '晋A21234', rows: [{ cat: '螺纹钢', spec: SPEC, weight: 1, quotePrice: 3300 }], reqId: rid() });
  if (!open) ok(!p.ok, '关 · 外部账号提寄存计划拒（' + (p.msg || 'ok') + '）');
  // settle 导入：关着时外部全称落到内部单位校验被拒
  const src = fs.readFileSync(path.join(ROOT, 'cloudfunctions/settle/index.js'), 'utf8');
  ok(/process\.env\.EXT_CONSIGN_OPEN === '1' \? await db\.collection\('ext_consignors'\)/.test(src), 'settle 导入认外部名册前先判开关');
  return res;
}

(async () => {
  let bad = 0;
  const show = rs => rs.forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  show(await run(false));
  show(await run(true));
  const same = LIST_OPEN !== null && LIST_OPEN === LIST_CLOSED;
  console.log((same ? '  ✅ ' : '  ❌ ') + '开关只拿掉外部货主，自营和内部单位开关前后一模一样（' + LIST_CLOSED + '）'); if (!same) bad++;
  const mine = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/mine/index.js'), 'utf8');
  // 问1184-03：「我的」页外部寄存、我的寄存入口随寄存货页面（pages/ext）一并删除；原断言「入口挂在 EXT_CONSIGN_OPEN = false 上」改钉「页面里没有这些入口、开关常量」（更严：连挂着也不许有）
  const c1 = !/EXT_CONSIGN_OPEN/.test(mine), c2 = !/canExtAdmin/.test(mine), c3 = !/canExtMine/.test(mine) && !fs.existsSync(path.join(ROOT, 'miniprogram/pages/ext'));
  console.log((c1 && c2 && c3 ? '  ✅ ' : '  ❌ ') + '「我的」页没有外部寄存、我的寄存入口，也没有 EXT_CONSIGN_OPEN 常量（pages/ext 已删）'); if (!(c1 && c2 && c3)) bad++;
  const ec = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/extconsign.js'), 'utf8');
  const c4 = /function extOpen\(\) \{ return process\.env\.EXT_CONSIGN_OPEN === '1'; \}/.test(ec) && /if \(!extOpen\(\)\) return \[\];/.test(ec);
  console.log((c4 ? '  ✅ ' : '  ❌ ') + '开关只认 \'1\'，没设＝关；关着名册当空'); if (!c4) bad++;
  console.log(bad ? '❌ d3971 有 ' + bad + ' 处不对' : '✅ d3971 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d3971 跑崩'); process.exit(1); });
