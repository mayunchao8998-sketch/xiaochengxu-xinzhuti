// 问1064：行情分析云函数入口。写入只认无 OPENID 的后台调用：①开发者工具 cli／tcb（凭部署凭据）②问1065 的 HTTP 入口（只 prep、write，凭请求头 X-Ingest-Key，钥匙值由用户在控制台设环境变量 EXPERT_INGEST_KEY）。
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const B = require('./brief.js'), EC = require('./ensurecol.js');
const db = cloud.database();
async function readAll(coll) {   // 翻页读全（游标 _id），到上限不当读全
  const _ = db.command, out = [];
  let last = '';
  for (let pg = 0; pg < 200; pg++) {
    const r = await db.collection(coll).where(last ? { _id: _.gt(last) } : {}).orderBy('_id', 'asc').limit(1000).get();
    const d = (r && r.data) || [];
    out.push(...d);
    if (d.length < 1000) return out;
    last = d[d.length - 1]._id;
  }
  throw new Error(coll + ' 超过 20 万条，没读全');
}
exports.main = async function (event) {
  const openid = String((cloud.getWXContext() || {}).OPENID || '');
  if (event && event.action && event.action !== 'read') { const cx = cloud.getWXContext() || {}; console.log('[marketBrief] 调用来源诊断', JSON.stringify({ source: cx.SOURCE === undefined ? null : cx.SOURCE, hasOpenid: !!openid, ctxKeys: Object.keys(cx) })); }   // 问1176：只记来源和键名，不记值
  const deps = {
    now: Date.now(), openid, readAll,
    getDoc: async (c, id) => { try { return (await db.collection(c).doc(id).get()).data || null; } catch (e) { return null; } },
    setDoc: (c, id, data) => EC.withCol(db, c, () => db.collection(c).doc(id).set({ data })),
    latest: async (c, beforeDay) => { try { const r = await db.collection(c).where({ day: db.command.lt(beforeDay) }).orderBy('day', 'desc').limit(1).get(); return ((r && r.data) || [])[0] || null; } catch (e) { return null; } },
    news: async (cat, since, max) => { const r = await db.collection('market_news').where({ cat, pubAtMs: db.command.gte(since) }).orderBy('pubAtMs', 'desc').limit(max).get(); return (r && r.data) || []; },   // 问1131：集合没建时抛错，由 newsOf 兜成空
    findUsers: async (id) => { const r = await db.collection('users').where({ _openid: id, status: 'active' }).limit(1).get(); return (r && r.data) || []; },
  };
  if (!openid && event && event.httpMethod !== undefined) return B.handleHttp(event, Object.assign({}, deps, { key: process.env.EXPERT_INGEST_KEY }));   // HTTP 访问服务进来的：无 OPENID 且带 httpMethod
  return B.handle(event, deps);
};
