// 2026-10-16 N01 运维健康：定时任务最近一次成功、封存时间、结果未明与投递失败积压。
// 只给运维看（分发层 admin 闸）；只读已有集合＋自己的 ops_job_runs（仅云函数写，客户端不可读写）。
// 不新增触发器：小时清扫、周报封存、库存自检都在 api 现有触发器里顺手记一笔；每日邮件从 exports 的发信标记读。
// 任务超期＝距最近一次成功超过「周期＋宽限」；从没记过的任务显示「待首次」，不报超期（避免上线当天误报）。
'use strict';

const COLL = 'ops_job_runs';
const H = 3600e3;
// key 与 shared/timer_source.js 的触发器名对应；every 是周期、grace 是宽限（毫秒）
const JOBS = [
  { key: 'hourlySweep', name: '结果未明回查', period: '每小时', every: 1 * H, grace: 1 * H, src: 'runs' },
  { key: 'invSelfCheck', name: '库存每日自检', period: '每天 02:00', every: 24 * H, grace: 6 * H, src: 'runs' },
  { key: 'weeklySeal', name: '周报封存', period: '每天 02:15', every: 24 * H, grace: 6 * H, src: 'runs' },
  { key: 'dailyMail', name: '每日邮件导出', period: '每天 09:30', every: 24 * H, grace: 6 * H, src: 'mail' },
  // 问1301-04：ai／aitrade／briefDesk／expertIngest 各自在自己的入口记心跳（opsbeat.js），api 的 monthlySeal 在 api 里记
  { key: 'monthlySeal', name: '月报封存', period: '每月 1 日 02:15', every: 31 * 24 * H, grace: 2 * 24 * H, src: 'runs' },
  { key: 'aiDaily', name: 'AI 每日批量', period: '每天 06:00', every: 24 * H, grace: 6 * H, src: 'runs' },
  { key: 'aiExamTick', name: 'AI 模型考试续批', period: '每分钟（成功记录半小时一笔）', every: 1 * H, grace: 1 * H, src: 'runs' },
  { key: 'marketFetch', name: '外网参考行情抓取', period: '每小时 20 分', every: 1 * H, grace: 2 * H, src: 'runs' },
  { key: 'aiTradeTick', name: 'AI 业务智能体轮询', period: '每 5 分钟（成功记录半小时一笔）', every: 1 * H, grace: 1 * H, src: 'runs' },
  { key: 'briefPrep', name: '行情日报备料', period: '每天 00:30', every: 24 * H, grace: 6 * H, src: 'runs' },
  { key: 'briefPick', name: '行情日报选稿', period: '每天 04:30', every: 24 * H, grace: 6 * H, src: 'runs' },
  { key: 'briefFinal', name: '行情日报定稿', period: '每天 05:00', every: 24 * H, grace: 6 * H, src: 'runs' },
  { key: 'expertIngest', name: 'Muse 观点接收', period: '收到推送即记（每天至少一次）', every: 24 * H, grace: 24 * H, src: 'runs' },
  // 问1305-60：问1301-08 的云端看门狗触发器登进心跳表（每小时一次，宽限 1 小时；停跳／出错另由 watchdog.boardRows 出红行，同键只留一行）
  { key: 'cloudWatchdog', name: '云端看门狗', period: '每小时 40 分', every: 1 * H, grace: 1 * H, src: 'runs' }
];
const mergeDog = function (rows, dogs) { return rows.filter(function (r) { return !dogs.some(function (d) { return d.key === r.key; }); }).concat(dogs); };
const BY_KEY = {};
JOBS.forEach(function (j) { BY_KEY[j.key] = j; });

function bjParts(ms) {
  const d = new Date(Number(ms) + 8 * H);
  const p = function (n) { return String(n).padStart(2, '0'); };
  return { md: p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()), hm: p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) };
}
function stamp(ms) { if (!(Number(ms) > 0)) return ''; const b = bjParts(ms); return b.md + ' ' + b.hm; }
function overText(ms) {
  const h = Math.floor(ms / H);
  if (h >= 24) return Math.floor(h / 24) + ' 天';
  return Math.max(1, h) + ' 小时';
}
// 超期判定：lastOkMs 为 0/空＝待首次；超过 every+grace 才算超期
// 问1301-03：跑过（runs>0）却从没成功（lastOkAt=0）不是「待首次」，是一直在失败——按超期报警（只严不松）；runs 缺省／0＝真没跑过才是待首次
function overdueOf(job, lastOkMs, nowMs, runs) {
  const t = Number(lastOkMs) || 0;
  if (!job) return { state: 'new', overMs: 0 };
  if (!t) return Number(runs) > 0 ? { state: 'over', overMs: job.every + job.grace } : { state: 'new', overMs: 0 };
  const late = Number(nowMs) - t - job.every - job.grace;
  if (late > 0) return { state: 'over', overMs: late + job.grace };   // 已超＝距「该成功」的时间：now - t - every
  return { state: 'ok', overMs: 0 };
}

// 记一次运行：成功刷新 lastOkAt，失败只记 lastErr（保留上次成功时间）
async function recordRun(db, key, ok, err, nowMs) {
  if (!BY_KEY[key]) return false;
  const now = Number(nowMs) > 0 ? Number(nowMs) : Date.now();
  let prev = null;
  try { const g = await db.collection(COLL).doc(key).get(); prev = g && g.data; } catch (e) { prev = null; }
  const lastOkAt = ok ? now : Number((prev && prev.lastOkAt) || 0);
  const data = { key: key, lastRunAt: now, lastOkAt: lastOkAt, lastErr: ok ? '' : String(err || '失败').slice(0, 80), runs: Number((prev && prev.runs) || 0) + 1 };
  await db.collection(COLL).doc(key).set({ data: data });
  return true;
}

// 2026-10-16 W2：周报隔开的坏单单号（只给运维）。同一份文档覆盖写；不是任务，不进任务清单
async function noteBad(db, codes, nowMs) {
  const list = (Array.isArray(codes) ? codes : []).map(String).filter(Boolean).slice(0, 20);
  await db.collection(COLL).doc('weeklyBad').set({ data: { key: 'weeklyBad', at: Number(nowMs) > 0 ? Number(nowMs) : Date.now(), codes: list, n: list.length } });
  return list.length;
}
async function badNow(db) {
  try { const g = await db.collection(COLL).doc('weeklyBad').get(); const d = g && g.data; return d ? { n: Number(d.n || 0), codes: Array.isArray(d.codes) ? d.codes.slice(0, 20) : [], at: stamp(d.at) } : { n: 0, codes: [], at: '' }; }
  catch (e) { return { n: 0, codes: [], at: '' }; }
}

async function lastOkMap(db, _) {
  const m = {};
  const runs = {};
  let down = false;
  try {
    const r = await db.collection(COLL).limit(50).get();
    ((r && r.data) || []).forEach(function (d) { m[String(d._id || d.key)] = Number(d.lastOkAt || 0); runs[String(d._id || d.key)] = Number(d.runs || 0); });
  } catch (e) { down = true; }
  // 每日邮件：exports 里 mailsent-日期 标记，status=sent 的最近一条
  let mailBiz = '';
  try {
    const r = await db.collection('exports').where({ type: 'mailMark', status: 'sent' }).orderBy('sentAt', 'desc').limit(1).get();
    const d = r && r.data && r.data[0];
    if (d) { m.dailyMail = Number(d.sentAt || d.at || 0); mailBiz = String(d.bizDate || ''); }
  } catch (e) { /* 读不出就当待首次 */ }
  return { map: m, runs: runs, mailBiz: mailBiz, down: down };
}

async function countOf(q) { try { const r = await q.count(); return Number((r && r.total) || 0); } catch (e) { return null; } }

// 页面数据：四格＋任务清单
async function health(db, _, nowMs) {
  const now = Number(nowMs) > 0 ? Number(nowMs) : Date.now();
  const lo = await lastOkMap(db, _);
  const jobs = JOBS.map(function (j) {
    const t = Number(lo.map[j.key] || 0);
    const o = overdueOf(j, t, now, lo.runs[j.key]);
    return { key: j.key, name: j.name, period: j.period, last: stamp(t), state: o.state, over: o.state === 'over' ? overText(o.overMs) : '' };
  });
  let weekly = '';
  try {
    const r = await db.collection('weekly_report_snap').where({ snapshotStatus: 'sealed' }).orderBy('period.current.1', 'desc').limit(1).get();
    const d = r && r.data && r.data[0];
    const e = d && d.period && d.period.current && d.period.current[1];
    if (e) weekly = String(e).slice(5);
  } catch (e) { weekly = ''; }
  const unknownN = await countOf(db.collection('reqResults').where({ code: 'error' }));
  const f1 = await countOf(db.collection('ai_trade_outbox').where({ state: _.in(['failed', 'unknown']) }));
  return {
    cells: {
      daily: lo.mailBiz ? lo.mailBiz.slice(5) : '',
      weekly: weekly,
      unknown: unknownN, failed: f1
    },
    weeklyBad: await badNow(db),
    jobs: mergeDog(jobs, await dogRows(db, now))   // 问1302-02：看门狗停跳／未解决的自检告警当「超期」行标红
  };
}

// 任务中心：超期任务（每个超期任务一张，objectId＝任务 key）
async function overdueRows(db, _, nowMs) {
  const now = Number(nowMs) > 0 ? Number(nowMs) : Date.now();
  const lo = await lastOkMap(db, _);
  const out = [];
  for (const j of JOBS) {
    const t = Number(lo.map[j.key] || 0);
    const o = overdueOf(j, t, now, lo.runs[j.key]);
    if (o.state !== 'over') continue;
    const row = { key: j.key, name: j.name, period: j.period, last: stamp(t), over: overText(o.overMs), overMs: o.overMs, lastMs: t, backlog: null };
    if (j.key === 'hourlySweep') row.backlog = await countOf(db.collection('reqResults').where({ code: 'error' }));
    out.push(row);
  }
  return mergeDog(out, await dogRows(db, now));
}
// 问1302-02：云端看门狗的两类红行（自己停跳、今天未解决的告警）；读不出不拦看板
async function dogRows(db, now) {
  try { return await require('./watchdog.js').boardRows(db, now, stamp); } catch (e) { return []; }
}

module.exports = { COLL, JOBS, overdueOf, recordRun, noteBad, badNow, health, overdueRows, stamp, overText };
