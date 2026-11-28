// -*- coding: utf-8 -*-
// 问088 L320：自动动作每小时上限（站外通知）。达到上限后暂停（任务顺延到下一个整点，不丢），本小时只提示一次。
// 上限数值走 cfg.notify.hourCap（整数，运维定；缺省 60，硬顶 100 = 一次查询的读取上限）。每人每天上限（DAILY_CAP）另管，互不替代。
'use strict';
const DEF_CAP = 60, MAX_CAP = 100, H = 3600000, BJ = 8 * H;
function hourKey(ms) { return new Date(ms + BJ).toISOString().slice(0, 13); }   // 北京时间 YYYY-MM-DDTHH
function nextHourAt(ms) { return (Math.floor((ms + BJ) / H) + 1) * H - BJ; }
function capOf(cfg) { const c = cfg && cfg.notify && cfg.notify.hourCap; return Number.isInteger(c) && c > 0 ? Math.min(c, MAX_CAP) : DEF_CAP; }
// sentRows：本小时已走到发送的通知行（含自己则剔掉）；noticed：本小时是否已提示过
function decide(p) {
  const rows = Array.isArray(p && p.sentRows) ? p.sentRows : [];
  const n = rows.filter(o => o && o._id !== p.jobId).length;
  if (n < p.cap) return { hold: false };
  return { hold: true, nextAt: nextHourAt(p.now), notice: !p.noticed, hour: hourKey(p.now), sent: n };
}
module.exports = { DEF_CAP, MAX_CAP, hourKey, nextHourAt, capOf, decide };
