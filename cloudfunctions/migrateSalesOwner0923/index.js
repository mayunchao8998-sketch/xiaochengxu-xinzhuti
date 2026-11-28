// migrateSalesOwner0923 — 一次性迁移：老单只有业务经理名字、没有 salesOpenid 的，补上账号归属
// 2026-09-23 待办 0.9（用户定 D3）：业务经理从此只按 salesOpenid 认单，不再按名字。
// 不迁移的话，上线当天业务经理就看不到自己的老单。
//
// 只处理一种情况：salesManager 名字（去空格）在业务经理里**全表恰好一个同名、且在职** → 写他的账号。
// 重名、离职、查不到、账号没认领的一律不猜，列进清单给运维人工补。
// 每条写 salesMigratedFrom:'name' + salesMigratedAt，可撤。
//
// 用法（只能在云开发控制台「云端测试」里跑；小程序里调用一律拒绝）：
//   {}                          只读体检：出数量和清单，一个字不写（先跑这个，结果报审核）
//   { key: 'MIG-SALES-GO' }     真写
//   { key: 'MIG-SALES-UNDO' }   撤销：把带 salesMigratedFrom:'name' 的 salesOpenid 清掉
// 部署后先在控制台把超时设成 60 秒；用完删掉此函数。
var cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
var db = cloud.database();
var _ = db.command;

var GO = 'MIG-SALES-GO', UNDO = 'MIG-SALES-UNDO';
var COLS = ['orders', 'plans'];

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
function label(d) { return d.code || d.schemeCode || d._id; }

exports.main = async function (event) {
  MISSING = [];
  // 调用者校验：小程序端调用一定带 OPENID；控制台云端测试没有。有 OPENID 就拒，防止任何用户从前端触发。
  if (cloud.getWXContext().OPENID) return { ok: false, msg: '此函数只能在云开发控制台运行' };
  var key = String((event && event.key) || '');
  var apply = key === GO, undo = key === UNDO;

  if (undo) {
    var rep0 = { mode: 'undo', reverted: 0 };
    for (var c0 = 0; c0 < COLS.length; c0++) {
      var r0 = await db.collection(COLS[c0]).where({ salesMigratedFrom: 'name' })
        .update({ data: { salesOpenid: '', salesMigratedFrom: _.remove(), salesMigratedAt: _.remove() } });
      rep0.reverted += (r0 && r0.stats && r0.stats.updated) || 0;
    }
    return { ok: true, report: rep0 };
  }

  // 业务经理名册：按名字分组，看同名几个、在不在职
  var sales = await all('users', { role: 'sales' });
  var byName = {};
  sales.forEach(function (u) {
    var n = String(u.name || '').trim(); if (!n) return;
    (byName[n] = byName[n] || []).push(u);
  });

  var rep = { mode: apply ? 'apply' : 'dry-run', total: 0, willFix: 0, fixed: 0,
    byManager: {}, skip: { noName: 0, notFound: [], dupName: [], inactive: [], noAccount: [] } };
  for (var c = 0; c < COLS.length; c++) {
    var col = COLS[c];
    var docs = (await all(col, { salesManager: _.exists(true) }))
      .filter(function (d) { return !String(d.salesOpenid || ''); });
    for (var i = 0; i < docs.length; i++) {
      var d = docs[i]; rep.total++;
      var nm = String(d.salesManager || '').trim();
      var tag = col + ' ' + label(d) + '「' + nm + '」';
      if (!nm) { rep.skip.noName++; continue; }
      var hit = byName[nm] || [];
      var act = hit.filter(function (u) { return u.status === 'active'; });
      if (!hit.length) { rep.skip.notFound.push(tag); continue; }
      // 2026-09-23 审核收紧：全表同名超过一个（不论在职离职）一律不补——「一在职一离职」时老单可能是离职那个做的，
      // 补给在职的就是模糊配对。只有全表恰好一个同名、且他在职才补。
      if (hit.length > 1) { rep.skip.dupName.push(tag); continue; }
      if (!act.length) { rep.skip.inactive.push(tag); continue; }
      var u = act[0];
      // 与 api.findMe 认人口径一致：_openid 优先，搬家账号认领后是 uid，都没有就是老小程序的 oldOpenid
      var oid = String(u._openid || u.uid || u.oldOpenid || '');
      if (!oid) { rep.skip.noAccount.push(tag); continue; }
      rep.willFix++;
      rep.byManager[nm] = (rep.byManager[nm] || 0) + 1;
      if (!apply) continue;
      // 条件带「salesOpenid 仍是读到时的空值」：两次之间有人认领了就不覆盖。
      // 字段不存在用 exists(false)，存在但为空串/null 就按原值等值匹配
      var cond = { _id: d._id };
      cond.salesOpenid = d.salesOpenid === undefined ? _.exists(false) : d.salesOpenid;
      var w = await db.collection(col).where(cond)
        .update({ data: { salesOpenid: oid, salesMigratedFrom: 'name', salesMigratedAt: db.serverDate() } });
      if (w && w.stats && w.stats.updated === 1) rep.fixed++;
    }
  }
  rep.missing = MISSING.map(function (c) { return c + '：集合不存在（按 0 条算）'; });
  return { ok: true, report: rep };
};
