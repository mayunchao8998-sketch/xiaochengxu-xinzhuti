// -*- coding: utf-8 -*-
// 问1241：测试模式——内存／测试集合的演练夹具＋「模拟写稿方」＋六个场景的全流程剧本。不读环境变量、不碰钥匙、不读正式集合。
// 剧本按北京时间时间线走：00:30 备数 → 01:00 行情 → 01:30 日报 → （周一 02:00 周报／1 号 02:30 月报）→ 03:30 补写一次 → 04:00 Muse 交稿 → 04:30 挑稿 → 05:00 定稿 → 07:00 后才发通知。
'use strict';
const G = require('./gate.js'), I = require('./intake.js'), D = require('./desk.js'), FB = require('./fallback.js');

// ---- 内存库：get/set/list/add，集合名原样（带 test_ 前缀的也是它自己的一个桶）
function memDb() {
  const S = {};
  const bucket = c => (S[c] = S[c] || {});
  return {
    S,
    get: async (c, id) => (bucket(c)[id] ? JSON.parse(JSON.stringify(bucket(c)[id])) : null),
    set: async (c, id, data) => { bucket(c)[id] = JSON.parse(JSON.stringify(data)); },
    list: async (c, day) => Object.keys(bucket(c)).map(k => JSON.parse(JSON.stringify(bucket(c)[k]))).filter(x => x.day === day),
    add: async (c, data) => { bucket(c)['a' + Object.keys(bucket(c)).length] = JSON.parse(JSON.stringify(data)); }
  };
}
// ---- 夹具：三家各有入库、出库、计划，建龙价一条线（不含客户名人名）
const SP = 'Φ25×12000';
function fixture(day) {
  const d = (n) => { const t = new Date(Date.parse(day + 'T00:00:00Z') - n * 86400000); return t.toISOString().slice(0, 10); };
  const inO = (id, date, w, cp, ex) => Object.assign({ _id: id, code: id, mode: 'in', date, items: [{ spec: SP, weight: w, settled: true, costPrice: cp, costAmount: w * cp }] }, ex || {});
  const outO = (id, date, w, sale, ex) => Object.assign({ _id: id, code: id, mode: 'out', date, wxStatus: 'done', items: [{ spec: SP, weight: w, saleAmount: w * sale }] }, ex || {});
  const orders = [
    inO('S1', d(40), 100, 3000), inO('S2', d(12), 60, 3100), outO('S3', d(6), 40, 3400),
    inO('C1', d(20), 80, 3050, { stockOwner: '集采分公司' }), outO('C2', d(5), 25, 3380, { stockOwner: '集采分公司' }),
    inO('H1', d(10), 50, 3100, { stockOwner: '物资贸易总部' }), outO('H2', d(4), 15, 3420, { stockOwner: '物资贸易总部' })
  ];
  const plans = [{ _id: 'p1', status: 'approved', rows: [{ spec: SP, weight: 12 }] }, { _id: 'p2', status: 'approved', stockOwner: '集采分公司', rows: [{ spec: SP, weight: 5 }] }];
  const prices = [];
  for (let i = 8; i >= 0; i--) { const dt = d(i); const wd = new Date(dt + 'T00:00:00Z').getUTCDay(); if (wd === 0 || wd === 6) continue; prices.push({ date: dt, spread: 103, items: [{ diameter: 25, category: '螺纹钢', mill: 3300 + (8 - i) * 5 }] }); }
  return { orders, plans, prices, mdata: [], views: [] };
}

// ---- 模拟写稿方：按备数包造稿。数全抄备数包（用程序句同款抄法），再按场景改坏
const CROSS_WORD = { '山晋自营': '山晋自营', '集采分公司': '集采分公司', '物贸本部': '物贸本部' };
function goodDoc(pack, writer) {
  const base = FB.doc(pack);
  const lead = writer === 'claude' ? '稳中有升，库存健康。' : '备份稿，数以备数为准。';
  return Object.assign({}, base, { title: pack.day + pack.typeName + (writer === 'claude' ? '（Claude）' : '（Muse）'), body: lead + base.body.replace('这是程序按备数自动生成的简版。', '') });
}
function badNumberDoc(pack, writer) { const g = goodDoc(pack, writer); g.body += '另有库存123456.789吨。'; return g; }
function crossDoc(pack, writer) {
  const g = goodDoc(pack, writer), other = Object.keys(CROSS_WORD).filter(n => pack.books.indexOf(n) < 0)[0];
  if (other) g.body += '另外' + CROSS_WORD[other] + '也值得看。';
  else g.body += '另有待核吨数。';   // 三家都在的包没有“别家”可串，改用禁词反证
  return g;
}
function forbidDoc(pack, writer) { const g = goodDoc(pack, writer); g.body += '磅差已计入。'; return g; }

// ---- 六个场景：各自一个 testDate（周一的 1 号都不选，免得夹带周报月报，除非场景要）
// claude(slotInfo, round)：'good' | 'quota' | 'bad_number' | 'cross'；round 1＝正常写稿，2＝03:30 补写
// muse(slotInfo)：'good' | 'bad_number' | 'cross' | 'forbid' | 'missing'
const SCEN = {
  a: { testDate: '2026-12-02', 名: '全天没额度，所有份落到 Muse', claude: () => 'quota', muse: () => 'good' },
  b: { testDate: '2026-12-03', 名: '写到一半没额度：行情 Claude，日报前两份 Claude、其余落 Muse', claude: (s, r) => (s.type === 'market' || s.dailyIdx < 2 ? 'good' : 'quota'), muse: () => 'good' },
  c: { testDate: '2026-12-04', 名: '03:30 补写仍没额度：不再试，04:30 照常挑', probe3: true, claude: s => (s.type === 'market' ? 'good' : 'quota'), muse: () => 'good' },
  d: { testDate: '2026-12-05', 名: 'Claude 和 Muse 都缺：全部程序句，05:00 照常定稿', claude: () => 'quota', muse: () => 'missing' },
  e: { testDate: '2026-12-08', 名: 'Muse 稿数错或串家被拒，落程序句', claude: () => 'quota', muse: s => ['bad_number', 'cross', 'forbid'][s.idx % 3] },
  f: { testDate: '2026-12-09', 名: '每份记档位；夜里不推；混合', claude: s => (s.type === 'market' ? 'good' : s.aud === 'all3' ? 'good' : s.aud === 'trade' ? 'bad_number' : 'quota'), muse: s => (s.aud === 'cs' ? 'missing' : 'good') }
};
const MAKER = { good: goodDoc, bad_number: badNumberDoc, cross: crossDoc, forbid: forbidDoc };

// 跑一场。opts：{ db（缺省内存库）, test（缺省 true）, log(fn) }；返回各步骤结果与最终状态。
async function runScenario(key, opts) {
  const sc = SCEN[key]; if (!sc) throw new Error('没有这个场景：' + key);
  return runFlow(sc, Object.assign({ db: memDb(), test: true }, opts || {}));
}
async function runFlow(sc, o) {
  const day = sc.testDate, d = o.db, test = o.test !== false, ctx = (hh, mm) => ({ d, test, day, now: D.atBj(day, hh, mm) });
  const out = { day, steps: {} };
  // 00:30 备数（夹具数据）
  out.steps.prep = await D.prepDay(Object.assign(ctx(0, 30), { load: async () => fixture(day) }));
  const packs = [];
  for (const s of out.steps.prep.slots) packs.push(await d.get(I.coll('brief_pack', test), I.idPack(day, s)));
  const info = p => { const same = packs.filter(x => x.type === p.type); return { type: p.type, aud: p.aud, idx: packs.indexOf(p), dailyIdx: same.indexOf(p), slot: p.id }; };
  const claudeRound = async (hh, mm, round) => {
    const c = ctx(hh, mm), pulled = {};
    for (const a of Object.keys(G.AUDS)) pulled[a] = (await D.pullPacks(c, round === 2 ? { aud: a, missing: 'claude' } : { aud: a })).items;
    const seq = [].concat.apply([], Object.keys(pulled).map(a => pulled[a]));
    const n = { accepted: 0, rejected: 0, failed: 0, tried_enough: 0 };
    for (const it of seq) {
      const p = packs.filter(x => x.id === it.id)[0], act = sc.claude(info(p), round);
      if (act === 'quota') { const r = await D.reportFail(c, { slot: p.id, writer: 'claude', reason: 'quota_simulated' }); n[r.result === 'failed' ? 'failed' : 'tried_enough']++; }
      else { const r = await D.acceptPush(c, { slot: p.id, writer: 'claude', doc: MAKER[act](p, 'claude') }); n[r.result] = (n[r.result] || 0) + 1; if (r.result === 'rejected') n.rejected = n.rejected; }
    }
    return n;
  };
  out.steps.claude1 = await claudeRound(1, 0, 1);
  out.steps.claude2 = await claudeRound(3, 30, 2);   // 03:30 补写一次
  if (sc.probe3) {   // 模拟有人想第 3 次再试：服务端不再记、补写口也不再给
    const c = ctx(3, 45), n = { tried_enough: 0, other: 0 };
    for (const p of packs) { if (sc.claude(info(p), 2) !== 'quota') continue; const r = await D.reportFail(c, { slot: p.id, writer: 'claude', reason: 'quota_simulated' }); n[r.result === 'tried_enough' ? 'tried_enough' : 'other']++; }
    let left = 0; for (const a of Object.keys(G.AUDS)) left += (await D.pullPacks(c, { aud: a, missing: 'claude' })).items.length;
    out.steps.probe3 = Object.assign(n, { 补写口还剩: left });
  }
  const m = { accepted: 0, rejected: 0, missing: 0 };
  for (const p of packs) {
    const act = sc.muse(info(p)); if (act === 'missing') { m.missing++; continue; }
    const r = await D.acceptPush(ctx(4, 0), { slot: p.id, writer: 'muse', doc: MAKER[act](p, 'muse') }); m[r.result] = (m[r.result] || 0) + 1;
  }
  out.steps.muse = m;
  out.steps.pick = await D.pickDay(ctx(4, 30));
  out.steps.visible0430 = await visibleCount(d, test, day, D.atBj(day, 4, 59));   // 05:00 前读不到
  out.steps.final = await D.finalizeDay(ctx(5, 0));
  out.steps.visible0500 = await visibleCount(d, test, day, D.atBj(day, 5, 0));
  out.steps.notice0300 = await D.dueNotices(ctx(3, 0));
  out.steps.notice0600 = await D.dueNotices(ctx(6, 59));
  out.steps.notice0700 = await D.dueNotices(ctx(7, 0));
  out.steps.notice2230 = await D.dueNotices(ctx(22, 30));
  out.status = await D.statusOf(ctx(5, 1));
  return out;
}
async function visibleCount(d, test, day, now) {
  let n = 0; for (const a of Object.keys(G.AUDS)) n += (await D.readFinal({ d, test, day, now }, { aud: a })).items.length; return n;
}
module.exports = { memDb, fixture, goodDoc, badNumberDoc, crossDoc, forbidDoc, SCEN, runScenario, runFlow, visibleCount };
