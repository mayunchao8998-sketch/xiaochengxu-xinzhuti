// -*- coding: utf-8 -*-
// 问1302-03：云端健康自检（kind:"health"）。只读：读当天各项产出在不在、定时任务有没有失败／超期、看门狗心跳，回红绿＋缺什么。
// 响应只有 ok/day/green/items[{name,ok,miss}]/watchdogAt；miss 只放项目名／任务名／分析稿位名，不放任何业务数、客户名、人名。
// 对应 lab/audit/健康巡检.sh 的 ①～⑤ ＋ 四类分析稿 ＋ 看门狗；任一项 ok:false 则 green:false。
'use strict';
const H = 3600e3;
// 定时任务周期镜像（来自 api/opsboard.js 的 JOBS；lab 演练核对两边一致，改一边要改另一边）
const JOBS = [
  ['hourlySweep', 1, 1], ['invSelfCheck', 24, 6], ['weeklySeal', 24, 6], ['dailyMail', 24, 6], ['monthlySeal', 31 * 24, 48],
  ['aiDaily', 24, 6], ['aiExamTick', 1, 1], ['marketFetch', 1, 2], ['aiTradeTick', 1, 1],
  ['briefPrep', 24, 6], ['briefPick', 24, 6], ['briefFinal', 24, 6], ['expertIngest', 24, 24], ['cloudWatchdog', 1, 1]   // 问1305-60：与 opsboard 一致；看门狗自己的停跳由下面第⑥项专判，第④项循环跳过它
].map(a => ({ key: a[0], every: a[1] * H, grace: a[2] * H }));
const DOG = 'cloudWatchdog';           // 1302-02 看门狗写的心跳文档（ops_job_runs 同一集合）；每小时一次
const DOG_EVERY = 1 * H, DOG_GRACE = 1 * H;
const BJ = 8 * H;
const p2 = n => String(n).padStart(2, '0');
const parts = ms => { const d = new Date(ms + BJ); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: d.getUTCDay(), hh: d.getUTCHours(), mm: d.getUTCMinutes() }; };
const dayOf = ms => { const q = parts(ms); return q.y + '-' + p2(q.m) + '-' + p2(q.d); };
const isoBJ = ms => { const q = parts(ms), s = new Date(ms + BJ).getUTCSeconds(); return q.y + '-' + p2(q.m) + '-' + p2(q.d) + 'T' + p2(q.hh) + ':' + p2(q.mm) + ':' + p2(s) + '+08:00'; };
const minOf = ms => { const q = parts(ms); return q.hh * 60 + q.mm; };
const TYPE_NAMES = { market: '行情分析', daily: '日报分析', weekly: '周报分析', monthly: '月报分析' };

async function getDoc(db, c, id) { try { const r = await db.collection(c).doc(id).get(); return (r && r.data) || null; } catch (e) { return null; } }
async function listDay(db, c, day) { try { const r = await db.collection(c).where({ day }).limit(1000).get(); return (r && r.data) || []; } catch (e) { return null; } }
const item = (name, miss) => ({ name, ok: miss.length === 0, miss });

async function check(db, now) {
  const day = dayOf(now), q = parts(now), mn = minOf(now), items = [];
  // ① 行情简报（8:40 后必须有）  ② AI 日报（6:00 后必须有）
  items.push(item('行情简报', mn >= 8 * 60 + 40 && !(await getDoc(db, 'market_briefs', day)) ? ['当天简报'] : []));
  items.push(item('AI日报', mn >= 6 * 60 && !(await getDoc(db, 'aidaily', day)) ? ['当天日报'] : []));
  // ③ 观点进数（10:00 后必须有）
  const cnt = await getDoc(db, 'expert_ingest_cnt', day);
  items.push(item('观点进数', mn >= 10 * 60 && !(cnt && Number(cnt.n) > 0) ? ['当天进数'] : []));
  // 四类分析：备数包有、定稿就必须有（5:30 后）；周一加周报、1 号加月报；备数包一个都没有也算缺
  const types = ['market', 'daily'].concat(q.w === 1 ? ['weekly'] : [], q.d === 1 ? ['monthly'] : []);
  const packs = await listDay(db, 'brief_pack', day), fins = await listDay(db, 'brief_final', day);
  for (const t of types) {
    const miss = [];
    if (mn >= 5 * 60 + 30) {
      if (packs === null || fins === null) miss.push('读不出');
      else {
        const mine = packs.filter(x => x.type === t);
        if (!mine.length) miss.push('备数包');
        const have = {}; fins.forEach(f => { have[f.slot || f._id] = 1; });
        mine.forEach(pk => { const s = pk.slot || (String(pk._id || '').slice(day.length + 1)); if (!have[s] && !have[day + '_' + s]) miss.push(String(s)); });
      }
    }
    items.push(item(TYPE_NAMES[t], miss));
  }
  // ④ 定时任务：lastErr 非空／跑过却从没成功／超期；读不出任务表也算缺
  const miss4 = [];
  let rows = null;
  try { rows = ((await db.collection('ops_job_runs').limit(50).get()) || {}).data || []; } catch (e) { rows = null; }
  const by = {};
  if (rows === null) miss4.push('读不出');
  else {
    rows.forEach(r => { by[String(r._id || r.key)] = r; });
    JOBS.forEach(j => {
      if (j.key === DOG) return;   // 看门狗停跳归第⑥项，不在「定时任务」里重复红
      const r = by[j.key]; if (!r) return;   // 从没跑过＝待首次，运维看板另标，不算失败
      const ok = Number(r.lastOkAt) || 0;
      if (r.lastErr) miss4.push(j.key);
      else if (!ok && Number(r.runs) > 0) miss4.push(j.key);
      else if (ok && now - ok - j.every - j.grace > 0) miss4.push(j.key);
    });
  }
  items.push(item('定时任务', miss4));
  // ⑤ 智能体轮询：RUN_scan／RUN_send 最近完成在 15 分钟内且无错误码
  const m5 = [];
  for (const k of ['scan', 'send']) {
    const r = await getDoc(db, 'ai_trade_runs', 'RUN_' + k), t = r ? Date.parse(r.lastCompletedAt) : NaN;
    if (!r || !(t > 0) || now - t > 15 * 60e3 || (Array.isArray(r.errorCodes) && r.errorCodes.length)) m5.push(k);
  }
  items.push(item('智能体轮询', m5));
  // ⑥ 看门狗心跳：跑过就必须在周期＋宽限内；还没启动过当待首次（1302-02 上线后自然变严）
  const dog = by[DOG], dok = dog ? Number(dog.lastOkAt) || 0 : 0;
  items.push(item('看门狗', rows === null ? ['读不出'] : (dog && (dog.lastErr || (!dok && Number(dog.runs) > 0) || (dok && now - dok - DOG_EVERY - DOG_GRACE > 0)) ? ['看门狗心跳'] : [])));
  return { ok: true, day, green: items.every(i => i.ok), items, watchdogAt: isoBJ(now) };
}
module.exports = { check, JOBS, DOG, DOG_EVERY, DOG_GRACE, isoBJ, dayOf };
