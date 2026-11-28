// -*- coding: utf-8 -*-
// 问1301-04：云端定时任务／接收入口的运行心跳。每个云函数文件夹放同一份（改动只改一处再复制，lab 演练按字节比对）。
// 写进 ops_job_runs（api/opsboard.js 同一集合同一文档形状），运维看板按 JOBS 里的周期＋宽限判超期。
// 只记运行：写不上不影响主流程（全 catch）；高频触发的成功记录进程内限流，免得每分钟写一次库。不新增任何触发器。
'use strict';
const COLL = 'ops_job_runs';
// 本文件夹认的键（必须都在 api/opsboard.js 的 JOBS 里，演练核对）；minGap 是成功记录的最小间隔（毫秒），失败一律记
const KEYS = {
  aiDaily: 0, aiExamTick: 1800e3, marketFetch: 0,
  aiTradeTick: 1800e3,
  briefPrep: 0, briefPick: 0, briefFinal: 0,
  expertIngest: 600e3
};
const lastAt = {};
async function beat(db, key, ok, err, nowMs) {
  try {
    if (!Object.prototype.hasOwnProperty.call(KEYS, key)) return false;
    const now = Number(nowMs) > 0 ? Number(nowMs) : Date.now();
    if (ok && KEYS[key] && lastAt[key] && now - lastAt[key] < KEYS[key]) return false;
    let prev = null;
    try { const g = await db.collection(COLL).doc(key).get(); prev = g && g.data; } catch (e) { prev = null; }
    const lastOkAt = ok ? now : Number((prev && prev.lastOkAt) || 0);
    await db.collection(COLL).doc(key).set({ data: { key: key, lastRunAt: now, lastOkAt: lastOkAt, lastErr: ok ? '' : String(err || '失败').slice(0, 80), runs: Number((prev && prev.runs) || 0) + 1 } });
    lastAt[key] = now;
    return true;
  } catch (e) { return false; }   // 写不上就算了（briefDesk 的 d8084 钉死自写源码不许打日志，所以这里不打）
}
// 包住云函数入口：只在「无 OPENID 的平台定时触发」且来源鉴别认出触发器名时记一笔；event 自报的名字不算
// opt: { fn, cloud, identify, isTimer, db }
function wrap(main, opt) {
  return async function (event) {
    let r, thrown = null;
    try { r = await main(event); } catch (e) { thrown = e; }
    try {
      const ctx = opt.cloud.getWXContext() || {};
      if (event && opt.isTimer(event.Type) && !ctx.OPENID) {
        const ts = opt.identify(opt.fn, ctx, event);
        if (ts && ts.ok && Object.prototype.hasOwnProperty.call(KEYS, ts.trigger)) {
          const bad = thrown || (r && r.ok === false) || (r && r.data && r.data.market === 'skipped');
          await beat(opt.db(), ts.trigger, !bad, thrown ? thrown.message : (r && (r.msg || r.error)), Date.now());
        }
      }
    } catch (e) { /* 心跳不拦主流程 */ }
    if (thrown) throw thrown;
    return r;
  };
}
module.exports = { COLL, KEYS, beat, wrap, _lastAt: lastAt };   // _lastAt 只给演练清限流用
