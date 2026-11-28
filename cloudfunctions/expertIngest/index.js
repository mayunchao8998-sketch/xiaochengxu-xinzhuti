// 问981：专家观点接收入口（云开发 HTTP 访问服务，只收 POST JSON，只认请求头 X-Ingest-Key）。
// 钥匙读环境变量 EXPERT_INGEST_KEY（用户在控制台自己设）；问1155：观点不再走混元提炼，全由 Muse 研判后随请求给。不访问任何第三方站点。
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, timeout: 38000 });   // 问1019-07：SDK 单次请求默认 15 秒，hy4 提炼慢过 15 秒就被切断报 502（11-13 23:57 实测 15.7 秒）；照 ai 云函数（问197）放到 38 秒，函数总超时 60 秒
const core = require('./core.js');

exports.main = async function (event) {
  const r = await core.handle(event, { db: cloud.database(), key: process.env.EXPERT_INGEST_KEY, now: Date.now() });
  // 问1301-04：Muse 推送被正常收下（钥匙过、状态 200）记一笔心跳；钥匙不过、被拒的不算
  try { if (r && r.statusCode === 200) await require('./opsbeat.js').beat(cloud.database(), 'expertIngest', true, '', Date.now()); } catch (e) { /* 心跳不拦主流程 */ }
  return r;
};
