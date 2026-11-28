// d513 · 2026-10-03 V1-3 甲②（审核 10dc971 核后返修 A）：qBoot 给分公司 / 科室领导的敏感金额改走封存周快照（同 qUnitCost），冻结页 pages/stock 一行不动
//   ① 单位领导 qBoot：看板份 unitCost、库存页份 unitCostInv 的在库成本、额度已用、采购合计 / 直发金额 / 直发未回款、本月利润各金额＝封存快照（千元），不是改前的到分实时数
//   ② 形状不变：封存时与改前（7608d22 版 qBoot，原写 HEAD）逐层同键、同类型；吨、行数、库龄分档照实时
//   ③ fundBatches 对单位领导裁空（看板不暂估每批）；fundLimit 照旧
//   ④ 待周结（快照读不出）：钱一律 null，额度块落 fundDown「暂不可用」；旧前端（没带 _fv）整个回「额度暂不可用」
//   ⑤ 公司领导、库管 qBoot 与改前逐字相同
//   ⑥ 审核 1635 K1：老版本快照（缺 board / kpi）按待周结　⑦ 审核 1640 甲：贸易分公司领导 qBoot 与公司领导逐字相同
//   反证（子进程现场改一刀）：B1 不换快照（直接下发实时） → a1 红；B2 不裁分批 → c1 红；B3 待周结拿实时数顶 → d1 红；B4 快照不封看板块、本月利润 → a3 红
//   2026-10-10 x1010：B7 gSale/pendSale 不进 KPI_MONEY → a3、d1 红；B8 多下发一个 kpi 键 → b1 红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D513_MUT ? JSON.parse(process.env.D513_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file) || f.indexOf('/_tmp/') >= 0) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return enc ? u : Buffer.from(u);
  };
}
const { load, S, as, ROOT } = require('./load');
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };

const sh = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const dow = d => new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay();
const mon = sh(today, -((dow(today) + 6) % 7)), lm = sh(mon, -7), ls = sh(mon, -1);
const E = '集采分公司';
const CT = new Date('2026-09-01T00:00:00Z');   // 种子时间定死，改前改后两次调用逐字可比
const U = {
  bT: { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  bE: { _id: 'bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  sE: { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
  k: { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '公司领导' },   // 问250：load.js 对没写单位的非领导岗位补「物资贸易总部」（寄存单位），自营库管必须显式写单位
  bRa: { _id: 'bRa', _openid: 'o-bRa', name: '贸易领导甲', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', bookAll: true },   // 2026-11-11 问954：问499 起全公司看板只认 bookAll 名单／公司领导档
  bR: { _id: 'bR', _openid: 'o-bR', name: '贸易领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }   // 审核 1640 甲：贸易分公司领导＝公司领导
};
// 进价、售价都带零头：到分的实时数和千元取整的快照一眼分得开
const inn = (id, date, w, cp0) => ({ _id: id, code: 'RK-' + id, mode: 'in', voided: false, date: date, party: '建龙供应商甲', truck: '晋M12345', createTime: CT,
  items: [{ spec: 'Φ16×9000', weight: w, pieces: 1, settled: true, costPrice: cp0, costAmount: Math.round(w * cp0 * 100) / 100, truck: '晋M12345' }] });
const out = (id, date, unit, w, sp) => ({ _id: id, code: 'SJTH-' + id, mode: 'out', wxStatus: 'done', voided: false, date: date, party: '客户' + id, customerName: '客户' + id, truck: '晋A' + id,
  salesOpenid: 'o-sE', orgUnit: unit, exported: true, payStatus: 'paid', wenxiBills: [], logs: [], createTime: CT,
  items: [{ spec: 'Φ16×9000', weight: w, pieces: 1, salePrice: sp, saleAmount: Math.round(w * sp * 100) / 100, truck: '晋A' + id }] });
const dir = (id, date, unit, w, cp0, sp, pay) => Object.assign(out(id, date, unit, w, sp), { mode: 'direct', payStatus: pay,
  items: [{ spec: 'Φ16×9000', weight: w, pieces: 1, settled: true, costPrice: cp0, costAmount: Math.round(w * cp0 * 100) / 100, salePrice: sp, saleAmount: Math.round(w * sp * 100) / 100, truck: '晋A' + id }] });
function seed(bk) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = [
    inn('i1', sh(lm, -3), 100.123, 3011.37),
    inn('i2', sh(lm, 1), 50.456, 3607.71),
    out('oE', sh(lm, 3), E, 60.5, 4011.11),
    dir('dE', sh(lm, 2), E, 12.345, 3523.17, 4100, 'unpaid'),
    out('oT', sh(lm, 4), E, 10, 4000),   // 问1201：三家各一本账，集采账里只有本单位的单，没有别单位（原天津分公司）
    inn('i3', today, 40.789, 3999.99),            // 本周：不进快照
    out('oE2', today, E, 30.25, 5011.13),         // 本周：不进快照
    dir('dE2', today, E, 5.5, 3888.88, 4200, 'unpaid')
  ];
  if (bk) S.orders.forEach(o => { o.stockOwner = E; });   // 问1201：三家各一本账，集采分公司的货主＝本单位全称（自营账不进来）
  S.prices = [{ _id: 'p1', date: sh(lm, -30), spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4100, price: 4100 }], createTime: CT }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [{ id: 'fb1', date: sh(lm, -10), amount: 1000000.37 }, { id: 'fb2', date: today, amount: 500000 }] }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'uc_week_snap'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
// 改前版本：7608d22（返修 A 父提交）的 cloudfunctions/api 整目录（主进程解好放 lab/_tmp/d513_head，子进程只读）
const HEAD_REL = 'lab/_tmp/d513_head/cloudfunctions/api/index.js';
if (!process.env.D513_CHILD) {
  const dst = path.join(ROOT, 'lab/_tmp/d513_head');
  fs.rmSync(dst, { recursive: true, force: true }); fs.mkdirSync(dst, { recursive: true });
  // 2026-10-03 提交 1dfe1e1 后：改前版本钉成返修 A 的父提交 7608d22（原取 HEAD——提交后 HEAD 就是改后版，比不出改前）；D513_BASE 可换
  const BASE = /^[0-9a-f]{7,40}$/.test(process.env.D513_BASE || '') ? process.env.D513_BASE : '7608d22';
  const ar = cp.spawnSync('sh', ['-c', 'git -C "' + ROOT + '" archive ' + BASE + ' cloudfunctions/api shared | tar -x -C "' + dst + '"'], { encoding: 'utf8' });
  if (ar.status !== 0) { console.log('取改前版失败：' + ar.stderr); process.exit(2); }
}
const api = load('cloudfunctions/api/index.js');
const apiOld = load(HEAD_REL);
const callOn = async (A, who, a, d) => { as(U[who]._openid); return await A.main(Object.assign({ action: a }, d || {})); };
const BOOT = { start: '', end: '', today: today, _fv: 2 };
// 形状：键 + 类型，逐层
const shape = v => v === null ? 'null' : Array.isArray(v) ? '[' + (v.length ? shape(v[0]) : '') + ']' : typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => k + ':' + shape(v[k])).join(',') + '}' : typeof v;
const strip0 = d => JSON.parse(JSON.stringify(d).replace(/"t_[0-9a-f]{20}"/g, '"t_*"'));   // 裁过的单编号每次随机加盐，比对前归一
// 2026-10-17：b053bc22 库存页 N19 可卖与库龄给 stock 新增 futOut（未来单出库 [{_id, w}]，只有编号和吨、不带钱），改前基线没有；
//   只放行这一键且必须是这个形状（数组、每项只有 _id 与三位小数的 w），去掉后其余照旧逐字比
const FUT_OK = a => Array.isArray(a) && a.every(r => r && Object.keys(r).sort().join() === '_id,w' && typeof r.w === 'number');
const dropFut = x => { if (Array.isArray(x)) return x.map(dropFut); if (!x || typeof x !== 'object') return x; const c = {}; Object.keys(x).forEach(k => { if (k === 'futOut' && FUT_OK(x[k])) return; c[k] = dropFut(x[k]); }); return c; };
// 2026-10-24 问091-4 盘螺件数修复：stock.specAgg 每行新下发 left（结存吨，盘螺 3‰ 内归 0）、pcs（结存件数，随出库扣、出清归 0）两键，
//   看板／库存页前端按它们取结存（pages/stock/index.js r.left、pages/inventory/index.js r.left），不是多余字段。
//   只放行这两键，且每行必须精确成立：键名恰为 left、pcs；left 取值＝shared/speckey.coilNet(规格, inW, outW)（非盘螺即 inW−outW 三位小数）；
//   pcs 取值＝coilPieces(规格, inW, outW, inP, outP)（非盘螺即 inP−outP）；盘螺吨为 0（出清）则件必为 0。任何一行不成立则该行两键不放行，其余字段逐字比对照旧。
//   盘螺行的 outW／outP 若被改写（rawOutW／rawOutP）不放行，逐字比对会红。
const SK = require('../shared/speckey.js');
// 2026-10-25 问139 口径变更（盘螺不设件数，用户 10-25 令）：盘螺行 pcs／inP／outP 一律 null，outW 与 left 自洽（rawOutW 留原始出库吨，出多于入超 3‰ 的 poundDiff 另计）。
//   盘螺行放行 pcs／inP／outP／rawOutW／poundDiff，且每行必须精确成立：pcs、inP、outP 都是 null；outW＝inW−left（三位）；poundDiff＝coilExcess(规格, inW, 原始 outW)；rawOutW 存在时与原始 outW 相等于 inW−left 之外的部分。
//   非盘螺行不变：pcs＝inP−outP。任何一行不成立则不放行，逐字比对会红。
const LP_ROW_OK = r => r && typeof r === 'object' && typeof r.left === 'number'
  && r.left === SK.coilNet(r._id, r.inW, r.rawOutW !== undefined ? r.rawOutW : r.outW)
  && (SK.isCoil(r._id)
    ? (r.pcs === null && r.inP === null && r.outP === null && r.outW === Number(((Number(r.inW) || 0) - r.left).toFixed(3))
       && r.poundDiff === SK.coilExcess(r._id, r.inW, r.rawOutW !== undefined ? r.rawOutW : r.outW))
    : (typeof r.pcs === 'number' && r.pcs === SK.coilPieces(r._id, r.inW, r.outW, r.inP, r.outP)));
const dropLP = x => { if (Array.isArray(x)) return x.map(dropLP); if (!x || typeof x !== 'object') return x; const c = {}; Object.keys(x).forEach(k => { if (k === 'specAgg' && Array.isArray(x[k])) { c[k] = x[k].map(r => { if (!LP_ROW_OK(r)) return dropLP(r); const q = {}; const co = SK.isCoil(r._id); Object.keys(r).forEach(f => { if (f === 'left' || f === 'pcs' || f === 'poundDiff') return; if (co && (f === 'inP' || f === 'outP' || f === 'outW' || f === 'rawOutW')) return; q[f] = r[f]; }); return q; }); return; } c[k] = dropLP(x[k]); }); return c; };
const strip = d => dropLP(dropFut(strip0(d)));
// 2026-10-28 问155-01（隔离审查，fieldreg.js INTERNAL_KEYS 加 salesOpenid）：业务经理 openid 一律不下前端。改前版有、改后版不得有——只从改前版那一侧去掉再比；改后版另断言整份下发里一个 salesOpenid 都没有（比原来逐字比更严：多一处都红）
const dropSO = x => { if (Array.isArray(x)) return x.map(dropSO); if (!x || typeof x !== 'object' || x instanceof Date) return x; const c = {}; Object.keys(x).forEach(k => { if (k !== 'salesOpenid') c[k] = dropSO(x[k]); }); return c; };
const noSO = x => !/"salesOpenid"/.test(JSON.stringify(x || null));

async function main() {
  console.log('① 单位领导 qBoot 钱换封存快照');
  seed(true);
  const nb = await callOn(api, 'bE', 'qBoot', BOOT);
  const doc = (S.uc_week_snap || [])[0];
  seed(true);
  const ob = await callOn(apiOld, 'bE', 'qBoot', BOOT);
  const N = nb && nb.ok ? nb.data : {}, O = ob && ob.ok ? ob.data : {};
  const nu = N.unitCost || {}, ou = O.unitCost || {}, ni = N.unitCostInv || {};
  const spec = Object.keys((nu.rem && nu.rem.all) || {})[0];
  const dRem = doc && doc.rem && doc.rem[spec];
  ok('a1', !!doc && !!spec && nu.rem.all[spec].cost === dRem.cost && nu.rem.all[spec].cost % 1000 === 0 && nu.rem.all[spec].cost !== ou.rem.all[spec].cost && !('used' in nu),
    '在库成本 ' + (nu.rem && nu.rem.all[spec] && nu.rem.all[spec].cost) + '＝快照（改前到分 ' + (ou.rem && ou.rem.all[spec] && ou.rem.all[spec].cost) + '）；额度已用 ' + (nu.used && nu.used.all) + '＝快照 ' + (doc && doc.used) + '（改前 ' + (ou.used && ou.used.all) + '）');
  ok('a2', ni.rem && ni.rem.all[spec].cost === dRem.cost && !('used' in ni), '库存页那份同一快照、额度已用不下发（' + JSON.stringify(ni.rem && ni.rem.all[spec]) + '）');
  // 2026-10-10 x1010 期望值改（口径变化，不是为变绿）：b19f818b「看板本月毛利统一 FIFO（用户 10-09 夜定）」给 kpi 新加 gSale（计毛利收入）、pendSale（待核收入）两个金额；
  //   x1010（653a64fa）把它俩并进 ucweek KPI_MONEY——单位领导拿封存快照值、待周结 null，同其余金额一个口径，所以进 KM 一起比
  const MK = ['buy', 'directAll', 'directOcc'], KM = ['sale', 'cost', 'gross', 'gSale', 'pendSale', 'outSale', 'outCost', 'directSale', 'directCost', 'rate', 'noAvgW'];
  const KPI_NEW = ['gSale', 'pendSale'];   // 改前基线 7608d22 没有、b19f818b 按用户 10-09 定口径新增的两键
  ok('a3', !!(doc && doc.board && doc.kpi) && MK.every(f => !(f in nu.board)) && KM.every(f => nu.kpi[f] === doc.kpi[f]) && nu.kpi.gross !== ou.kpi.gross,
    '采购合计 / 直发 / 直发未回款、本月利润各金额＝快照（' + JSON.stringify(MK.map(f => nu.board && nu.board[f])) + ' 毛利 ' + (nu.kpi && nu.kpi.gross) + '；改前 ' + JSON.stringify(MK.map(f => ou.board && ou.board[f])) + ' 毛利 ' + (ou.kpi && ou.kpi.gross) + '）');
  ok('a4', nu.rem.all[spec].weight === ou.rem.all[spec].weight && nu.board.estLines === ou.board.estLines && nu.kpi.outW === ou.kpi.outW && nu.kpi.endW === ou.kpi.endW && JSON.stringify(nu.hold) === JSON.stringify(ou.hold),
    '吨、行数、库龄分档照实时（在库 ' + nu.rem.all[spec].weight + ' 吨、本月出货 ' + nu.kpi.outW + ' 吨）');

  console.log('② 形状不变');
  const noFund = x => { const c = JSON.parse(JSON.stringify(x)); delete c.used; delete c.fb; if (c.board) MK.forEach(k => { delete c.board[k]; }); return c; };
  // 2026-10-10 x1010 期望值改：改前基线 7608d22 早于 b19f818b，kpi 少 gSale / pendSale 两键（用户 10-09 夜定看板毛利统一 FIFO 新增）。
  //   只放行这两键、且必须是数字（封存快照值）；其余形状照旧逐层比，多一个、少一个、类型变了都红
  // 2026-10-10 审核：K 路（Codex 10-10 §一 均价/无价吨）rem 每格新加六键，只放行这六键
  const REM_NEW = ['estLiveN', 'noPriceLiveN', 'unpricedW', 'corrPendW', 'dayAssumedW', 'sealAvg'];
  // 2026-10-11 审核（终审修复后判据对齐）：P1-3 给 kpi 加了 basis（'booking'｜'merged'，口径标记，不是金额）；只放行这一键且必须是这两个值之一
  const noNew = x => { const c = JSON.parse(JSON.stringify(x)); if (c.kpi) { KPI_NEW.forEach(k => { delete c.kpi[k]; }); if (c.kpi.basis === 'booking' || c.kpi.basis === 'merged') delete c.kpi.basis; if (typeof c.kpi.noAvgCoil === 'string') delete c.kpi.noAvgCoil; if (Array.isArray(c.kpi.noAvgCoilD) && c.kpi.noAvgCoilD.length === 0) delete c.kpi.noAvgCoilD; /* 问1166：待核盘螺明细恒空数组（单据不待核），只放行空数组 */ /* 2026-11-11 问954：kpi.js 起多一键盘螺提示文字（非金额），只放行字符串 */ } Object.keys(c.rem || {}).forEach(g => Object.keys(c.rem[g] || {}).forEach(sp => { if (c.rem[g][sp] && typeof c.rem[g][sp] === 'object') REM_NEW.forEach(k => { delete c.rem[g][sp][k]; }); })); return c; };
  // 库存页份（unitCostInv）同样只放行这六键，外加 sealTo（单位领导金额旁「截至 MM-DD」，K 路 6）
  const noInvNew = x => { const c = noNew(x); delete c.sealTo; return c; };
  // 2026-10-10 K 路 K-4：看板份 unitCost 另带 sealTo（封存周日，对账行封存的钱旁标「截至 MM-DD」），同库存页份一样放行这一键，其余形状照旧逐层比
  ok('b1', shape(noInvNew(nu)) === shape(noFund(ou)) && KPI_NEW.every(k => nu.kpi && typeof nu.kpi[k] === 'number' && !(ou.kpi && k in ou.kpi)) && shape(noInvNew(ni)) === shape(noFund(O.unitCostInv)),
    '只裁用户10-04明令关闭的额度字段、只多 b19f818b 定的 kpi.gSale / pendSale（' + JSON.stringify(nu.kpi && KPI_NEW.map(k => nu.kpi[k])) + '），其余形状不变');
  // §八-17/第53条已定：别单位车牌裁掉，不能为同旧版对数把车牌放回。
  const cutOtherTruck = x => {
    if (Array.isArray(x)) return x.map(cutOtherTruck);
    if (!x || typeof x !== 'object') return x;
    const c = Object.assign({}, x);
    if (c._other) { delete c.truck; c.items = (c.items || []).map(r => { const q = Object.assign({}, r); delete q.truck; return q; }); }
    Object.keys(c).forEach(k => { c[k] = cutOtherTruck(c[k]); }); return c;
  };
  const currentOther = (N.orders || []).concat((N.stock || {}).recent || []).filter(x => x._other);
  { const SA = (N.stock && N.stock.specAgg) || [], OA = (O.stock && O.stock.specAgg) || [];
    ok('b2LP', SA.length > 0 && SA.length === OA.length && SA.every(LP_ROW_OK) && SA.every(r => Object.keys(r).filter(f => !(f in (OA.find(o => o._id === r._id) || {}))).sort().join() === 'left,pcs') && OA.every(r => !('left' in r) && !('pcs' in r))
      && !LP_ROW_OK(Object.assign({}, SA[0], { left: SA[0].left + 0.01 })) && !LP_ROW_OK(Object.assign({}, SA[0], { pcs: SA[0].pcs + 1 })),
      'specAgg 每行比改前恰多 left、pcs 两键（共 ' + SA.length + ' 行），取值＝speckey 口径、盘螺出清件为 0；反证：改一点 left／pcs 就不放行'); }
  const noBk = st => { const x = JSON.parse(JSON.stringify(st)); delete x.bookCan; delete x.bookShown; return x; };   // 问499 起 stock 多 bookCan／bookShown 两键，改前必须没有、单位领导必须恰为 false／'self'
  // 问1201：集采账的入库单是本单位自己的（stockOwner＝本单位），领导看全单不裁（改前版把入库单裁成 inUnitMin）；问1166 起单据不待核，pendTotal 恒 0。其余照旧逐字比
  const nonIn = l => (l || []).filter(o => o.mode !== 'in');
  const inDocsOwn = (N.orders || []).filter(o => o.mode === 'in').length === 3 && (N.orders || []).filter(o => o.mode === 'in').every(o => o.stockOwner === E && o.items && o.items[0] && typeof o.items[0].costPrice === 'number');
  const noPend = st => { const x = noBk(st); delete x.pendTotal; delete x.scopeTag; x.recent = nonIn(x.recent); return x; };   // scopeTag：问199 起集采账视角不标「分公司范围」，下面单独钉恒为空串
  ok('b2', JSON.stringify(strip(nonIn(N.orders))) === JSON.stringify(cutOtherTruck(dropSO(strip(nonIn(O.orders))))) && inDocsOwn && N.stock.pendTotal === 0 && N.stock.scopeTag === '' && N.stock.bookCan === false && N.stock.bookShown === E && !('bookCan' in O.stock) && !('bookShown' in O.stock) && JSON.stringify(strip(noPend(N.stock))) === JSON.stringify(cutOtherTruck(dropSO(strip(noPend(O.stock))))) && noSO(N) && !noSO(O.orders) && JSON.stringify(N.prices) === JSON.stringify(O.prices) && JSON.stringify(N.locked) === JSON.stringify(O.locked)
    && currentOther.length === 0, '集采账只有本单位的单（无别单位车牌可裁）；除已定裁掉 openid、入库单全单、pendTotal 恒 0 外，、业务经理 openid 外，库存/订单/价格/锁货与旧版同数，当前无别单位车牌、无 salesOpenid');

  console.log('③ 分批裁空、额度数照旧');
  ok('c1', Array.isArray(N.config.fundBatches) && N.config.fundBatches.length === 0 && !('fundLimit' in N.config) && N.config.canSeeBatch === false && !('used' in nu) && !('fb' in nu),
    '单位领导看板不带分批（改前 ' + (O.config.fundBatches || []).length + ' 批带原额）；fundLimit ' + N.config.fundLimit);
  ok('c2', !/1000000\.37|"costPrice"|3011\.37|3607\.71/.test(JSON.stringify(nu) + JSON.stringify(ni) + JSON.stringify(N.config)), '下发里没有到分的打款额、逐批进价');

  console.log('④ 待周结');
  seed(true); S.__missing = ['uc_week_snap'];
  const db0 = await callOn(api, 'bE', 'qBoot', BOOT);
  const dold = await callOn(api, 'bE', 'qBoot', { start: '', end: '', today: today, _fv: undefined });
  S.__missing = [];
  const D = db0 && db0.ok ? db0.data : {}, du = D.unitCost || {};
  const sp2 = Object.keys((du.rem && du.rem.all) || {})[0];
  ok('d1', !!sp2 && du.rem.all[sp2].cost === null && du.rem.all[sp2].weight > 0 && !('used' in du) && MK.every(f => !(f in du.board)) && KM.every(f => du.kpi[f] === null) && !('used' in D.unitCostInv) && D.unitCostInv.rem.all[sp2].cost === null,
    '钱一律 null，吨照给（' + JSON.stringify([du.rem && du.rem.all[sp2], du.used, du.board]) + '）');
  ok('d2', D.config && !('fundLimit' in D.config) && D.config.fundBatches.length === 0 && D.config.canSeeBatch === false, '单位领导没有额度权限，不下发额度块（' + JSON.stringify(D.config) + '）');
  ok('d3', dold && dold.ok && !('fundLimit' in dold.data.config) && dold.data.unitCost.rem.all[sp2].cost === null, '旧前端不获额度，不拿实时成本顶待封存数据');
  ok('d4', typeof du.kpi.outW === 'number' && typeof du.kpi.endW === 'number' && typeof du.kpi.avgStock === 'number', '冻结页 toFixed 用到的吨数仍是数字');

  console.log('⑤ 公司领导、库管、业务与改前逐字相同');
  for (const who of ['bT', 'k', 'sE']) {
    seed(who === 'sE'); const a = await callOn(api, who, 'qBoot', BOOT);   // sE 是集采分公司的业务经理，货主＝本单位
    seed(who === 'sE'); const b = await callOn(apiOld, who, 'qBoot', BOOT);
    if (who === 'k') {
      // 2026-10-09 K 路 2（库管服务端裁钱，审核派活原九项）：库管 qBoot 改为不下发钱——prices 空、saleAgg 空、单据去金额字段；其余逐字同改前
      const KO = ['saleAmount', 'purchaseAmount', 'amount', 'price', 'unitPrice', 'cost', 'costPrice', 'salePrice', 'totalAmount', 'profit', 'freight', 'paid', 'received'];
      const deMoney = d => { const x = JSON.parse(JSON.stringify(strip(d))); if (x && x.data) { x.data.prices = []; if (x.data.stock) { x.data.stock.saleAgg = []; } const scrub = o => { if (!o || typeof o !== 'object') return o; Object.keys(o).forEach(f => { if (/amount|price|cost|profit|freight|paid|received|money|fen$/i.test(f)) delete o[f]; }); if (Array.isArray(o.items)) o.items.forEach(scrub); return o; }; (x.data.orders || []).forEach(scrub); ((x.data.stock || {}).recent || []).forEach(scrub); } return x; };
      // 2026-11-11 问954：问499 起员工 qBoot 多 bookCan／bookShown／kpiBook（本单位本月利润与周转，staffKpiBook），改前版必须没有；这里只放行这三键，其余仍逐字
      const lateK = d => { const x = JSON.parse(JSON.stringify(d)); if (x && x.data) { delete x.data.bookCan; delete x.data.bookShown; delete x.data.kpiBook; if (x.data.stock) { delete x.data.stock.bookCan; delete x.data.stock.bookShown; } } return x; };
      const lateOk = a.ok && a.data.stock.bookCan === false && a.data.stock.bookShown === 'self' && !('bookCan' in b.data.stock) && !('bookShown' in b.data.stock) && a.data.bookCan === false && a.data.bookShown === 'self' && !('bookCan' in b.data) && !('bookShown' in b.data) && !('kpiBook' in b.data);
      const noMoney = lateOk && a.ok && a.data.prices.length === 0 && !/"(saleAmount|purchaseAmount|unitPrice|costPrice)"/.test(JSON.stringify(a.data.orders || []));
      ok('e_k', noMoney && noSO(a) && JSON.stringify(lateK(deMoney(a))) === JSON.stringify(deMoney(dropSO(b))) && a.ok === b.ok, 'k 不下发钱、除钱字段外逐字同改前（' + (a.ok ? '' : a.msg) + '）');
      continue;
    }
    if (who === 'sE') {
      // 2026-10-10 隔离必修 F3（9c8ba0d3）：分公司业务经理 qBoot recent 不给入库单——改前版去掉入库单后其余逐字同
      const noIn = d => { const x = strip(d); if (x && x.data && x.data.stock && Array.isArray(x.data.stock.recent)) x.data.stock.recent = x.data.stock.recent.filter(r => r.mode !== 'in'); return x; };
      // 2026-11-11 问954：问736 起业务经理看额度块（fundLimit 等 7 键，只读）、问499 起多 bookCan／bookShown／kpiBook；改前版必须没有这些键，其余逐字
      const CFG7 = ['fundLimit', 'byName', 'updText', 'fundBatches', 'canSeeBatch', 'byBatch', 'openingOnly'];
      const lateS = d => { const x = JSON.parse(JSON.stringify(d)); if (x && x.data) { delete x.data.bookCan; delete x.data.bookShown; delete x.data.kpiBook; if (x.data.stock) { delete x.data.stock.bookCan; delete x.data.stock.bookShown; } if (x.data.config) CFG7.forEach(k => { delete x.data.config[k]; }); } return x; };
      const lateOkS = a.ok && a.data.stock.bookCan === false && a.data.stock.bookShown === E && !('bookCan' in b.data.stock) && !('bookShown' in b.data.stock) && a.data.bookCan === false && a.data.bookShown === E && !('bookCan' in b.data) && !('kpiBook' in b.data) && !('fundLimit' in a.data.config) && a.data.config.canSeeBatch === false && !('fundLimit' in b.data.config);   // 问1201：集采账的业务经理不看自营额度（fundViewOk 排除集采、本部），额度块不下发
      // 问1201：集采账的业务经理看本单位自己的入库单（salesSeesInbound：本单位寄存入库，带进价，问10-29）；改前版（裁掉入库单）没有这条，
      //   所以「入库单」一项改钉成：只许是本单位货主的入库单；问1166 起 pendTotal 恒 0、集采账视角 scopeTag 恒空（问199），三项单独钉后其余照旧逐字比
      const inRec = (a.data && a.data.stock && a.data.stock.recent || []).filter(r => r.mode === 'in');
      const noInNew = lateOkS && a.ok && inRec.every(r => r.stockOwner === E) && a.data.stock.pendTotal === 0 && a.data.stock.scopeTag === '';
      const lateS2 = d => { const x = lateS(d); if (x && x.data && x.data.stock) { delete x.data.stock.pendTotal; delete x.data.stock.scopeTag; if (Array.isArray(x.data.stock.recent)) x.data.stock.recent = x.data.stock.recent.filter(r => r.mode !== 'in'); } if (x && x.data && Array.isArray(x.data.orders)) x.data.orders = x.data.orders.filter(r => r.mode !== 'in'); return x; };
      ok('e_sE', noInNew && noSO(a) && JSON.stringify(lateS2(strip(a))) === JSON.stringify(lateS2(noIn(dropSO(b)))) && a.ok === b.ok, 'sE 不给入库单、其余逐字同改前（' + (a.ok ? '' : a.msg) + '）');
      continue;
    }
    if (who === 'bT') {
      // 2026-10-25 红基线 A：问108-41／108-14 起公司领导 qBoot 多下发一个 fundSee:true（fundSeeOk，前端额度卡开关）；改前版没有。除这一键外仍逐字相同，且改前版必须没有、改后必须恰为 true
      // 2026-10-25 红基线 A2：问108-18（ba324e88）起 fundSeeOk 角色（公司领导、运维）qBoot 的 stock 里多一个 pendStat（未结算四数）；允许差异只此一键且只在 stock 下，必须是对象，改前版必须没有；非额度角色 k／sE 仍逐字同改前（含不得带 pendStat）
      const noSee = d => { const x = JSON.parse(JSON.stringify(strip(d))); if (x && x.data) { delete x.data.fundSee; delete x.data.bookCan; delete x.data.bookShown; delete x.data.bookKeys; if (x.data.stock) { delete x.data.stock.bookKeys; delete x.data.stock.pendStat; delete x.data.stock.bookCan; delete x.data.stock.bookShown; } } return x; };
      const bkOk = a.ok && a.data.stock && a.data.stock.bookCan === true && a.data.stock.bookShown === 'self' && !('bookCan' in b.data.stock) && !('bookShown' in b.data.stock) && a.data.bookCan === true && a.data.bookShown === 'self' && !('bookCan' in b.data) && !('bookShown' in b.data);   // 2026-11-11 问954：问499 起公司领导 qBoot 多 bookCan／bookShown 两键（三本账标记），改前必须没有、改后必须是 true／'self'
      const BK3 = JSON.stringify(['self', '集采分公司', '物资贸易总部']);   // 公司领导三本账键（问499 之后 qBoot 多下发，改前必须没有）
      const psOk = bkOk && JSON.stringify(a.data.bookKeys) === BK3 && JSON.stringify(a.data.stock.bookKeys) === BK3 && !('bookKeys' in b.data) && !('bookKeys' in b.data.stock) && a.ok && !!a.data.stock && !!a.data.stock.pendStat && typeof a.data.stock.pendStat === 'object' && !('pendStat' in b.data.stock) && !('pendStat' in a.data);
      ok('e_bT', a.ok && a.data.fundSee === true && !('fundSee' in b.data) && psOk && noSO(a) && JSON.stringify(noSee(a)) === JSON.stringify(strip(dropSO(b))) && a.ok === b.ok, 'bT 除 fundSee:true、stock.pendStat 两键外逐字相同（' + (a.ok ? '' : a.msg) + '）');
      continue;
    }
    ok('e_' + who, noSO(a) && JSON.stringify(strip(a)) === JSON.stringify(strip(dropSO(b))) && a.ok === b.ok, who + ' 逐字相同（' + (a.ok ? '' : a.msg) + '）');
  }

  // 2026-10-03 审核 1635 K1：老版本快照（返修 A 前封的，没 board / kpi）不算就绪，按待周结走，不拿它出全 null 的钱还当已封
  console.log('⑥ 老版本快照（缺 board / kpi）按待周结');
  seed(true);
  await callOn(api, 'bE', 'qBoot', BOOT);
  const od = (S.uc_week_snap || [])[0];
  if (od) { delete od.board; delete od.kpi; }
  const f0 = await callOn(api, 'bE', 'qBoot', BOOT);
  const F0 = f0 && f0.ok ? f0.data : {}, fu = F0.unitCost || {};
  const sp3 = Object.keys((fu.rem && fu.rem.all) || {})[0];
  ok('f1', !!od && !!sp3 && F0.config && !('fundLimit' in F0.config) && !('used' in fu) && fu.rem.all[sp3].cost === null && MK.every(f => !(f in fu.board)),
    '缺 board / kpi 的旧快照 → fundDown、钱 null（' + JSON.stringify([F0.config, fu.used]) + '）');

  // 2026-10-03 审核 1640 甲：贸易分公司领导走公司领导路径（不取快照、不裁分批），qBoot 与公司领导逐字相同；电商领导照旧取快照（①～④）
  console.log('⑦ 贸易分公司领导＝公司领导');
  seed(); const ra = await callOn(api, 'bRa', 'qBoot', BOOT);
  seed(); const rn = await callOn(api, 'bR', 'qBoot', BOOT);
  seed(); const ta = await callOn(api, 'bT', 'qBoot', BOOT);
  ok('g1', ra.ok === true && JSON.stringify(strip(ra)) === JSON.stringify(strip(ta)) && !(S.uc_week_snap || []).length,
    '贸易分公司领导（bookAll 名单）qBoot 与公司领导逐字相同、没封单位快照（' + (ra.ok ? Object.keys(ra.data).length + ' 键' : ra.msg) + '）');
  // 2026-11-11 问954：问499 修补三——贸易分公司领导不在 bookAll 名单只得贸易本账，不得与公司领导相同（更严：钉死这一面）
  ok('g2', rn.ok === true && JSON.stringify(strip(rn)) !== JSON.stringify(strip(ta)) && rn.data.bookCan === false, '贸易分公司领导（无 bookAll）qBoot 只得贸易账，不与公司领导相同');
}

const IDX = 'cloudfunctions/api/index.js', UCWF = 'cloudfunctions/api/ucweek.js';
const CASES = [
  { id: 'B1', file: IDX, from: 'const sv = UCW.bootServe(live, doc);', to: "const sv = (function () { const i = live.inv; delete live.inv; return { ready: true, unitCost: live, unitCostInv: i }; })();", want: ['a1'] },
  { id: 'B2', file: 'cloudfunctions/api/proj.js', from: 'delete o.used; delete o.fb;', to: '/* 反证：不裁额度汇总 */', want: ['c1'] },
  { id: 'B3', file: UCWF, from: "cost: D ? ((s && typeof s.cost === 'number') ? s.cost : 0) : null", to: "cost: D ? ((s && typeof s.cost === 'number') ? s.cost : 0) : m[k].cost", want: ['d1'] },
  { id: 'B4', file: IDX, from: '{ week: week, fb: true, board: true, kpi: true, pre: pre }', to: '{ week: week, fb: true, pre: pre }', want: ['a3'] },
  { id: 'B5', file: UCWF, from: 'D = (doc && doc.board && doc.kpi) ? doc : null;', to: 'D = doc || null;', want: ['f1'] },
  { id: 'B6', file: 'cloudfunctions/api/orgunits.js', from: "const FULL_UNITS = [TOP_UNIT, '贸易分公司'];", to: 'const FULL_UNITS = [TOP_UNIT];', want: ['g1'] },
  // 2026-10-10 x1010：两键不进 KPI_MONEY → 单位领导拿实时到分数（a3 红）、待周结也照给实时（d1 红）
  { id: 'B7', file: UCWF, from: "'sale', 'cost', 'gross', 'gSale', 'pendSale', 'outSale',", to: "'sale', 'cost', 'gross', 'outSale',", want: ['a3', 'd1'] },
  // 2026-10-10 x1010：b1 只放行两键——再多下发一个 kpi 键须红
  // 2026-10-25 红基线 A2：pendStat 放给非额度角色（k、sE）须红
  { id: 'B9', file: 'cloudfunctions/api/index.js', from: 'if (!csuS && fundSeeOk(me) && pend.total > 0) {', to: 'if (pend.total > 0) {', want: ['e_k'] },   // 问1201：sE 改为集采分公司业务经理，集采账 pend 恒 0（csuS 直接回 total:0，不做应收类），此刀够不着 e_sE，反证只剩库管 e_k
  // 2026-10-28 问155-01：salesOpenid 放回下发须红（四处逐字比都要红）
  { id: 'B10', file: 'cloudfunctions/api/fieldreg.js', from: "INTERNAL_KEYS.push('salesOpenid');", to: '/* 反证：salesOpenid 照下发 */', want: ['b2', 'e_bT', 'e_k', 'e_sE'] },
  { id: 'B8', file: UCWF, from: "'sale', 'cost', 'gross', 'gSale', 'pendSale', 'outSale',", to: "'sale', 'cost', 'gross', 'gSale', 'pendSale', 'x513', 'outSale',", want: ['b1'] }
];
if (process.env.D513_CHILD) {
  main().then(() => { console.log('RES ' + JSON.stringify(R)); process.exit(0); }, e => { console.log('ERR ' + e.message); process.exit(2); });
} else {
  main().then(() => {
    console.log('\n反证');
    for (const c of CASES) {
      const o = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D513_CHILD: '1', D513_MUT: JSON.stringify(c) }), encoding: 'utf8' });
      const m = /RES (.*)/.exec(o.stdout || '');
      const res = m ? JSON.parse(m[1]) : null;
      const red = !!res && c.want.every(k => res[k] === false);
      console.log((red ? '  ✅ ' : '  ❌ ') + c.id + ' → ' + c.want.join('、') + ' 红' + (res ? '' : '（子进程没跑完：' + String(o.stdout).slice(-200) + '）'));
      if (!red) bad++;
    }
    console.log(bad ? '\n失败=' + bad : '\n全部通过 失败=0');
    process.exit(bad ? 1 : 0);
  }, e => { console.log('ERR ' + (e && e.stack)); process.exit(2); });
}
