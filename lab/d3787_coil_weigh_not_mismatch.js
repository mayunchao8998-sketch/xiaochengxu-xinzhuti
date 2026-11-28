// d3787 · 2026-10-25 问140：盘螺只差吨数不算「与计划不符」。用户原话：「闻喜库明明填的数字是对的，为什么你的显示还是错误？盘螺入库和出库，允许有误差」
// 读取侧统一判定 shared/wbmismatch.js（闻喜库上传那一段冻结不动，仍会存 mismatch:true）：
//   ① 纯函数：盘螺行不比；螺纹按件规格件数差照旧算
//   ② 客户存货：盘螺仅吨差→单据详情／列表／状态旗标不标不一致，库管确认不弹说明、不知会领导；螺纹件数差照旧
//   ③ 出库单：库管确认盘螺吨差超 0.5 吨不再提「比计划多拉／少拉」；螺纹吨差照旧
//   ④ 提货清单凭证状态
// 反证：去掉新判定（读取侧还原成原样），对应断言必须变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const WBM = require('../shared/wbmismatch.js');
const WBM_API = require('../cloudfunctions/api/wbmismatch.js');
const WBM_MAIL = require('../cloudfunctions/dailyExportMail/wbmismatch.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const FILES = { bill: ['cloud://b'], stamp: ['cloud://s'], head: ['cloud://h'], tail: ['cloud://t'] };
const COIL = '盘螺Φ6', REB = 'Φ16×9000';
const USERS = () => [
  { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
  { _id: 'w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: 'A', companyKey: 'A', companyRole: 'owner' }];
const job = (id, rows) => ({ _id: id, code: 'KC-' + id, direction: 'in', status: 'wenxi_pending', currentRole: 'wenxi', customerOpenid: 'o-g', companyKey: 'A', company: 'A', truck: '晋A1',
  exported: true, exportTime: new Date(), logs: [], createTime: new Date(), rows });

// ① 纯函数
function pure() {
  const o = {};
  o.coilOnly = WBM.realDiffs([{ spec: COIL, pieces: 0, weight: 9.8 }], [{ spec: COIL, pieces: 0, weight: 10 }], 'job').length;
  o.coilCat = WBM.realDiffs([{ cat: '盘螺', spec: 'Φ8', pieces: 3, weight: 9.8 }], [{ cat: '盘螺', spec: 'Φ8', pieces: 0, weight: 10 }], 'bill').length;
  o.reb = WBM.realDiffs([{ spec: REB, pieces: 4 }], [{ spec: REB, pieces: 5 }], 'job');
  o.mix = WBM.realDiffs([{ spec: COIL, pieces: 0 }, { spec: REB, pieces: 4 }], [{ spec: COIL, pieces: 0 }, { spec: REB, pieces: 5 }], 'bill');
  const mk = (m, wRows, pRows) => ({ mismatch: m, mismatchText: '盘螺Φ6：申请 10.000 吨 → 过磅 9.800 吨', rows: pRows, wenxiBills: [{ rows: wRows }] });
  o.nj = WBM.normJob(mk(true, [{ spec: COIL, pieces: 0, weight: 9.8 }], [{ spec: COIL, pieces: 0, weight: 10 }]));
  const jr = Object.assign(mk(true, [{ spec: REB, pieces: 4 }], [{ spec: REB, pieces: 5 }]), { mismatchText: 'Φ16×9000 申请 5 件 → 现场 4 件' });
  o.njReb = WBM.normJob(jr); o.njRebSame = o.njReb === jr;
  o.njNoWx = WBM.normJob({ mismatch: true, mismatchText: 'x', rows: [{ spec: COIL }] });
  o.mixJob = WBM.normJob(mk(true, [{ spec: COIL, weight: 9.8 }, { spec: REB, pieces: 4 }], [{ spec: COIL, weight: 10 }, { spec: REB, pieces: 5 }]));
  const order = { items: [{ spec: COIL, cat: '盘螺', truck: '晋A1', pieces: 0 }, { spec: REB, truck: '晋A1', pieces: 5 }] };
  o.bCoil = WBM.orderBillMismatch({ items: [{ spec: COIL, truck: '晋A1' }] }, { mismatch: true, truck: '晋A1', rows: [{ spec: COIL, weight: 9.8 }] });
  o.bReb = WBM.orderBillMismatch(order, { mismatch: true, truck: '晋A1', rows: [{ spec: COIL }, { spec: REB, pieces: 4 }] });
  o.bFalse = WBM.orderBillMismatch(order, { mismatch: false, truck: '晋A1', rows: [{ spec: REB, pieces: 4 }] });
  o.has = WBM.orderHasRealMismatch(Object.assign({}, order, { wenxiBills: [{ mismatch: true, truck: '晋A1', rows: [{ spec: COIL }, { spec: REB, pieces: 5 }] }] }));
  return o;
}

// ② 客户存货：真走上传（冻结段，照旧记 mismatch:true）→ 读接口／确认
async function custPath(api, P) {
  const call = (w, ev) => { as(w); return api.main(ev); };
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = USERS();
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = []; S.__sent = [];
  S.customer_stock_jobs = [
    job('c1', [{ spec: COIL, pieces: 0, weight: 10 }]),
    job('c2', [{ spec: REB, pieces: 5, weight: 10 }]),
    job('c3', [{ spec: COIL, pieces: 0, weight: 10 }, { spec: REB, pieces: 5, weight: 10 }])];
  const J = id => S.customer_stock_jobs.find(x => x._id === id);
  const out = {};
  await call('o-w', Object.assign({ action: 'uploadWenxiBill', id: 'cs_c1', pieces: [], weights: [{ spec: COIL, weight: 9.445 }] }, FILES));
  await call('o-w', Object.assign({ action: 'uploadWenxiBill', id: 'cs_c2', pieces: [{ spec: REB, pieces: 4 }] }, FILES));
  await call('o-w', Object.assign({ action: 'uploadWenxiBill', id: 'cs_c3', pieces: [{ spec: REB, pieces: 5 }], weights: [{ spec: COIL, weight: 9.445 }] }, FILES));
  out.rawStored = J('c1').mismatch === true;   // 冻结段照旧存
  let r = await call('o-k', { action: 'qCustStockDoc', id: 'c1' });
  out.docCoil = r.ok && r.data && r.data.job && r.data.job.mismatch === false && !r.data.job.mismatchText;
  r = await call('o-k', { action: 'qCustStockDoc', id: 'c2' });
  out.docReb = r.ok && r.data && r.data.job && r.data.job.mismatch === true && /Φ16×9000 申请 5 件 → 现场 4 件/.test(r.data.job.mismatchText || '');
  r = await call('o-k', { action: 'qCustStockDoc', id: 'c3' });
  out.docMixed = r.ok && r.data && r.data.job && r.data.job.mismatch === false;
  r = await call('o-k', { action: 'confirmCustStock', id: 'c1', zone: 'A 区' });
  out.confOk = r.ok && J('c1').status === 'completed';
  out.noNoteLog = !(J('c1').logs || []).some(l => /库管未写说明/.test(l.note || ''));
  out.noInform = !(S.__sent || []).some(x => x.arg && /现场与申请不一致/.test(JSON.stringify(x.arg.data || {})));
  r = await call('o-k', { action: 'noteCustMismatch', id: 'c1', note: '磅差' });
  out.noNoteable = !r.ok;
  S.__sent = [];
  r = await call('o-k', { action: 'confirmCustStock', id: 'c2', zone: 'A 区' });
  out.rebConf = r.ok && (J('c2').logs || []).some(l => /现场与申请不一致（库管未写说明）/.test(l.note || ''));
  out.rebInform = (S.__sent || []).some(x => x.arg && x.arg.touser === 'o-b' && /现场与申请不一致/.test(JSON.stringify(x.arg.data || {})));
  return out;
}

// ③ 出库单：库管确认的「比计划多拉／少拉」
async function orderPath(api) {
  const call = (w, ev) => { as(w); return api.main(ev); };
  const run = async (cat, spec, planW, realW, pieces) => {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = USERS();
    S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec, weight: 100, pieces: 0 }], totalWeight: 100 }];
    S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = [];
    let r = await call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23', truckNo: '晋A23456', driver: '张三', driverPhone: '13800000000', driverIdNo: '140101199001011234', rows: [{ cat, spec, weight: planW, pieces, quotePrice: 3300 }] });
    const pid = String(r.data.id);
    await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
    const o = S.orders.find(x => x.mode === 'out');
    await call('o-k', { action: 'markPlanExported', id: String(o._id), ids: [String(o._id)] });
    await call('o-w', Object.assign({ action: 'uploadWenxiBill', id: String(o._id), truck: o.truck || '晋A23456', pieces: cat === '盘螺' ? [] : [{ spec, pieces }], weights: [{ spec, weight: realW }], _fv: 2 }, FILES));
    r = await call('o-k', { action: 'keeperConfirmBill', id: String(o._id), rows: [{ spec, weight: realW, pieces }] });
    const cur = S.orders.find(x => x._id === o._id);
    return { ok: r.ok, alerts: (cur.actualAlerts || []).slice(), w: (cur.items || []).map(i => i.weight) };
  };
  return { coil: await run('盘螺', COIL, 10, 9.4), reb: await run('螺纹钢', REB, 10, 11, 5) };
}

(async () => {
  console.log('\n【d3787】问140 盘螺只差吨数不算与计划不符');
  const api = load('cloudfunctions/api/index.js');

  console.log('\n① 公共判定（正本与镜像同一份）');
  ok(WBM_API.realDiffs === undefined || typeof WBM_API.realDiffs === 'function', '镜像 api 在位');
  ok(typeof WBM_MAIL.orderBillMismatch === 'function', '镜像 dailyExportMail 在位');
  const p = pure();
  ok(p.coilOnly === 0 && p.coilCat === 0, '盘螺仅吨差（含带 cat 的盘螺行、盘螺行带件数）：不算差');
  ok(p.reb.length === 1 && p.reb[0].text === 'Φ16×9000 申请 5 件 → 现场 4 件', '螺纹件数差照旧：' + (p.reb[0] && p.reb[0].text));
  ok(p.mix.length === 1 && p.mix[0].spec === REB && p.mix[0].text === 'Φ16×9000 计划 5 件→实发 4 件', '盘螺 + 螺纹同车：只列螺纹的件数差');
  ok(p.nj.mismatch === false && p.nj.mismatchText === '', 'normJob：盘螺仅吨差 → mismatch:false、文案清空');
  ok(p.njReb.mismatch === true && p.njRebSame === true, 'normJob：螺纹件数差 → 原对象不动');
  ok(p.njNoWx.mismatch === true && p.njNoWx.mismatchText === 'x', '读不出可比两头时沿用库里的值（不放宽）');
  ok(p.mixJob.mismatch === true && /Φ16×9000/.test(p.mixJob.mismatchText) && !/盘螺/.test(p.mixJob.mismatchText), '同单盘螺吨差 + 螺纹件数差：仍不符，文案只剩螺纹');
  ok(p.bCoil === false && p.bReb === true && p.bFalse === false && p.has === false, '出库单凭证：盘螺吨差不符→否；螺纹件数差→是；库里非 true 恒否');

  console.log('\n② 客户存货读取与确认');
  const c = await custPath(api);
  ok(c.rawStored, '闻喜库上传段冻结：库里照旧存 mismatch:true（读取侧再判）');
  ok(c.docCoil, '详情接口：盘螺仅吨差 mismatch 不为 true、无文案');
  ok(c.docReb, '详情接口：螺纹件数差仍 mismatch:true 且文案照旧');
  ok(c.docMixed, '详情接口：盘螺吨差 + 螺纹件数一致 → 不符为 false');
  ok(c.confOk && c.noNoteLog && c.noInform, '库管确认盘螺仅吨差：直接入账、不记「未写说明」、不知会领导');
  ok(c.noNoteable, '盘螺仅吨差：不能补写现场不一致说明');
  ok(c.rebConf && c.rebInform, '螺纹件数差：照旧记「未写说明」并知会领导');

  console.log('\n③ 出库单库管确认');
  const o = await orderPath(api);
  ok(o.coil.ok && o.coil.alerts.length === 0, '盘螺实发比计划少 0.6 吨：不提「比计划少拉」，实发 ' + o.coil.w.join('、'));
  ok(o.reb.ok && o.reb.alerts.some(a => /比计划多拉/.test(a)), '螺纹实发比计划多 1 吨：照旧提「比计划多拉」');

  console.log('\n④ 提货清单凭证状态（pickupList 同一函数）');
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/dailyExportMail/pickupList.js'), 'utf8');
  ok(/WBM\.orderBillMismatch\(o, b\)/.test(src) && !/b\.mismatch \? /.test(src), '凭证状态走 orderBillMismatch，不再直读 b.mismatch');

  console.log('\n⑤ 反证：读取侧还原成原样，断言必须变红');
  const old = load('cloudfunctions/api/index.js', {
    replace: [{ from: "const WBM = require('./wbmismatch.js');", to: 'const WBM = { normJob: x => x };' },
      { from: "filter(function (it) { return !isCoilRow(it); }).reduce(function (a, it) { return a + Number(it.planWeight", to: "filter(function (it) { return true; }).reduce(function (a, it) { return a + Number(it.planWeight" },
      { from: "filter(function (it) { return !isCoilRow(it); }).reduce(function (a, it) { return a + Number(it.weight || 0); }, 0));\n    if (planW", to: "filter(function (it) { return true; }).reduce(function (a, it) { return a + Number(it.weight || 0); }, 0));\n    if (planW" }] });
  const c2 = await custPath(old);
  ok(!c2.docCoil, '反证：去掉 normJob，盘螺仅吨差详情又标不符');
  ok(!(c2.confOk && c2.noNoteLog && c2.noInform), '反证：去掉 normJob，确认又记未写说明／知会领导');
  const o2 = await orderPath(old);
  ok(o2.coil.alerts.some(a => /比计划少拉/.test(a)), '反证：盘螺吨差又提「比计划少拉」');

  console.log(bad ? `\n❌ d3787 失败 ${bad} 项` : '\n✅ d3787 全绿');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
