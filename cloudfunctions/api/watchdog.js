// -*- coding: utf-8 -*-
// 问1302-02（并入 1301-03／04）：云端看门狗。每小时一次（api 的 cloudWatchdog 触发器，不依赖任何 Mac）：
//   ① 用 health.js（与 expertIngest 的健康入口同一份）核全部产出；
//   ② 缺或败的先自动补跑一次（reruns 里有这一项才补；同一项同一天只补一次，防止每小时反复砸）；补完立刻回读；
//   ③ 回读仍红：写 ops_alert（同日同项一份），没通知过的发订阅消息给运维（notify 返回 'err' 下一小时再发）；运维看板据 ops_alert 标红；
//   ④ 回读转绿的告警标 resolved；看门狗自己写心跳（ops_job_runs／cloudWatchdog），停跳由 health 与运维看板判红。
// 只写自己的三处：ops_alert、ops_job_runs 里的 cloudWatchdog 与 cloudWatchdogState。不碰业务集合（补跑由各任务自己的入口去写）。
'use strict';
const H = require('./health.js');
const ALERT = 'ops_alert', RUNS = 'ops_job_runs', STATE = 'cloudWatchdogState';
// 红项 → 补跑键。行情／分析稿由 briefDesk 定稿口补（它会现场备数，见 1302-01）；定时任务红了按任务名补（只补 reruns 里有的）
const ITEM_RERUN = { '行情简报': ['briefFinal'], '行情分析': ['briefFinal'], '日报分析': ['briefFinal'], '周报分析': ['briefFinal'], '月报分析': ['briefFinal'], 'AI日报': ['aiDaily'], '智能体轮询': ['aiTradeTick'] };
const rerunKeysOf = it => (ITEM_RERUN[it.name] || []).concat(it.name === '定时任务' ? it.miss : []);
const aid = (day, name) => day + '_' + name;
async function getDoc(db, c, id) { try { const r = await db.collection(c).doc(id).get(); return (r && r.data) || null; } catch (e) { return null; } }
async function setDoc(db, c, id, data) { const d = Object.assign({}, data); delete d._id; await db.collection(c).doc(id).set({ data: d }); }   // 真库不许 data 里带 _id（读出来的旧文档带着）

async function run(db, o) {
  const now = Number(o.now) > 0 ? Number(o.now) : Date.now(), reruns = o.reruns || {}, notify = o.notify || (async () => 'skip');
  const day = H.dayOf(now), out = { ok: true, day, red: [], reran: [], alerted: [], resolved: [] };
  try {
    let r = await H.check(db, now);
    const st = (await getDoc(db, RUNS, STATE)) || {};
    const tried = st.day === day ? Object.assign({}, st.tried) : {};
    const did = {};   // 项名 → 'ok'｜'fail'
    let reran = false;
    for (const it of r.items.filter(i => !i.ok)) {
      for (const k of rerunKeysOf(it)) {
        if (typeof reruns[k] !== 'function' || tried[k]) continue;
        tried[k] = 1; reran = true;
        let good = false;
        try { good = (await reruns[k](now)) !== false; } catch (e) { good = false; }
        out.reran.push(k + ':' + (good ? 'ok' : 'fail'));
        did[it.name] = good ? (did[it.name] === 'fail' ? 'fail' : 'ok') : 'fail';
      }
    }
    if (reran) { await setDoc(db, RUNS, STATE, { key: STATE, day, tried }); r = await H.check(db, now); }   // 补跑后回读
    else if (st.day !== day) await setDoc(db, RUNS, STATE, { key: STATE, day, tried });
    // 回读仍红：写告警；转绿的标 resolved
    const open = await (async () => { try { const g = await db.collection(ALERT).where({ day }).limit(100).get(); return (g && g.data) || []; } catch (e) { return []; } })();
    const byId = {}; open.forEach(a => { byId[String(a._id)] = a; });
    for (const it of r.items) {
      const id = aid(day, it.name), old = byId[id] || await getDoc(db, ALERT, id);
      if (it.ok) { if (old && !old.resolved) { await setDoc(db, ALERT, id, Object.assign({}, old, { resolved: true, resolvedAt: now })); out.resolved.push(it.name); } continue; }
      out.red.push(it.name);
      const rec = Object.assign({ day, name: it.name, firstAt: now, notified: false }, old || {}, { miss: it.miss.slice(0, 20), lastAt: now, resolved: false, rerun: did[it.name] || (old && old.rerun) || 'none' });
      if (!rec.notified) { let n = 'err'; try { n = await notify({ day, name: it.name, miss: rec.miss }); } catch (e) { n = 'err'; } if (n !== 'err') rec.notified = true; out.alerted.push(it.name + ':' + n); }
      await setDoc(db, ALERT, id, rec);
    }
    out.green = r.items.every(i => i.ok);
  } catch (e) { out.ok = false; out.err = String((e && e.message) || e).slice(0, 80); }
  // 心跳：本轮自己跑完（不论红绿）算成功；跑崩了只记 lastErr，不刷 lastOkAt
  try {
    const prev = (await getDoc(db, RUNS, H.DOG)) || {};
    await setDoc(db, RUNS, H.DOG, { key: H.DOG, lastRunAt: now, lastOkAt: out.ok ? now : Number(prev.lastOkAt || 0), lastErr: out.ok ? '' : out.err, runs: Number(prev.runs || 0) + 1 });
  } catch (e) { out.beat = false; }
  return out;
}
// 运维看板用：看门狗自己停跳＋今天未解决的告警，都当成「超期」行标红（不用改页面）
async function boardRows(db, now, stamp) {
  const rows = [], day = H.dayOf(now);
  const dog = await getDoc(db, RUNS, H.DOG), ok = dog ? Number(dog.lastOkAt) || 0 : 0;
  const stale = dog && (dog.lastErr || (!ok && Number(dog.runs) > 0) || (ok && now - ok - H.DOG_EVERY - H.DOG_GRACE > 0));
  if (stale) rows.push({ key: H.DOG, name: '云端看门狗', period: '每小时', last: stamp(ok), state: 'over', over: dog.lastErr ? '最近一次出错' : '停跳' });
  try { const g = await db.collection(ALERT).where({ day, resolved: false }).limit(50).get(); ((g && g.data) || []).forEach(a => rows.push({ key: 'alert:' + a.name, name: '自检告警：' + a.name, period: '每小时自检', last: stamp(a.lastAt), state: 'over', over: '缺 ' + (a.miss || []).join('、').slice(0, 30) })); } catch (e) { /* 读不出不拦看板 */ }
  return rows;
}
module.exports = { run, boardRows, ALERT, ITEM_RERUN, rerunKeysOf };
