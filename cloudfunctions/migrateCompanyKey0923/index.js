// migrateCompanyKey0923 — 一次性迁移（2026-09-23 I8 根治，隔离审查员 iso1 复现）：客户单据写上「提交当时是哪家公司的」companyKey。
// 为什么：客户侧原来按「提交人 openid ∈ 本公司成员」认单——员工被移除后用同一个微信加入别家公司，他名下的单整体跟人搬走
// （新公司看得到、用得到原公司的货，原公司自己反而看不到）。根治后客户侧按单据上的 companyKey 认，这里给老单补上。
//
// 依据（审核 09-23 定）：**主依据是提交人账号**——单据的提交人 openid（plans._openid / jobs.customerOpenid）→ 这个客户账号的 companyKey。
//   上线前线上没有被移除 / 驳回 / 重新加入过的客户账号，此刻提交人的 companyKey 就是当时的公司；但迁移里照样逐个核：
//   提交人账号 removed / rejected / canceled、有加入或变更痕迹（joinTime / removedAt / companyKeyChangedAt / prevCompanyKey）的，不用这条依据，进人工清单。
//   单上的公司名称（jobs.company / plans.customerName）**只做交叉核对**：同一家公司名称写法可能有好几种，名称对不上 companyKey 的不写、进人工清单。
//   customer_stock_ledger ← 所挂 job（jobId）回填好的 companyKey；orders ← 所挂客户计划回填好的 companyKey。
//   业务经理自己录的计划（_openid 不是客户账号）不补，列清单。
// 认不出的（单上没写公司、挂的计划 / job 找不到）列清单不猜，运维人工核。已有 companyKey 的一律不动。
//
// 用法（只能在云开发控制台「云端测试」里跑；小程序里调用一律拒绝）：
//   {}                       只读体检（dry-run）：出统计和抽样，一个字不写——**先跑这个，结果报审核**
//   { key: 'MIG-COKEY-GO' }   真写（写 companyKey + companyKeyFrom:'mig0923' + companyKeyAt，可撤）
//   { key: 'MIG-COKEY-UNDO' } 撤销：只清本函数写的（带 companyKeyFrom:'mig0923' 的）
// 部署后先在控制台把超时设成 60 秒；用完删掉此函数。
var cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
var db = cloud.database();
var _ = db.command;

var GO = 'MIG-COKEY-GO', UNDO = 'MIG-COKEY-UNDO', FROM = 'mig0923';
var COLS = ['customer_stock_jobs', 'customer_stock_ledger', 'plans', 'orders'];

// 与 api/index.js normCompanyKey 逐字一致（这里不 require，免得一次性函数带依赖）
function normCompanyKey(str) {
  var x = String(str == null ? '' : str);
  // 2026-09-24 隔离复查 ③：先 NFKC，再去掉组合附加符（\p{Mn}，含变体选择符）和半角韩文填充 U+FFA0（同 api）
  x = x.normalize('NFKC').replace(/[\p{Mn}\p{Me}\p{Cc}\p{Co}\uFFA0]/gu, '');   // 返修单 9：再去掉控制符 Cc、私用区 Co、包围符 Me；繁简不归一
  x = x.replace(/[！-～]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); });
  x = x.replace(/　/g, ' ');
  // 2026-09-24 隔离返修 1 / 7：去全部格式字符（\p{Cf}：零宽、方向控制、U+180E、U+061C…）+ 韩文填充 U+3164 / U+115F、盲文空白 U+2800、U+034F——
  // 原来公司名前后加一个就能注册出显示一样的第二个主账号（审查员 r97_zw 测了 10 个）
  x = x.replace(/[\p{Cf}\u3164\u115F\u1160\u2800\u034F\u180E]/gu, '');
  x = x.replace(/\s+/g, '');
  return x.trim().toLowerCase();
}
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
function label(d) { return String(d.code || d.schemeCode || d._id); }
function sortKeys(o) { var r = {}; Object.keys(o || {}).sort().forEach(function (k) { r[k] = (o[k] && typeof o[k] === 'object') ? sortKeys(o[k]) : o[k]; }); return r; }
function hasKey(d) { return typeof d.companyKey === 'string' && d.companyKey !== ''; }

// 提交人账号能不能当依据：客户、在职（或待审），没有加入 / 移除 / 改公司痕迹
function userBasis(u) {
  if (!u) return { why: '提交人账号找不到' };
  if (u.role !== 'guest') return { why: '提交人不是客户账号' };
  if (['removed', 'rejected', 'canceled'].indexOf(u.status) >= 0) return { why: '提交人账号状态 ' + u.status };
  if (u.status === 'retired') return { why: '提交人账号状态 retired' };
  if (u.removedAt || u.joinTime || u.companyKeyChangedAt || u.prevCompanyKey) return { why: '提交人账号有加入 / 移除 / 改公司记录' };
  if (u.roleChangeAt) return { why: '提交人账号改过岗位' };   // 2026-09-24 审核定 8
  var k = String(u.companyKey || normCompanyKey(u.company) || '');
  if (!k) return { why: '提交人账号没有公司' };
  return { key: k };
}
// 纯计算：给定四个集合的全部文档和客户账号（openid → 账号），算出每条该补什么（演练直接调它，不经数据库）
function plan(docs, userOf) {
  var rep = { total: {}, already: {}, willFix: {}, manual: {}, notCustomer: {}, byCompany: {}, sample: [] };
  var fixes = [];
  COLS.forEach(function (c) { rep.total[c] = 0; rep.already[c] = 0; rep.willFix[c] = 0; rep.manual[c] = []; rep.notCustomer[c] = []; });
  var put = function (col, d, key, why) {
    fixes.push({ col: col, id: String(d._id), key: key });
    rep.willFix[col]++;
    rep.byCompany[key] = (rep.byCompany[key] || 0) + 1;
    if (rep.sample.length < 5) rep.sample.push({ col: col, code: label(d), key: key, from: why });
  };
  var tOf = function (x) { var v = x && (x.$date || x); var n = v ? new Date(v).getTime() : NaN; return isNaN(n) ? 0 : n; };
  var byOwner = function (col, d, openid, nameField) {
    var u = userOf[String(openid || '')];
    var b = userBasis(u);
    if (!b.key) { rep.manual[col].push(label(d) + '：' + b.why); return ''; }
    // 2026-09-24 审核定 8：账号申请 / 建号时间晚于这张单——单不是这个账号现在这身份时提的，不认
    // 2026-09-24 隔离返修 4：单据没有 createTime 的进人工（不跳过校验）；单上操作记录里出现过内部岗经手人身份的（销售代录后账号改客户）进人工
    if (!tOf(d.createTime)) { rep.manual[col].push(label(d) + '：单据没有建单时间'); return ''; }
    if ((Array.isArray(d.logs) ? d.logs : []).some(function (l) { return l && l.byOpenid && String(l.byOpenid) === String(openid) && ['sales', 'boss', 'keeper', 'admin', 'purchase', 'wenxi'].indexOf(String(l.byRole || '')) >= 0; })) {
      rep.manual[col].push(label(d) + '：提交人曾以内部岗经手这张单'); return '';
    }
    var born = Math.max(tOf(u.applyTime), tOf(u.createTime));
    if (born && tOf(d.createTime) && born > tOf(d.createTime)) { rep.manual[col].push(label(d) + '：提交人账号建号晚于单据'); return ''; }
    var nm = normCompanyKey(d[nameField]);
    if (nm && nm !== b.key) { rep.manual[col].push(label(d) + '：单上公司名与提交人账号的公司对不上'); return ''; }
    return b.key;
  };
  var jobKey = {}, planKey = {};
  (docs.customer_stock_jobs || []).forEach(function (j) {
    rep.total.customer_stock_jobs++;
    if (hasKey(j)) { rep.already.customer_stock_jobs++; jobKey[String(j._id)] = j.companyKey; return; }
    var k = byOwner('customer_stock_jobs', j, j.customerOpenid, 'company');
    if (k) { jobKey[String(j._id)] = k; put('customer_stock_jobs', j, k, '提交人账号'); }
  });
  (docs.customer_stock_ledger || []).forEach(function (l) {
    rep.total.customer_stock_ledger++;
    if (hasKey(l)) { rep.already.customer_stock_ledger++; return; }
    var k = l.jobId ? jobKey[String(l.jobId)] : '';
    if (!k) { rep.manual.customer_stock_ledger.push(label(l) + '：所挂业务单没回填上（或没挂业务单）'); return; }
    put('customer_stock_ledger', l, k, '所挂业务单');
  });
  (docs.plans || []).forEach(function (p) {
    rep.total.plans++;
    if (hasKey(p)) { rep.already.plans++; planKey[String(p._id)] = p.companyKey; return; }
    var u = userOf[String(p._openid || '')];
    // 2026-09-24 审核定 8：byRole 是内部岗的（业务经理录的）一律不补，哪怕提交人现在是客户
    if (['sales', 'boss', 'keeper', 'admin', 'purchase', 'wenxi'].indexOf(String(p.byRole || '')) >= 0) { rep.notCustomer.plans.push(label(p)); return; }
    if (!(u && u.role === 'guest') && p.byRole !== 'guest') { rep.notCustomer.plans.push(label(p)); return; }   // 业务经理自己录的
    var k = byOwner('plans', p, p._openid, 'customerName');
    if (k) { planKey[String(p._id)] = k; put('plans', p, k, '提交人账号'); }
  });
  var orderPlan = {};
  (docs.plans || []).forEach(function (p) {
    [p.orderId].concat(Array.isArray(p.orderIds) ? p.orderIds : []).filter(Boolean).forEach(function (oid) { orderPlan[String(oid)] = String(p._id); });
  });
  (docs.orders || []).forEach(function (o) {
    rep.total.orders++;
    if (hasKey(o)) { rep.already.orders++; return; }
    var pid = o.planId ? String(o.planId) : orderPlan[String(o._id)];
    if (!pid) { rep.notCustomer.orders.push(label(o)); return; }   // 不是从计划来的
    var k = planKey[pid];
    if (!k) { rep.notCustomer.orders.push(label(o)); return; }     // 业务经理的计划出的单 / 计划进了人工清单
    put('orders', o, k, '所挂客户计划');
  });
  // 2026-09-24 审核定（口径 3）：每家公司逐规格余额，迁移前（台账行按提交人账号现在的公司归）= 迁移后（按回填的 companyKey 归）
  var ledKey = {}; fixes.forEach(function (f) { if (f.col === 'customer_stock_ledger') ledKey[f.id] = f.key; });
  var before = {}, after = {};
  var addBal = function (m, k, l) {
    if (!k) k = '（认不出）';
    var s = String(l.spec || ''); if (!s) return;   // 改库区留痕行没规格，不进余额
    var sign = l.direction === 'out' ? -1 : (l.direction === 'in' ? 1 : 0);
    m[k] = m[k] || {}; m[k][s] = Number(((m[k][s] || 0) + sign * Number(l.weight || 0)).toFixed(3));
  };
  (docs.customer_stock_ledger || []).forEach(function (l) {
    var u = userOf[String(l.customerOpenid || '')];
    addBal(before, u ? String(u.companyKey || normCompanyKey(u.company) || '') : '', l);
    addBal(after, hasKey(l) ? l.companyKey : ledKey[String(l._id)], l);
  });
  rep.balance = { before: before, after: after, same: JSON.stringify(sortKeys(before)) === JSON.stringify(sortKeys(after)) };
  // 输出只给数：每个集合 总数 / 能补 / 进人工清单（清单另列，不带手机号证件号）
  rep.summary = COLS.map(function (c) { return c + '：总 ' + rep.total[c] + '，已有 ' + rep.already[c] + '，能补 ' + rep.willFix[c] + '，人工 ' + rep.manual[c].length + '，非客户单据 ' + rep.notCustomer[c].length; });
  return { rep: rep, fixes: fixes };
}

exports.plan = plan;
exports.main = async function (event) {
  MISSING = [];
  if (cloud.getWXContext().OPENID) return { ok: false, msg: '此函数只能在云开发控制台运行' };
  var key = String((event && event.key) || '');
  if (key === UNDO) {
    var rep0 = { mode: 'undo', reverted: 0 };
    var UCOLS = COLS.concat(['users']);   // 2026-09-24 隔离复查 ①：客户账号也回填过 companyKey，撤销一并清
    for (var c0 = 0; c0 < UCOLS.length; c0++) {
      var r0 = await db.collection(UCOLS[c0]).where({ companyKeyFrom: FROM })
        .update({ data: { companyKey: _.remove(), companyKeyFrom: _.remove(), companyKeyAt: _.remove() } })
        .catch(function (e) { if (looksAbsent(e)) return null; throw e; });
      rep0.reverted += (r0 && r0.stats && r0.stats.updated) || 0;
    }
    return { ok: true, report: rep0 };
  }
  var apply = key === GO;
  var docs = {};
  for (var i = 0; i < COLS.length; i++) docs[COLS[i]] = await all(COLS[i], { _id: _.exists(true) });
  var users = await all('users', { _id: _.exists(true) }), userOf = {};
  users.forEach(function (u) { [u._openid, u.uid, u.oldOpenid].filter(Boolean).forEach(function (x) { userOf[String(x)] = u; }); });
  var out = plan(docs, userOf);
  // 2026-09-24 隔离复查 ①：没有 companyKey 的老客户账号按公司名归一后回填（api 那几处按 companyKey 精确查，缺了会让同名新人注册成第二个主账号）。
  // 归一后是空、或 # 打头的不写，进人工清单
  out.rep.users = { noKey: 0, willFix: 0, manual: [] };
  users.forEach(function (u) {
    if (u.role !== 'guest' || hasKey(u) || !String(u.company || '').trim()) return;
    out.rep.users.noKey++;
    var k = normCompanyKey(u.company);
    if (!k || k.charAt(0) === '#') { out.rep.users.manual.push(String(u._id)); return; }
    out.rep.users.willFix++;
    out.fixes.push({ col: 'users', id: u._id, key: k });
  });
  out.rep.mode = apply ? 'apply' : 'dry-run';
  out.rep.missing = MISSING.map(function (c) { return c + '：集合不存在（按 0 条算）'; });
  out.rep.fixed = 0;
  if (apply) {
    for (var f = 0; f < out.fixes.length; f++) {
      var x = out.fixes[f];
      // 条件写：只写还没有 companyKey 的（跑两次、或上线后新单已带 companyKey，都不覆盖）
      // 上线后新单业务经理录的计划 / 它出的单 companyKey 写的是空串，也算「没有」
      var w = await db.collection(x.col).where(_.and([{ _id: x.id }, _.or([{ companyKey: _.exists(false) }, { companyKey: '' }, { companyKey: null }])]))   // 2026-09-24 隔离返修单 8：null 也算没有
        .update({ data: { companyKey: x.key, companyKeyFrom: FROM, companyKeyAt: db.serverDate() } });
      out.rep.fixed += (w && w.stats && w.stats.updated) || 0;
    }
  }
  return { ok: true, report: out.rep };
};
