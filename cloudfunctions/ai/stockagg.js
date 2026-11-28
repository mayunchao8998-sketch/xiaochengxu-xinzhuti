// 现货与占用：一次聚合读完（2026-09-26 审核 5el / 5em 第 77b 条）。
// api、ai 两份逐字一致（preflight【十二】镜像核）——客户现货页、提交 / 审批的库存闸、AI 客户现货同一个读法、同一个口径。
// 原来占用按计划翻页读：翻页中途有人改状态，批前、批后两道再核各在页界漏一张，隔离复现出超卖 0.5 吨。
// 聚合一次调用就是一个时点的结果，没有页界；组数到上限（规格数）就失败关闭。
const GROUP_MAX = 1000;
// 2026-10-03 V1-1 A2-2（Codex 任务书 §2 A2-2，审核 10-03）：聚合仍按原始 spec 分组（库里存的是原串），读回来后再按共享规格键
//   specKey（shared/speckey.js 生成的镜像）合并——「Φ20×12000」「Ф20х12000」「Φ２０×１２０００」「Φ20×12000mm」是同一堆货，
//   原来各成一组，占用和结存精确键相减就失配（占用扣不到、结存虚高）。返回的 map / 列表都**按键**；
//   原规格只留作显示（disp：同键里吨数最大的那个原串，同吨按字典序）和审计（variants 全部原串）。调用方查表一律 SA.key(原串)。
const { specKey, isCoil, coilNet, coilExcess } = require('./speckey.js');
const { isConsignUnit } = require('./orgunits.js');   // 问363：内部寄存单位（集采分公司、物资贸易总部）的出库以闻喜库填的数为准
const { bjDay, ymdOk } = require('./bjday.js');   // 2026-10-10 用户令「未来单不算在库」：结存只计业务日 ≤ 今天北京日（asOf 给了按 asOf）的入库、出库
// 2026-10-03 190补 3（审核 190 核后意见）：规格键为空的脏串（空串、只有空白或单位等）不再丢——键记成「\u0000＋原串」，
//   各原串各成一行、用原串显示、查表也按原串对上（同 bbfdfa3 按原串聚合时的结果）；\u0000 开头的键不会和任何正常规格键相撞
const RAW = '\u0000';
// 2026-10-03 193 尾巴（2）（审核 86ee033 核后意见）：原串里的 \u0000 先去掉再算键——不然「\u0000＋xx」样的脏串能造出和空键行一样的键
function key(s) { const raw = String(s === null || s === undefined ? '' : s).replace(/\u0000/g, ''); return specKey(raw) || (RAW + raw); }
// 同键选显示原串：|吨| 大的优先，一样大按字典序，结果与读回顺序无关
function pickDisp(cur, raw, w) {
  if (!cur) return { s: raw, w: Math.abs(w) };
  const aw = Math.abs(w);
  if (aw > cur.w + 1e-9 || (Math.abs(aw - cur.w) <= 1e-9 && raw < cur.s)) return { s: raw, w: aw };
  return cur;
}
// 2026-10-03 190补 2：闻喜库看库存的显示串固定取同键里最早入库的原串（入库日早的优先；同日按字典序；没入过库的排最后、彼此按字典序），
//   吨数怎么变都不换写法。只给闻喜库页签用（first 字段）；客户现货等仍用上面的 disp，本件不动
function pickFirst(cur, raw, fin) {
  const d = (fin === null || fin === undefined || fin === '') ? null : String(fin);
  if (!cur) return { s: raw, d: d };
  const later = function (a, b) { return a === null ? b !== null : (b !== null && a > b); };   // a 比 b 晚（null 视为最晚）
  if (later(cur.d, d) || (cur.d === d && raw < cur.s)) return { s: raw, d: d };
  return cur;
}
// 占用口径（同返修 70 occupiesStock）：锁货锁价批准（locked）+ 出单中还没建出库单（issuing、没有 orderId、待审批 / 已批准）；直发不占
function occMatch(_, excludeId, owner) {
  const parts = [
    ownerQ(_, owner),
    { mode: _.neq('direct') },
    _.or([
      { status: 'locked' },
      _.and([{ issuing: true }, { status: _.in(['pending', 'approved']) }, _.or([{ orderId: _.exists(false) }, { orderId: '' }, { orderId: null }])])
    ])
  ];
  if (excludeId) parts.push({ _id: _.neq(String(excludeId)) });
  return _.and(parts);
}
// 2026-10-14 寄存货并进主流程：货源归属 stockOwner（单据与计划上；缺或空＝自营，否则＝寄存单位全称）。
//   自营口径（owner 不给 / 空）**只认没有归属的单**——寄存货不混进自营结存与占用；给了单位名就只认那个单位的。两边各算各的，不相加。
function ownerQ(_, owner) {
  const o = typeof owner === 'string' ? owner : '';
  return o ? { stockOwner: o } : _.or([{ stockOwner: _.exists(false) }, { stockOwner: _.in(['', null]) }]);
}
// 2026-11-01 问363（用户：出库最后必须以闻喜库为准）：内部寄存单位的出库单，闻喜库填完（wxStatus 待库管确认／已完成，或库管已确认）才算真出库、按闻喜库填的数核减；
//   没填的不算出库，只按批准后的计划数占用（见 reservedBySpec）。「库存在领导审批完才核减」口径不变——审批只让它占用，核减等闻喜库。
function wxFilled(_) { return _.or([{ wxStatus: _.in(['kconfirm', 'done']) }, { wbConfirmed: true }]); }
function outFilledOnly(_, owner) { return isConsignUnit(owner) ? [_.or([{ mode: 'in' }, wxFilled(_)])] : []; }
function tooMany(n, what) { if (n >= GROUP_MAX) { const e = new Error(what + '按规格超过 ' + GROUP_MAX + ' 组，没读全'); e.tooMany = true; throw e; } }
// 规格键 → { w: 吨（三位）, p: 件, spec: 显示原串, variants: [原串…] }；读失败照实抛（调用方失败关闭）
async function reservedBySpec(db, excludeId, owner) {
  const _ = db.command, $ = _.aggregate;
  const r = await db.collection('plans').aggregate()
    .match(occMatch(_, excludeId, owner))
    .unwind('$rows')
    .group({ _id: '$rows.spec', w: $.sum('$rows.weight'), p: $.sum('$rows.pieces') })
    .limit(GROUP_MAX).end();
  const plist = (r && r.list) || [];
  tooMany(plist.length, '占用');
  // 2026-10-11 未来出库单占用（审核令，演练 d1760）：结存只计业务日 ≤ 今天的单（d1506），日期在今天之后的未作废出库单还没减结存，
  //   同规格的货不能被再卖一次——这里按规格把它们并进占用（plans 先读、orders 后读：两次读之间计划刚转成出库单只会双算、偏保守，不会漏）。
  //   日期到了该单进结存（stockBySpec）、退出这里（date > 今天不再成立），不会双算；date 缺失的单照旧只进结存。excludeId＝出库单上的 planId，改自己那张计划不自挡。
  const today = bjDay(Date.now());
  const ro = await db.collection('orders').aggregate()
    .match(_.and([{ voided: _.neq(true), mode: 'out', date: _.gt(today) }, ownerQ(_, owner)].concat(excludeId ? [{ planId: _.neq(String(excludeId)) }] : [])))
    .unwind('$items')
    .group({ _id: '$items.spec', w: $.sum('$items.weight'), p: $.sum('$items.pieces') })
    .limit(GROUP_MAX).end();
  let olist = (ro && ro.list) || [];
  tooMany(olist.length, '未来出库占用');
  if (isConsignUnit(owner)) {   // 问363：已批准、闻喜库还没填的出库单按计划数占用（日期在今天之后的上面已算，这里只收 ≤ 今天或没日期的，不双算）
    const ru = await db.collection('orders').aggregate()
      .match(_.and([{ voided: _.neq(true), mode: 'out' }, ownerQ(_, owner), _.or([{ date: _.lte(today) }, { date: _.exists(false) }, { date: _.in(['', null]) }]), { wxStatus: _.nin(['kconfirm', 'done']), wbConfirmed: _.neq(true) }].concat(excludeId ? [{ planId: _.neq(String(excludeId)) }] : [])))
      .unwind('$items')
      .group({ _id: '$items.spec', w: $.sum('$items.weight'), p: $.sum('$items.pieces') })
      .limit(GROUP_MAX).end();
    const ulist = (ru && ru.list) || [];
    tooMany(ulist.length, '待闻喜库填数的出库占用');
    olist = olist.concat(ulist);
  }
  const byRaw = {};
  plist.concat(olist).forEach(function (x) {
    const raw = String(x._id || '');
    if (!byRaw[raw]) byRaw[raw] = { _id: raw, w: 0, p: 0 };
    byRaw[raw].w += Number(x.w) || 0;
    byRaw[raw].p += Number(x.p) || 0;
  });
  const list = Object.keys(byRaw).map(function (k) { return byRaw[k]; });
  const m = {}, disp = {};
  list.forEach(function (x) {
    const raw = String(x._id || ''), k = key(raw);
    if (!raw) return;   // 190补 3：占用里原串为空的照旧版丢（bbfdfa3 reservedBySpec 即如此）；非空但键为空的按原串单列
    if (!m[k]) m[k] = { w: 0, p: 0, spec: raw, variants: [], raw: {} };
    const coil = isCoil(raw);   // 2026-10-25 问139：盘螺不设件数，计划上的件数不参与占用
    m[k].raw[raw] = { w: Number((Number(x.w) || 0).toFixed(3)), p: coil ? 0 : Math.max(0, Math.round(Number(x.p) || 0)) };
    m[k].w += Number(x.w) || 0;
    m[k].p += coil ? 0 : (Number(x.p) || 0);
    if (m[k].variants.indexOf(raw) < 0) m[k].variants.push(raw);
    disp[k] = pickDisp(disp[k], raw, Number(x.w) || 0);
  });
  Object.keys(m).forEach(function (k) {
    m[k].w = Number(m[k].w.toFixed(3));
    m[k].p = Math.max(0, Math.round(m[k].p));
    m[k].spec = disp[k].s;
    m[k].variants.sort();
  });
  return m;
}
// 结存行补 left（吨，盘螺在 COIL_TOL 内归 0、出多于入也归 0 不显示负数）、pcs（件；盘螺不设件数，一律 null）；行形 { _id, inW, outW, inP, outP }
function withLeft(r) {
  r.left = coilNet(r._id, r.inW, r.outW);
  if (isCoil(r._id)) {
    // 2026-10-25 问139：盘螺以库房实出为准、不设件数。看板首屏冻结（d869），前端仍按 inW−outW 算——把下发的 outW 改成与 left 自洽（原始合计留 rawOutW），件数一律不带；
    //   出库吨超过入库吨 1‰（问973；旧 1%）的部分不丢，记在 poundDiff（吨，正数），由 coilPoundDiffs 单列进库存对账差异「盘螺磅差」
    r.pcs = null;
    const nw = Number(((Number(r.inW) || 0) - r.left).toFixed(3));
    if (nw !== Number(r.outW)) r.rawOutW = r.outW;
    r.outW = nw;
    r.inP = null; r.outP = null;
    r.poundDiff = coilExcess(r._id, r.inW, r.rawOutW === undefined ? r.outW : r.rawOutW);
  } else {
    r.pcs = (Number(r.inP) || 0) - (Number(r.outP) || 0);   // 非盘螺：与原 inP − outP 完全一致
  }
  return r;
}
// 库存对账差异「盘螺磅差」：盘螺某规格库房实出吨超过入库吨 1‰ 以上的部分（吨，三位）及涉及的出库单号；结存已按 0 显示，这里单列、不丢。读失败照实抛
async function coilPoundDiffs(db, owner) {
  const _ = db.command, list = await stockBySpec(db, undefined, owner);
  const hit = list.filter(function (r) { return r.poundDiff > 0; });
  const out = [];
  for (let i = 0; i < hit.length; i++) {
    const r = hit[i];
    const q = await db.collection('orders').where(_.and([{ voided: _.neq(true), mode: 'out' }, _.or(r.variants.map(function (v) { return { 'items.spec': v }; })), ownerQ(_, owner)])).field({ code: true, date: true, items: true }).limit(100).get();
    const codes = ((q && q.data) || []).filter(function (o) { return (o.items || []).some(function (it) { return key(it.spec) === r.key && Number(it.weight) > 0; }); })
      .sort(function (a, b) { return String(a.date || '') < String(b.date || '') ? -1 : 1; }).map(function (o) { return String(o.code || o._id || ''); });
    out.push({ kind: 'coilPound', kindText: '盘螺出超入', spec: r._id, key: r.key, weight: r.poundDiff, inW: Number((Number(r.inW) || 0).toFixed(3)), outW: Number((Number(r.rawOutW) || 0).toFixed(3)), codes: codes });
  }
  return out;
}
// [{ _id: 显示原串, key: 规格键, variants, inW, outW, inP, outP }]（入库、出库；直发不进库；同键已合并）；读失败照实抛
async function stockBySpec(db, asOf, owner) {
  const _ = db.command, $ = _.aggregate;
  const today = bjDay(Date.now()), cut = (ymdOk(asOf) && asOf <= today) ? asOf : today;   // asOf 在今天之后的也按今天
  const r = await db.collection('orders').aggregate()
    .match({ voided: _.neq(true), mode: _.in(['in', 'out']) })
    .match(_.and([_.or([{ date: _.lte(cut) }, { date: _.exists(false) }, { date: _.in(['', null]) }]), ownerQ(_, owner)].concat(outFilledOnly(_, owner))))   // 日期在截止日之后的单不进结存；没有日期的照旧算；内部寄存单位的出库只认闻喜库填完的（问363）
    .unwind('$items')
    .group({
      _id: '$items.spec',
      inW:  $.sum($.cond({ if: $.eq(['$mode', 'in']),  then: '$items.weight', else: 0 })),
      outW: $.sum($.cond({ if: $.eq(['$mode', 'out']), then: '$items.weight', else: 0 })),
      inP:  $.sum($.cond({ if: $.eq(['$mode', 'in']),  then: '$items.pieces', else: 0 })),
      outP: $.sum($.cond({ if: $.eq(['$mode', 'out']), then: '$items.pieces', else: 0 })),
      fin:  $.min($.cond({ if: $.eq(['$mode', 'in']),  then: '$date', else: null }))   // 190补 2：这个原串最早的入库日（没入过库为 null）
    })
    .limit(GROUP_MAX).end();
  const list = (r && r.list) || [];
  tooMany(list.length, '结存');
  const m = {}, disp = {}, first = {}, order = [];
  list.forEach(function (x) {
    const raw = String(x._id || ''), k = key(raw);   // 190补 3：键为空的不丢，按原串单列（旧版按原串聚合，空串也是一行）
    if (!m[k]) { m[k] = { _id: raw, key: k, variants: [], inW: 0, outW: 0, inP: 0, outP: 0 }; order.push(k); }
    ['inW', 'outW', 'inP', 'outP'].forEach(function (f) { m[k][f] += Number(x[f]) || 0; });
    if (m[k].variants.indexOf(raw) < 0) m[k].variants.push(raw);
    disp[k] = pickDisp(disp[k], raw, Number(x.inW) || 0);
    first[k] = pickFirst(first[k], raw, x.fin);
  });
  // 2026-10-25 问139：left 是盘螺过磅误差口径（speckey.COIL_TOL）后的结存吨，出多于入归 0；盘螺不设件数（pcs null）
  return order.sort().map(function (k) { m[k]._id = disp[k].s; m[k].first = first[k].s; m[k].variants.sort(); return withLeft(m[k]); });
}
// 规格键 → 结存吨（三位）。api 的 stockLeftBySpec 用这一份（原来自己聚合、到 1000 组不报错静默截断）
function leftByKey(stockList) {
  const m = {};
  (stockList || []).forEach(function (r) { m[r.key || key(r._id)] = typeof r.left === 'number' ? r.left : coilNet(r._id, r.inW, r.outW); });
  return m;
}
// 旧形状（原串 → { w, p }，各原串各算各的）：只给看板 actQBoot 的「已锁 X 吨」用——库存页按原串查，本件不动库存页（A2-2 只改计算），合并后的口径另报审核
function rawShape(reserved) {
  const out = {};
  Object.keys(reserved || {}).forEach(function (k) { const r = reserved[k].raw || {}; Object.keys(r).forEach(function (s) { out[s] = r[s]; }); });
  return out;
}
// 2026-10-10 F2 A2：看板「已锁 X 吨」的新形状（原串 → { w, p }，同 rawShape），但按规格键合并：同一堆货的各种写法占用合计，挂在结存行的显示串上（同 stockBySpec 的 disp：同键里入库吨最大的原串，同吨按字典序）。
//   看板规格行按原串逐行查表，合并值只落在这一个显示行上、不重复计；该键没有结存行（specAgg 里没有）的占用仍按原串各留各的。specAgg＝qStock 的 [{ _id: 原串, inW, … }]，不另读库
function boardShape(reserved, specAgg) {
  const disp = {};
  (specAgg || []).forEach(function (r) { const raw = String((r && r._id) || ''); if (!raw) return; const k = key(raw); disp[k] = pickDisp(disp[k], raw, Number(r.inW) || 0); });
  const out = {};
  Object.keys(reserved || {}).forEach(function (k) {
    const rv = reserved[k], d = disp[k];
    if (d) { out[d.s] = { w: Number(Number(rv.w).toFixed(3)), p: Math.max(0, Math.round(Number(rv.p) || 0)) }; return; }
    const r = rv.raw || {}; Object.keys(r).forEach(function (s) { out[s] = r[s]; });
  });
  return out;
}
// 客户看的「可用」= 结存 − 占用；只发有货的规格；「已锁」和扣的是同一次读
function guestView(stockList, reserved) {
  const specs = (stockList || []).map(function (r) {
    const spec = String(r._id || '');
    const rv = reserved[r.key || key(spec)] || { w: 0, p: 0 };
    return { spec: spec, left: Number((((r.inW || 0) - (r.outW || 0)) - rv.w).toFixed(3)), pieces: isCoil(spec) ? null : Math.max(0, ((r.inP || 0) - (r.outP || 0)) - rv.p) };
  }).filter(function (s) { return s.left > 0.0005; });
  const locked = Object.keys(reserved).map(function (k) {
    return { spec: reserved[k].spec || k, weight: Number(reserved[k].w.toFixed(3)), pieces: isCoil(reserved[k].spec || k) ? null : Math.max(0, Math.round(reserved[k].p)) };
  }).filter(function (x) { return x.weight > 0.0005 || x.pieces > 0; });
  return { specs: specs, locked: locked };
}
module.exports = { ownerQ: ownerQ, GROUP_MAX: GROUP_MAX, key: key, occMatch: occMatch, reservedBySpec: reservedBySpec, stockBySpec: stockBySpec, coilPoundDiffs: coilPoundDiffs, withLeft: withLeft, coilNet: coilNet, leftByKey: leftByKey, rawShape: rawShape, boardShape: boardShape, guestView: guestView };
