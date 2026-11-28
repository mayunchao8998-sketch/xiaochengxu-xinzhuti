// d1763 · 2026-10-11 用户令：「盘螺出库一定按照闻喜库提交的实际吨数为准，因为盘螺都是过磅。」（编号：d1761、d1762 已被占，顺延）
// 两处取数侧修复，仓库岗页面与上传接口不动：
//   ① 改计划批准落地、出库明细变了：陈旧的盖章单行、库管确认标记、库管改定标记一并清掉，退回「待仓库重新提交实际吨数」，wbBlocked 重新拦住开结算；只改备注（明细没变）不动。
//   ② 库管确认带 rows、库管上传盖章单、客户寄存货库管确认：盘螺行已有仓库岗过磅吨时不得改成不同的数（话术「盘螺按过磅吨数，要改请仓库重新提交」）；非盘螺行、仓库岗未提交（旧前端按计划吨）的盘螺行照旧。
// 反证：⑥ 用 load 的 drop 选项分别去掉两处修复，对应断言必须变红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = '盘螺Φ8', COIL = '盘螺Φ6', REB = 'Φ16×9000';
const FILES = { bill: ['cloud://b'], stamp: ['cloud://s'], head: ['cloud://h'], tail: ['cloud://t'] };
const MSG = '盘螺按过磅吨数，要改请仓库重新提交';
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
const USERS = () => [
  { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }];
const bal = () => Number((100 - S.orders.filter(o => o.mode === 'out' && !o.voided).reduce((a, o) => a + (o.items || []).reduce((s, i) => s + Number(i.weight || 0), 0), 0)).toFixed(3));

// ① ② 完整链路：计划 10 吨 → 仓库过磅 9.5 → 库管确认 → 改计划 12 吨 → 批准 → 开结算被拦 → 仓库重交 11.8 → 确认 → 开结算
async function chain(api, edit) {
  const call = (w, ev) => { as(w); return api.main(ev); };
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = USERS();
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: 100, pieces: 0 }], totalWeight: 100 }];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = [];
  let r = await call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23', truckNo: '晋A23456', driver: '张三', driverPhone: '13800000000', driverIdNo: '140101199001011234', rows: [{ cat: '盘螺', spec: SPEC, weight: 10, quotePrice: 3300 }] });
  const pid = String(r.data.id);
  await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  const o = S.orders.find(x => x.mode === 'out');
  await call('o-k', { action: 'markPlanExported', id: String(o._id), ids: [String(o._id)] });
  const wup = w => call('o-w', Object.assign({ action: 'uploadWenxiBill', id: String(o._id), truck: o.truck || '晋A23456', pieces: [], weights: [{ spec: SPEC, weight: w }], _fv: 2 }, FILES));
  r = await wup(9.5);
  const cur = () => S.orders.find(x => x._id === o._id);
  const res = { up1: r.ok && cur().items[0].weight === 9.5 };
  r = await call('o-k', { action: 'keeperConfirmBill', id: String(o._id) });
  res.conf1 = r.ok && cur().wbConfirmed === true;
  r = await call('o-s', { action: 'applyPlanChange', planId: pid, type: 'edit', reason: '改吨数', changes: edit });
  const q = r.data && String(r.data.id);
  const rq = S.requests.find(x => String(x._id) === q);
  r = await call('o-b', { action: 'reviewRequest', id: q, pass: true, seenRev: Number(rq.rev || 0), reqId: rid() });
  res.approved = r.ok;
  res.o = JSON.parse(JSON.stringify(cur()));
  res.items = cur().items.map(i => i.weight);
  r = await call('o-s', { action: 'issueSaleBill', id: String(o._id), rows: [{ spec: SPEC, weight: 99, price: 3300 }] });
  res.settleOk = r.ok; res.settleMsg = r.msg;
  res.cur = cur;
  res.wup = wup; res.call = call; res.oid = String(o._id);
  return res;
}
const EDIT_W = { rows: [{ cat: '盘螺', spec: SPEC, weight: 12, quotePrice: 3300 }] };
const EDIT_NOTE = { head: { projectName: '项目（改名）' } };

// ③ ④：库管两条路径（确认带 rows、上传盖章单）。submitW=null 表示仓库岗没提交（直接塞一张按计划吨的库管盖章单）
async function keeperPaths(api, weighed) {
  const call = (w, ev) => { as(w); return api.main(ev); };
  const out = {};
  const seed = () => {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = USERS();
    S.orders = [{ _id: 'O1', mode: 'out', voided: false, exported: true, exportTime: new Date(), wxStatus: 'pending', wbRequired: true, date: '2026-09-24', code: 'SJTH-1', party: '西安五创', truck: '晋M1', totalWeight: 40,
      items: [{ spec: COIL, weight: 20, pieces: 0, truck: '晋M1', salePrice: 3300 }, { spec: REB, weight: 20, pieces: 10, truck: '晋M1', salePrice: 3300 }], logs: [] }];
    S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
  };
  const whUp = pcs => call('o-w', Object.assign({ action: 'uploadWenxiBill', id: 'O1', truck: '晋M1', pieces: [{ spec: REB, pieces: pcs || 10 }], weights: weighed ? [{ spec: COIL, weight: 19.52 }] : undefined, _fv: weighed ? 2 : undefined }, FILES));
  const w = () => (S.orders[0].items.find(i => i.spec === COIL) || {}).weight;
  const kUp = rows => call('o-k', { action: 'uploadWarehouseBill', id: 'O1', truck: '晋M1', files: ['cloud://x'], rows });
  // 路径 A：确认带 rows
  seed(); out.a0 = (await whUp()).ok;
  let r = await call('o-k', { action: 'keeperConfirmBill', id: 'O1', rows: [{ spec: COIL, weight: 20.5 }, { spec: REB, weight: 20, pieces: 10 }] });
  out.aCoil = { ok: r.ok, msg: r.msg, w: w() };
  seed(); await whUp();
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'O1', rows: [{ spec: COIL, weight: weighed ? 19.52 : 20 }, { spec: REB, weight: 18, pieces: 9 }] });
  out.aReb = { ok: r.ok, msg: r.msg, reb: (S.orders[0].items.find(i => i.spec === REB) || {}).weight, w: w() };
  // 路径 B：库管上传盖章单
  seed(); await whUp();
  r = await kUp([{ spec: COIL, weight: 21, pieces: 0 }, { spec: REB, weight: 20, pieces: 10 }]);
  out.bCoil = { ok: r.ok, msg: r.msg, w: w() };
  seed(); await whUp();
  r = await kUp([{ spec: COIL, weight: weighed ? 19.52 : 20, pieces: 0 }, { spec: REB, weight: 18, pieces: 9 }]);
  out.bReb = { ok: r.ok, msg: r.msg, reb: (S.orders[0].items.find(i => i.spec === REB) || {}).weight };
  return out;
}

// ⑤ 客户寄存货：仓库岗交现场数后，库管确认改盘螺行
async function custPath(api) {
  const call = (w, ev) => { as(w); return api.main(ev); };
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = USERS().concat([{ _id: 'g', _openid: 'o-g', name: '客户', role: 'customer', status: 'active', phoneVerified: true }]);
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = [];
  S.customer_stock_jobs = [{ _id: 'j1', code: 'KC-1', direction: 'in', status: 'wenxi_pending', exported: true, customerOpenid: 'o-g', companyKey: 'A', company: 'A', truck: '晋A1',
    rows: [{ spec: COIL, pieces: 5, weight: 10 }, { spec: REB, pieces: 5, weight: 10 }], logs: [], createTime: new Date() }];
  const out = {};
  let r = await call('o-w', Object.assign({ action: 'uploadWenxiBill', id: 'cs_j1', pieces: [{ spec: REB, pieces: 5 }], weights: [{ spec: COIL, weight: 9.8 }] }, FILES));
  out.up = r.ok; out.upMsg = r.msg;
  r = await call('o-k', { action: 'confirmCustStock', id: 'j1', reason: '磅差', rows: [{ spec: COIL, pieces: 0, weight: 10.2 }, { spec: REB, pieces: 5, weight: 10 }] });
  out.coil = { ok: r.ok, msg: r.msg, st: S.customer_stock_jobs[0].status };
  r = await call('o-k', { action: 'confirmCustStock', id: 'j1', reason: '少一件', rows: [{ spec: COIL, pieces: 0, weight: 9.8 }, { spec: REB, pieces: 4, weight: 8 }] });
  out.reb = { ok: r.ok, msg: r.msg, st: S.customer_stock_jobs[0].status };
  return out;
}

async function suite(api, tag, drop) {
  const R = {};
  const c = await chain(api, EDIT_W);
  R.p1 = c.approved && c.o.wbConfirmed === false && (c.o.warehouseBills || []).length === 0 && c.o.wbKeeperFixed !== true && c.settleOk === false && /库房出库单还没齐/.test(c.settleMsg || '') && c.items[0] === 12;
  if (!drop) {
    ok(c.up1 && c.conf1, '　前置：仓库过磅 9.5 → 库管确认');
    ok(c.o.wbConfirmed === false && (c.o.warehouseBills || []).length === 0, '★ ① 改计划 12 吨批准后：确认标记清、陈旧盖章单行清（' + JSON.stringify(c.o.warehouseBills) + '）');
    ok(c.settleOk === false && /库房出库单还没齐/.test(c.settleMsg || ''), '★ ① 批准后开结算被拦：' + c.settleMsg);
    const o = c.cur();
    ok(bal() === 88 && o.items[0].weight === 12, '　窗口内明细按计划 12 吨（结存 ' + bal() + '）');
    // 改计划落地本来就会把已发库房的提货申请单退回待导出（既有行为），库管重新导出后仓库岗才能再交
    let r = await c.call('o-k', { action: 'markPlanExported', id: c.oid, ids: [c.oid] });
    ok(r.ok && c.cur().exported === true, '　库管重新导出发库房');
    r = await c.wup(11.8);
    ok(r.ok, '★ ① 仓库岗重新提交 11.8 吨');
    r = await c.call('o-k', { action: 'keeperConfirmBill', id: c.oid });
    ok(r.ok, '　库管重新确认');
    r = await c.call('o-s', { action: 'issueSaleBill', id: c.oid, rows: [{ spec: SPEC, weight: 99, price: 3300 }] });
    const o2 = c.cur();
    ok(r.ok && c.cur().items[0].weight === 11.8 && o2.totalWeight === 11.8 && bal() === 88.2, '★ ① 重新提交后：结存、明细、结算吨数都是 11.8（结存 ' + bal() + '，结算 ' + o2.totalWeight + '）' + (r.ok ? '' : r.msg));
    const n = await chain(api, EDIT_NOTE);
    ok(n.approved && n.o.wbConfirmed === true && (n.o.warehouseBills || []).length === 1 && n.o.items[0].weight === 9.5 && n.o.projectName === '项目（改名）', '★ ② 只改备注类表头：盖章单、确认标记、过磅吨 9.5 都不动');
  } else {
    // 反证只看 p1 是否变红
  }
  if (drop === 'keeper') return R;
  return R;
}

async function suiteKeeper(api, weighed, verbose) {
  const R = await keeperPaths(api, weighed);
  const P = {};
  if (weighed) {
    P.aCoil = R.aCoil.ok === false && R.aCoil.msg === MSG && R.aCoil.w === 19.52;
    P.bCoil = R.bCoil.ok === false && R.bCoil.msg === MSG && R.bCoil.w === 19.52;
  } else {
    P.aCoil = R.aCoil.ok === true && R.aCoil.w === 20.5;
    P.bCoil = R.bCoil.ok === true && R.bCoil.w === 21;
  }
  P.aReb = R.aReb.ok === true && R.aReb.reb === 18;
  P.bReb = R.bReb.ok === true && R.bReb.reb === 18;
  if (verbose) {
    const T = weighed ? '仓库已过磅' : '仓库未交过磅吨';
    ok(P.aCoil, '★ ' + (weighed ? '③' : '④') + ' ' + T + '：库管确认带 rows 改盘螺 → ' + (weighed ? '被拒「' + R.aCoil.msg + '」，吨数保持 ' + R.aCoil.w : '照旧可改（' + R.aCoil.w + '）'));
    ok(P.bCoil, '★ ' + (weighed ? '③' : '④') + ' ' + T + '：库管上传盖章单改盘螺 → ' + (weighed ? '被拒「' + R.bCoil.msg + '」，吨数保持 ' + R.bCoil.w : '照旧可改（' + R.bCoil.w + '）'));
    ok(P.aReb, '　' + T + '：确认带 rows 改螺纹行照旧可改（' + R.aReb.reb + '）' + (R.aReb.ok ? '' : R.aReb.msg));
    ok(P.bReb, '　' + T + '：上传盖章单改螺纹行照旧可改（' + R.bReb.reb + '）' + (R.bReb.ok ? '' : R.bReb.msg));
  }
  return P;
}

async function suiteCust(api, verbose) {
  const R = await custPath(api);
  const P = { coil: R.coil.ok === false && R.coil.msg === MSG && R.coil.st === 'keeper_confirm', reb: R.reb.ok === true };
  if (verbose) {
    ok(R.up, '　前置：仓库岗交客户存货现场数 盘螺 9.8 吨（' + (R.upMsg || 'ok') + '）');
    ok(P.coil, '★ ⑤ 客户寄存货：库管确认把盘螺 9.8 改成 10.2 → 被拒「' + R.coil.msg + '」，状态仍待确认');
    ok(P.reb, '　⑤ 客户寄存货：库管改螺纹行（盘螺不变）照旧可确认（' + (R.reb.msg || 'ok') + '）');
  }
  return P;
}

(async () => {
  console.log('\n【d1763】盘螺按仓库岗过磅吨：取数侧两处收口');
  const api = load('cloudfunctions/api/index.js');
  console.log('\n问题一：改计划落地退回待重新提交');
  await suite(api);
  console.log('\n问题二：库管不得覆盖过磅吨');
  await suiteKeeper(api, true, true);
  console.log('\n仓库岗未提交（旧前端按计划吨）：库管照旧');
  await suiteKeeper(api, false, true);
  console.log('\n客户寄存货');
  await suiteCust(api, true);

  console.log('\n══ 反证：分别撤掉修复，对应断言必须变红 ══');
  // 去掉问题一的清理
  const d1 = ["          ou.warehouseBills = []; ou.warehouseBill = null;\n", "          ou.wbConfirmed = false; ou.wbConfirmBy = ''; ou.wbConfirmTime = null; ou.wbKeeperFixed = false;\n"];
  const apiNo1 = load('cloudfunctions/api/index.js', { drop: d1 });
  const r1 = await chain(apiNo1, EDIT_W);
  const p1red = !(r1.o.wbConfirmed === false && (r1.o.warehouseBills || []).length === 0) && r1.settleOk === true;
  ok(p1red, '　撤掉问题一修复：批准后确认标记与旧盖章单留着，开结算被放行（复现原症状）→ 断言变红');
  // 去掉问题二库管两条路径
  const lines = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8').split('\n').filter(l => /COIL_FIX_MSG/.test(l) && /coilRowsDiffer/.test(l));
  ok(lines.length === 3, '　问题二的三处守卫行都找得到（' + lines.length + '）');
  const apiNo2a = load('cloudfunctions/api/index.js', { drop: lines.filter(l => /kRows/.test(l)).map(l => l + '\n') });
  const apiNo2b = load('cloudfunctions/api/index.js', { drop: lines.filter(l => /rows, coilWeighedOf/.test(l)).map(l => l + '\n') });
  const apiNo2c = load('cloudfunctions/api/index.js', { drop: lines.filter(l => /given/.test(l)).map(l => l + '\n') });
  const pa = await suiteKeeper(apiNo2a, true, false);
  ok(!pa.aCoil && pa.bCoil, '　撤掉库管确认守卫：③ 确认改盘螺断言变红（上传路径仍拦）');
  const pb = await suiteKeeper(apiNo2b, true, false);
  ok(!pb.bCoil && pb.aCoil, '　撤掉库管上传守卫：③ 上传改盘螺断言变红（确认路径仍拦）');
  const pc = await suiteCust(apiNo2c, false);
  ok(!pc.coil, '　撤掉客户寄存货守卫：⑤ 断言变红');
  console.log(bad ? `\n❌ d1763 有 ${bad} 处不对` : '\n✅ d1763 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
