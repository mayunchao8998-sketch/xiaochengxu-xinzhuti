// migrateLineIds0924 — 同步线 S3 5-1（2026-09-24，云会话代码）：历史单回填稳定键 vehicleId / lineId
// 规格-S3S4S6 §一之二：只回填**能唯一证明**的行——同一张单里（单号 + 车牌 + 规格 + 吨数）只对上一行的才给 lineId；
// 对不上唯一的（同单同车同规格同吨数多行）一律留空待核，**不按数组位置猜**。另一边（Mac 总表）的唯一性由 Mac 端配对时再核。
// 客户存货一张单规格不重复，按规格就是唯一；每张单没有 vehicleId 的补一个。已有的键一律不动。
//
// 用法（只能在云开发控制台「云端测试」里跑；小程序里调用一律拒绝）：
//   {}                          只读体检：出 willFix / manual 清单，一个字不写（先跑这个，结果报审核）
//   { key: 'MIG-LINE-GO' }      真写——还要同时满足：① 当前环境在 ENV_OK 白名单里（代码里空着，马超在测试环境演练时填测试环境 ID）；
//                               ② 库里有测试环境哨兵 config/_mig_sentinel_lineid（{ allow: true }，只在测试环境建）。线上真写要审核另批、另改白名单
// 每条写 keysMigratedAt，可查。部署后先在控制台把超时设成 60 秒；用完删掉此函数。
var cloud = require('wx-server-sdk');
var crypto = require('crypto');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
var db = cloud.database();
var _ = db.command;

var GO = 'MIG-LINE-GO';
var ENV_OK = [];   // 真写的环境白名单：空 = 哪儿都不许真写
var MISSING = [];
function looksAbsent(e) {
  var s = String((e && (e.errMsg || e.message)) || e || '');
  if (/document|文档/i.test(s)) return false;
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
function sid() { return crypto.randomBytes(6).toString('hex'); }
function w3(x) { return Number(x || 0).toFixed(3); }

// 一张单：算出要补的键（不改内容）；证明不了的进 manual
function plan(col, d) {
  var rows = col === 'orders' ? (d.items || []) : (d.rows || []);
  var field = col === 'orders' ? 'items' : 'rows';
  var keyOf = function (x) { return col === 'orders' ? [d.code, String(x.truck || d.truck || ''), String(x.spec || ''), w3(x.weight)].join('|') : String(x.spec || ''); };
  var cnt = {};
  rows.forEach(function (x) { if (x && !x.lineId) cnt[keyOf(x)] = (cnt[keyOf(x)] || 0) + 1; });
  var fixRows = 0, manual = [];
  var next = rows.map(function (x, i) {
    if (!x || x.lineId) return x;
    if (cnt[keyOf(x)] === 1) { fixRows++; return Object.assign({}, x, { lineId: 'l' + sid() }); }
    manual.push({ col: col, code: String(d.code || d._id), row: i + 1, why: col === 'orders' ? '同单同车同规格同吨数有 ' + cnt[keyOf(x)] + ' 行，分不出' : '同单同规格多行' });
    return x;
  });
  var needV = !d.vehicleId;
  return { field: field, next: next, fixRows: fixRows, needV: needV, manual: manual };
}

exports.main = async function (event) {
  MISSING = [];
  if (cloud.getWXContext().OPENID) return { ok: false, msg: '此函数只能在云开发控制台运行' };
  var key = String((event && event.key) || '');
  var apply = key === GO;
  if (apply) {
    var env = String(cloud.getWXContext().ENV || '');
    if (ENV_OK.indexOf(env) < 0) return { ok: false, msg: '这个环境不在真写白名单里（' + env + '），只能空跑 {}' };
    var sg = await db.collection('config').doc('_mig_sentinel_lineid').get().catch(function () { return null; });
    if (!(sg && sg.data && sg.data.allow === true)) return { ok: false, msg: '没有测试环境哨兵 config/_mig_sentinel_lineid，不真写' };
  }
  var rep = { mode: apply ? 'apply' : 'dry-run', willFix: { orders: 0, custstock: 0, rows: 0, vehicles: 0 }, fixed: 0, manual: [], missing: MISSING };
  var cols = [['orders', 'orders'], ['customer_stock_jobs', 'custstock']];
  for (var c = 0; c < cols.length; c++) {
    var col = cols[c][0], tag = cols[c][1];
    var docs = await all(col, { _id: _.exists(true) });
    for (var i = 0; i < docs.length; i++) {
      var d = docs[i];
      var p = plan(col === 'orders' ? 'orders' : 'custstock', d);
      rep.manual = rep.manual.concat(p.manual);
      if (!p.fixRows && !p.needV) continue;
      rep.willFix[tag]++; rep.willFix.rows += p.fixRows; if (p.needV) rep.willFix.vehicles++;
      if (!apply) continue;
      var data = { keysMigratedAt: db.serverDate() };
      if (p.fixRows) data[p.field] = p.next;
      if (p.needV) data.vehicleId = 'v' + sid();
      // 只在键还没有的时候写（并发下别人刚补过的不覆盖）；不加 rev（不是业务改动）
      var w = await db.collection(col).where({ _id: d._id, keysMigratedAt: _.exists(false) }).update({ data: data });
      rep.fixed += (w && w.stats && w.stats.updated) || 0;
    }
  }
  return { ok: true, report: rep };
};
