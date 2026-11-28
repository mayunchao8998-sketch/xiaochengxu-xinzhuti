// -*- coding: utf-8 -*-
// 问1241：凌晨写稿的云函数入口（briefDesk）。只收 HTTP 访问服务和定时触发，不收小程序直调。
// 环境变量（只写名字）：MB_DESK_READ_KEY（取数、读定稿、查状态）、MB_DESK_WRITE_KEY（交稿、记没写成、测试动作）、BRIEF_DESK_LIVE（=1 才让正式定时器和正式补跑生效；测试部署不设）
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const R = require('./router.js'), I = require('./intake.js'), EC = require('./ensurecol.js');
const db = cloud.database();
async function readAll(coll) {
  const _ = db.command, out = [];
  let last = '';
  for (let pg = 0; pg < 200; pg++) {
    let r;
    try { r = await db.collection(coll).where(last ? { _id: _.gt(last) } : {}).orderBy('_id', 'asc').limit(1000).get(); } catch (e) { return out; }   // 集合不存在当空
    const d = (r && r.data) || [];
    out.push(...d);
    if (d.length < 1000) return out;
    last = d[d.length - 1]._id;
  }
  throw new Error(coll + ' 超过 20 万条，没读全');
}
exports.main = async function (event) {
  const deps = {
    now: Date.now(), d: I.fromDb(db, EC.withCol), live: process.env.BRIEF_DESK_LIVE === '1',
    openid: (cloud.getWXContext() || {}).OPENID || '', keys: { read: process.env.MB_DESK_READ_KEY, write: process.env.MB_DESK_WRITE_KEY },
    load: async () => ({ orders: await readAll('orders'), plans: await readAll('plans'), prices: await readAll('prices'), mdata: await readAll('market_data'), views: await readAll('expert_views') })
  };
  const r = await R.main(event, deps);
  // 问1301-04：定时触发（briefPrep／briefPick／briefFinal，无 OPENID、不带请求头）跑完记一笔心跳；没开 live 的空转也算跑过
  try {
    const ev = event || {}, name = String(ev.TriggerName || ev.triggerName || '');
    if (!deps.openid && ev.httpMethod === undefined && ev.headers === undefined && Object.prototype.hasOwnProperty.call(R.TIMERS, name)) await require('./opsbeat.js').beat(db, name, !(r && r.ok === false), r && r.error, Date.now());
  } catch (e) { /* 心跳不拦主流程 */ }
  return r;
};
