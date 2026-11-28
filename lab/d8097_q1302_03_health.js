// -*- coding: utf-8 -*-
// d8097 · 问1302-03：expertIngest kind:"health" 云端健康自检。
// 钥匙错 401；响应形状固定；缺产出 green=false 且 miss 写名；看门狗心跳过期红；响应不含数值型业务字段；只读（不写库、不记数）；JOBS 镜像与 api/opsboard.js 一致。
// 运行：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8097_q1302_03_health.js
'use strict';
const path = require('path'), fs = require('fs');
const CF = path.join(__dirname, '..', 'cloudfunctions');
const core = require(path.join(CF, 'expertIngest', 'core.js')), H = require(path.join(CF, 'expertIngest', 'health.js'));
const { fakeDb } = require('./q1241_fakedb.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const KEY = 'mk-test-only';   // 演练假值
const DAY = '2026-12-02';       // 周三、非 1 号
const at = (hm, day) => Date.parse((day || DAY) + 'T' + hm + ':00+08:00');
const call = (db, now, body, key) => core.handle({ httpMethod: 'POST', headers: {}, body: JSON.stringify(Object.assign({ ingestKey: key === undefined ? KEY : key }, body)) }, { db, key: KEY, now }).then(r => Object.assign({ code: r.statusCode }, JSON.parse(r.body)));
const put = (db, c, id, data) => db.collection(c).doc(id).set({ data });
const nowIso = ms => new Date(ms).toISOString();
// 一个「全绿」的库：当天各产出齐、任务都新鲜、智能体刚跑完、看门狗刚跳
async function green(now, day) {
  const db = fakeDb(); day = day || DAY;
  await put(db, 'market_briefs', day, { x: 1 }); await put(db, 'aidaily', day, { x: 1 }); await put(db, 'expert_ingest_cnt', day, { n: 3, day });
  for (const t of ['market', 'daily', 'weekly', 'monthly']) for (const a of ['all3', 'trade']) {
    await put(db, 'brief_pack', day + '_' + t + '_' + a, { day, slot: t + '_' + a, type: t, aud: a });
    await put(db, 'brief_final', day + '_' + t + '_' + a, { day, slot: t + '_' + a, type: t, aud: a });
  }
  for (const j of H.JOBS) await put(db, 'ops_job_runs', j.key, { key: j.key, lastRunAt: now - 600e3, lastOkAt: now - 600e3, lastErr: '', runs: 5 });
  await put(db, 'ops_job_runs', H.DOG, { key: H.DOG, lastRunAt: now - 600e3, lastOkAt: now - 600e3, lastErr: '', runs: 5 });
  for (const k of ['scan', 'send']) await put(db, 'ai_trade_runs', 'RUN_' + k, { lastCompletedAt: nowIso(now - 300e3), errorCodes: [] });
  return db;
}
const miss = (r, name) => (r.items.find(i => i.name === name) || {}).miss;
(async () => {
  const now = at('11:00');
  console.log('— 钥匙与形状');
  let db = await green(now);
  let r = await call(db, now, { kind: 'health' }, 'wrong');
  ok(r.code === 401 && r.ok === false && !('green' in r), '钥匙错 → 401，不给任何自检内容');
  r = await call(db, now, { kind: 'health' }, '');
  ok(r.code === 401, '不带钥匙 → 401');
  r = await call(db, now, { kind: 'health' });
  ok(r.code === 200 && r.ok === true && r.green === true && r.day === DAY, '全绿库：200、ok、green:true、day 对');
  ok(Object.keys(r).sort().join() === 'day,green,items,ok,watchdogAt,code'.split(',').sort().join(), '顶层字段只有 ok/day/green/items/watchdogAt');
  ok(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+08:00$/.test(r.watchdogAt) && r.watchdogAt.startsWith(DAY + 'T11:00:00'), 'watchdogAt 是带 +08:00 的 ISO，且是本次自检时刻');
  ok(r.items.every(i => Object.keys(i).sort().join() === 'miss,name,ok' && typeof i.ok === 'boolean' && Array.isArray(i.miss)), '每项只有 name/ok/miss');
  const names = r.items.map(i => i.name);
  ok(['行情简报', 'AI日报', '观点进数', '行情分析', '日报分析', '定时任务', '智能体轮询', '看门狗'].every(n => names.includes(n)) && !names.includes('周报分析') && !names.includes('月报分析'), '周三：有行情/日报分析，没有周报/月报分析');
  const w = await green(at('11:00', '2026-11-30'), '2026-11-30');   // 周一
  const rw = await call(w, at('11:00', '2026-11-30'), { kind: 'health' });
  ok(rw.items.some(i => i.name === '周报分析') && !rw.items.some(i => i.name === '月报分析'), '周一加周报分析');
  const m1 = await green(at('11:00', '2026-12-01'), '2026-12-01');
  const rm = await call(m1, at('11:00', '2026-12-01'), { kind: 'health' });
  ok(rm.items.some(i => i.name === '月报分析'), '1 号加月报分析');

  console.log('— 只读');
  const before = JSON.stringify(db.S);
  await call(db, now, { kind: 'health' });
  ok(JSON.stringify(db.S) === before, '自检前后库内容逐字相同（不写库、不记数）');

  console.log('— 缺产出 → green=false 并写名');
  const cases = [
    ['行情简报', db => delete db.S.market_briefs[DAY]],
    ['AI日报', db => delete db.S.aidaily[DAY]],
    ['观点进数', db => { db.S.expert_ingest_cnt[DAY].n = 0; }],
    ['日报分析', db => delete db.S.brief_final[DAY + '_daily_trade']],
    ['行情分析', db => { Object.keys(db.S.brief_pack).filter(k => /_market_/.test(k)).forEach(k => delete db.S.brief_pack[k]); }],
    ['定时任务', db => { db.S.ops_job_runs.briefFinal.lastErr = '失败'; }],
    ['智能体轮询', db => { db.S.ai_trade_runs.RUN_scan.errorCodes = ['X']; }]
  ];
  for (const [nm, f] of cases) {
    const d2 = await green(now); await f(d2);
    const x = await call(d2, now, { kind: 'health' });
    ok(x.green === false && miss(x, nm).length > 0 && x.items.filter(i => i.ok).length === x.items.length - 1, nm + ' 缺 → green:false，只这一项红且 miss 写明');
  }
  let d3 = await green(now); delete d3.S.brief_final[DAY + '_daily_trade'];
  let x = await call(d3, now, { kind: 'health' });
  ok(miss(x, '日报分析').join() === 'daily_trade', '日报分析缺的是哪个位：daily_trade（只写位名）');
  d3 = await green(now); d3.S.ops_job_runs.briefFinal.lastOkAt = 0; d3.S.ops_job_runs.briefFinal.runs = 3;
  x = await call(d3, now, { kind: 'health' });
  ok(miss(x, '定时任务').join() === 'briefFinal', '跑过却从没成功 → 定时任务红，写任务键');
  d3 = await green(now); d3.S.ops_job_runs.hourlySweep.lastOkAt = now - 5 * 3600e3;
  x = await call(d3, now, { kind: 'health' });
  ok(miss(x, '定时任务').join() === 'hourlySweep', '超期（周期＋宽限）→ 红');
  console.log('— 时刻门槛：还没到点不算缺');
  const early = at('05:00'); d3 = await green(early); delete d3.S.market_briefs[DAY]; delete d3.S.aidaily[DAY]; delete d3.S.expert_ingest_cnt[DAY]; delete d3.S.brief_final;
  x = await call(d3, early, { kind: 'health' });
  ok(x.items.filter(i => ['行情简报', 'AI日报', '观点进数', '日报分析', '行情分析'].includes(i.name)).every(i => i.ok), '05:00 前：简报、日报、进数、分析稿都还没到点，不红');
  const late = at('09:00'); d3 = await green(late); delete d3.S.market_briefs[DAY];
  x = await call(d3, late, { kind: 'health' });
  ok(miss(x, '行情简报').length === 1, '08:40 后没有行情简报 → 红');

  console.log('— 看门狗心跳过期红');
  d3 = await green(now); d3.S.ops_job_runs[H.DOG].lastOkAt = now - 3 * 3600e3;
  x = await call(d3, now, { kind: 'health' });
  ok(x.green === false && miss(x, '看门狗').length === 1, '心跳 3 小时没跳 → 看门狗红、整体 green:false');
  d3 = await green(now); d3.S.ops_job_runs[H.DOG].lastOkAt = 0;
  x = await call(d3, now, { kind: 'health' });
  ok(miss(x, '看门狗').length === 1, '看门狗跑过却从没成功 → 红');
  d3 = await green(now); delete d3.S.ops_job_runs[H.DOG];
  x = await call(d3, now, { kind: 'health' });
  ok(miss(x, '看门狗').length === 0, '看门狗还没启动过（1302-02 未上线）→ 待首次，不红');

  console.log('— 反证：响应没有数值型业务字段，也不带钥匙');
  const dirty = await green(now); dirty.S.market_briefs[DAY] = { price: 3456.789, cust: '某某客户' }; dirty.S.ops_job_runs.briefFinal.lastErr = '失败 张三 123.456';
  x = await call(dirty, now, { kind: 'health' });
  const raw = JSON.stringify(x);
  const nums = []; (function w(v, k) { if (typeof v === 'number') nums.push(k); else if (v && typeof v === 'object') Object.keys(v).forEach(kk => w(v[kk], kk)); })(x);
  ok(nums.length === 1 && nums[0] === 'code', '除测试自加的 code 外，响应里没有任何数值字段');
  ok(!/3456|某某客户|张三|123\.456/.test(raw), '库里的业务数、客户名、人名、lastErr 原文都不进响应');
  ok(!raw.includes(KEY), '响应不回显钥匙');
  ok(x.items.every(i => i.miss.every(s => typeof s === 'string' && s.length <= 24)), 'miss 只放短名字');
  console.log('— 任务周期镜像与 api/opsboard.js 一致');
  const ob = fs.readFileSync(path.join(CF, 'api', 'opsboard.js'), 'utf8');
  const hrs = e => e.replace(/\s/g, '').split('*').reduce((a, b) => a * (b === 'H' ? 1 : Number(b)), 1);
  let same = true, cnt = 0;
  ob.split('\n').forEach(l => { const m = /key: '(\w+)'.*every: ([^,]+), grace: ([^,]+),/.exec(l); if (!m) return; cnt++; const j = H.JOBS.find(z => z.key === m[1]); if (!j || j.every !== hrs(m[2]) * 3600e3 || j.grace !== hrs(m[3]) * 3600e3) same = false; });
  ok(same && cnt === H.JOBS.length, 'health.js 的 JOBS（键、周期、宽限）与 opsboard.js 逐条一致，共 ' + cnt + ' 条');
  console.log(bad ? '✗ 失败 ' + bad : '✓ d8097 全过');
  process.exit(bad ? 1 : 0);
})();
