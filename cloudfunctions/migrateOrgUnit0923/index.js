// migrateOrgUnit0923 — 一次性迁移：老单、老计划按业务经理的所属单位补 orgUnit（2026-09-23 待办 1.7，D9）
// **依赖 migrateSalesOwner0923 先跑**：它先把只有名字的老单补上 salesOpenid，这里才认得出是哪个业务经理。
//
// 规则：单据 / 计划有 salesOpenid → 找到这个业务经理账号 → 他的 orgUnit 在 27 项里 → 写上，
// 加 orgUnitFrom:'sales' + orgUnitAt（可撤）。没有业务经理的（纯入库、客户存货）不动——它们归「公司领导」范围。
// 业务经理查不到、他还没填所属单位、单位不在 27 项里的，列清单不猜，运维人工补。
// 待审批的申请（requests）没有 orgUnit 的，按它挂的那张单 / 计划补（同一次跑，单和计划先补完再补申请）。
//
// 用法（只能在云开发控制台「云端测试」里跑；小程序里调用一律拒绝）：
//   {}                        只读体检：出数量和清单，一个字不写（先跑这个，结果报审核）
//   { key: 'MIG-UNIT-GO' }    真写
//   { key: 'MIG-UNIT-UNDO' }  撤销：把带 orgUnitFrom 的 orgUnit 清掉
// 部署后先在控制台把超时设成 60 秒；用完删掉此函数。
var cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
var db = cloud.database();
var _ = db.command;

var GO = 'MIG-UNIT-GO', UNDO = 'MIG-UNIT-UNDO';
// 与 miniprogram/utils/orgunits.js 同一张表（这里不 require，免得一次性函数带依赖）
var ORG_UNITS = ['物资贸易总部','电商分公司','租赁分公司','贸易分公司','集采分公司','建材分公司','仓储物流分公司','国贸分公司','华东分公司','华南分公司','天津分公司','西北分公司','山西建投智慧物联科技有限公司','山晋国际贸易（海南）有限公司','公司领导','综合办公室','财务资产部','法务合规部','商务经营部','资源供应部','资金管理部','审计风控部','技术研发中心','集采中心合规管理科','集采中心招标服务科','集采中心综合业务科','集采中心资源管理科'];

// 2026-09-24 E8 审查（审核）：集合不存在（线上还没建 customer_stock_jobs / ledger 这类）不报错——当 0 条，报表 missing 里写明「集合不存在」，别的集合照跑
var MISSING = [];
function looksAbsent(e) {
  var s = String((e && (e.errMsg || e.message)) || e || '');
  if (/document|文档/i.test(s)) return false;   // 同 api _looksAbsent：只认集合级信号
  return /collection.*not exist|502005|COLLECTION_NOT_EXIST|集合不存在/i.test(s);
}
async function all(col, where) {
  var out = [], skip = 0;
  for (;;) {
    var r;
    // 2026-09-26 审核 5el ⑤ 77b：skip 翻页一律带 orderBy('_id') 兜底排序（不排序两页之间顺序不定，会漏会重）
    try { r = await db.collection(col).where(where).orderBy('_id', 'asc').skip(skip).limit(100).get(); }
    catch (e) { if (looksAbsent(e)) { if (MISSING.indexOf(col) < 0) MISSING.push(col); return out; } throw e; }
    out = out.concat(r.data || []);
    if (!r.data || r.data.length < 100) break;
    skip += 100;
  }
  return out;
}
function label(d) { return d.code || d.schemeCode || d.orderCode || d._id; }

exports.main = async function (event) {
  MISSING = [];
  if (cloud.getWXContext().OPENID) return { ok: false, msg: '此函数只能在云开发控制台运行' };
  var key = String((event && event.key) || '');
  var apply = key === GO;

  if (key === UNDO) {
    var rep0 = { mode: 'undo', reverted: 0 };
    var cols = ['orders', 'plans', 'requests'];
    for (var c0 = 0; c0 < cols.length; c0++) {
      var r0 = await db.collection(cols[c0]).where({ orgUnitFrom: _.exists(true) })
        .update({ data: { orgUnit: '', orgUnitFrom: _.remove(), orgUnitAt: _.remove() } });
      rep0.reverted += (r0 && r0.stats && r0.stats.updated) || 0;
    }
    return { ok: true, report: rep0 };
  }

  // 业务经理账号 → 所属单位（账号三种写法都认，同 api.findMe）
  var sales = await all('users', { role: 'sales' });
  var unitOf = {};
  sales.forEach(function (u) {
    [u._openid, u.uid, u.oldOpenid].filter(Boolean).forEach(function (id) { unitOf[String(id)] = u; });
  });

  var rep = { mode: apply ? 'apply' : 'dry-run', total: 0, willFix: 0, fixed: 0, noSales: 0, byUnit: {},
    skip: { userNotFound: [], noUnit: [], badUnit: [] }, requests: { willFix: 0, fixed: 0, noSource: 0 } };
  var filled = {};   // 本次补上的 单/计划 _id → 单位（给申请用）
  var cols2 = ['orders', 'plans'];
  for (var c = 0; c < cols2.length; c++) {
    var col = cols2[c];
    var docs = (await all(col, { voided: _.neq(true) })).filter(function (d) { return !String(d.orgUnit || ''); });
    for (var i = 0; i < docs.length; i++) {
      var d = docs[i]; rep.total++;
      var oid = String(d.salesOpenid || '');
      if (!oid) { rep.noSales++; continue; }   // 没业务经理：归公司领导范围，不动
      var tag = col + ' ' + label(d);
      var u = unitOf[oid];
      if (!u) { rep.skip.userNotFound.push(tag); continue; }
      var unit = String(u.orgUnit || '');
      if (!unit) { rep.skip.noUnit.push(tag + '「' + (u.name || '') + '」'); continue; }
      if (ORG_UNITS.indexOf(unit) < 0) { rep.skip.badUnit.push(tag + '「' + unit + '」'); continue; }
      rep.willFix++;
      rep.byUnit[unit] = (rep.byUnit[unit] || 0) + 1;
      filled[String(d._id)] = unit;
      if (!apply) continue;
      var cond = { _id: d._id };
      cond.orgUnit = d.orgUnit === undefined ? _.exists(false) : d.orgUnit;   // 两次之间有人写了就不覆盖
      var w = await db.collection(col).where(cond).update({ data: { orgUnit: unit, orgUnitFrom: 'sales', orgUnitAt: db.serverDate() } });
      if (w && w.stats && w.stats.updated === 1) rep.fixed++;
    }
  }
  // 待审的申请：按挂的单 / 计划补
  var reqs = (await all('requests', { status: 'pending' })).filter(function (q) { return !String(q.orgUnit || ''); });
  for (var k = 0; k < reqs.length; k++) {
    var q = reqs[k];
    var src = String(q.orderId || q.planId || '');
    var unit2 = filled[src] || '';
    if (!unit2 && src) {
      var colQ = q.orderId ? 'orders' : 'plans';
      var sr = await db.collection(colQ).doc(src).get().catch(function () { return null; });
      unit2 = String((sr && sr.data && sr.data.orgUnit) || '');
    }
    if (!unit2) { rep.requests.noSource++; continue; }
    rep.requests.willFix++;
    if (!apply) continue;
    var w2 = await db.collection('requests').where({ _id: q._id, status: 'pending' }).update({ data: { orgUnit: unit2, orgUnitFrom: 'sales', orgUnitAt: db.serverDate() } });
    if (w2 && w2.stats && w2.stats.updated === 1) rep.requests.fixed++;
  }
  rep.missing = MISSING.map(function (c) { return c + '：集合不存在（按 0 条算）'; });
  return { ok: true, report: rep };
};
