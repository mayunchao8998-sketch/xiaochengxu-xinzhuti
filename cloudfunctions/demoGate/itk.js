// 生成文件，禁止手改：正本 shared/itk.js，由 tools/gen_shared.py 生成。正本 sha256 c7d7186ada349a8dd3466515f11bfb2c0c90511daafb0ce7fe3a37d2a339d2f5
// 问876（2026-11-11）：云函数互调的「本人身份凭条」。api / ai / export 三个函数共用这一份正本。
// 起因：云函数 A 用 cloud.callFunction 调云函数 B 时，B 里 getWXContext().OPENID 是空的（线上实测：export→api 回「尚未注册」），
//   原先各处注释写的「互调沿用调用者 OPENID」不成立。运营报告导出、问 AI 里的导出／批次涨跌／价格核对／本周毛利，凡 A→B 取数的都因此取不到人。
// 做法（不放宽任何闸、不信任何调用方自报的身份字段）：
//   1 发：A 已经用平台给的 OPENID 把人认出来了，才能发条。A 往集合 internal_calls 里写一张条：随机 128 位 id、被调函数名 to、
//     调用的 action、本人 openid、请求体摘要 dig、60 秒过期。然后把条 id 放进 event._itk 去调 B。
//   2 收：B 只有在「平台给的 OPENID 为空」时才认 event._itk；小程序端来的调用一律带 OPENID，所以前端永远没法靠 _itk 换身份。
//     认条要同时对上：条存在、to 是本函数、action 一致、请求体摘要一致、没过期，然后删掉这张条（删到 1 条才算，一条只能用一次）。
//     身份取自条里 A 写入的 openid，event 里任何自报的 openid／role／orgUnit 字段一概不看；其余范围、隔离、不看钱全由 B 自己照本人划。
//   3 为什么不可伪造：条 id 是 128 位随机数、只在 A 与 B 之间走（不回给前端）；写这个集合的只有云函数（集合权限「所有用户不可读写」）；
//     条一次即废、60 秒即过期、绑死被调函数／动作／请求体，截获了也换不了别的调用。
//   4 B 侧还要自己收窄：api 只对读类动作认条（写动作不认）。
// 取不到 OPENID（比如定时任务里）A 不发条，照旧直接调，行为与以前一致（B 会照常拒）。
var crypto = require('crypto');
var COLL = 'internal_calls';
var TTL_MS = 60 * 1000;

function stable(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
}
// 摘要对「走过一遍 JSON 的请求体」算，去掉 _itk 本身和平台自塞的键，两头口径一致
function digest(data) {
  var d = JSON.parse(JSON.stringify(data || {}));
  if (d && typeof d === 'object') { delete d._itk; delete d.userInfo; delete d.tcbContext; }   // 平台调用时会往 event 里塞 userInfo／tcbContext，不算请求体
  return crypto.createHash('sha256').update(stable(d)).digest('hex');
}

async function issue(db, openid, to, data) {
  if (!openid || typeof openid !== 'string') throw new Error('itk: no openid');
  var id = 'itk_' + crypto.randomBytes(16).toString('hex');
  var doc = { _id: id, to: String(to), action: String((data && data.action) || ''), openid: openid, dig: digest(data), exp: Date.now() + TTL_MS };
  // 问880：线上没建 internal_calls 时（-502005）自动建一次再写，建失败照原样抛
  try { await db.collection(COLL).add({ data: doc }); }
  catch (e) {
    if (Number(e && e.errCode) !== -502005 && !/DATABASE_COLLECTION_NOT_EXIST/.test(String(e && (e.errMsg || e.message)))) throw e;
    try { await db.createCollection(COLL); }
    catch (e2) { if (!/already exist|ALREADY_EXIST|-502002/i.test(String(e2 && e2.errCode) + ' ' + String(e2 && (e2.errMsg || e2.message)))) throw e2; }
    await db.collection(COLL).add({ data: doc });
  }
  return id;
}

// 收条：ctx 是 cloud.getWXContext() 的结果；返回 { ok:true, openid } 或 { ok:false, reason }
async function redeem(db, ctx, to, event) {
  if (ctx && ctx.OPENID) return { ok: false, reason: 'has_openid' };   // 有平台 OPENID 的调用（小程序端）永远不看 _itk
  var id = event && event._itk;
  if (typeof id !== 'string' || !/^itk_[0-9a-f]{32}$/.test(id)) return { ok: false, reason: 'no_ticket' };
  var doc = null;
  try { var r = await db.collection(COLL).doc(id).get(); doc = r && r.data; } catch (e) { doc = null; }
  if (!doc) return { ok: false, reason: 'not_found' };
  if (doc.to !== String(to)) return { ok: false, reason: 'wrong_callee' };
  if (!(Number(doc.exp) > Date.now())) { await db.collection(COLL).doc(id).remove().catch(function () {}); return { ok: false, reason: 'expired' }; }
  if (doc.action !== String((event && event.action) || '') || doc.dig !== digest(event)) return { ok: false, reason: 'mismatch' };
  var rm = null;
  try { rm = await db.collection(COLL).doc(id).remove(); } catch (e) { rm = null; }
  if (!rm || !rm.stats || Number(rm.stats.removed) !== 1) return { ok: false, reason: 'used' };   // 抢删：只有删成功的那一次才算
  if (!doc.openid || typeof doc.openid !== 'string') return { ok: false, reason: 'bad_ticket' };
  return { ok: true, openid: doc.openid };
}

// A 调 B：有平台 OPENID 就发条再调，用完撤条；没有就照旧直接调
//   问958：asOpenid＝调用方已认完人的本人 openid（只能来自平台 OPENID 或本函数刚验过的条，绝不取自 event 自报）。
//   export／ai 本身是被条调起的，没有平台 OPENID，往下再调 api／ai 时靠它接着发条，身份链不断
async function callAs(cloud, db, to, data, asOpenid) {
  var openid = String((cloud.getWXContext() || {}).OPENID || asOpenid || '');
  if (!openid) return cloud.callFunction({ name: to, data: data });
  var id = await issue(db, openid, to, data);
  try {
    return await cloud.callFunction({ name: to, data: Object.assign({}, data, { _itk: id }) });
  } finally {
    await db.collection(COLL).doc(id).remove().catch(function () {});
  }
}

module.exports = { COLL: COLL, TTL_MS: TTL_MS, digest: digest, issue: issue, redeem: redeem, callAs: callAs };
