// -*- coding: utf-8 -*-
'use strict';
// 演练 d8234（问1298-03 补，审核退补三处）：①日报／晨会批量 dailyJob、briefInputsOf 额度读自营账 CONFIG，不读寄存账、也不被寄存账文档带偏
//   ②aitrade/source-facts.js cashOf 按账：自营读 CONFIG、已用只算自营单；集采读 CONFIG#集采分公司、已用只算集采单；没配的寄存账额度 0；
//     自营没有单、只有寄存单时，自营已用也是 0（不靠「单据同属一个账」兜底）
//   反证（不带 MUT 先跑正例，再子进程各撤一处必须以 1 退出）：1 cashOf 不按账选文档  2 cashOf 已用不传账  3 日报批量读错账（读集采文档）
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const cp = require('child_process'), path = require('path');
const LM = require('./lib_d313x');
const MUTS = {
  '1': ['cloudfunctions/aitrade/source-facts.js', "r._id === docId", "r._id === 'CONFIG'"],
  '2': ['cloudfunctions/aitrade/source-facts.js', "res.prices.rows), book)", "res.prices.rows))"],
  '3': ['cloudfunctions/ai/index.js', "const DAILY_BOOK = '';", "const DAILY_BOOK = '集采分公司';"]
};
const MUT = String(process.env.MUT || '');
if (MUT) LM.mutate(MUTS);
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  if (!MUT) for (const m of Object.keys(MUTS)) { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8', timeout: 120000 }); ok(r.status === 1, '反证 ' + m + ' 必须红：退出码 ' + r.status); }
  const R = path.join(__dirname, '..');
  const { load, S } = require('./load');
  const JC = '集采分公司', BU = '物资贸易总部', DAY = '2026-10-16', SPEC = 'Φ20×12000';
  // ① cashOf
  const SF = require(path.join(R, 'cloudfunctions/aitrade/source-facts.js'));
  const line = (w, amt) => ({ spec: SPEC, weight: w, pieces: 0, settled: true, costPrice: amt / w, costAmount: amt });
  const od = (id, owner, w, amt) => Object.assign({ _id: id, code: id, mode: 'in', date: '2026-10-01', voided: false, items: [line(w, amt)] }, owner ? { stockOwner: owner } : {});
  const full = rows => ({ complete: true, stable: true, rows });
  const res = {
    millstock: full([{ _id: 'CONFIG', fundLimit: 4800000 }, { _id: 'CONFIG#' + JC, fundLimit: 2000000 }]),
    prices: full([]), orders: full([])
  };
  const ords = [od('s1', '', 10, 40000), od('j1', JC, 5, 30000)];
  const self = SF.cashOf(res, DAY, ords, ''), jc = SF.cashOf(res, DAY, ords, JC), bu = SF.cashOf(res, DAY, ords, BU);
  ok(self && self.limitFen === 480000000 && self.usedFen === 4000000 && self.availableFen === 476000000, '自营：额度 480 万、已用只算自营单 4 万：' + JSON.stringify(self));
  ok(jc && jc.limitFen === 200000000 && jc.usedFen === 3000000, '集采：额度读 CONFIG#集采 200 万、已用只算集采单 3 万：' + JSON.stringify(jc));
  ok(bu && bu.limitFen === 0 && bu.usedFen === 0 && bu.availableFen === 0, '本部没配额度：全 0，不套自营 480 万：' + JSON.stringify(bu));
  const selfNone = SF.cashOf(res, DAY, [od('j1', JC, 5, 30000)], '');
  ok(selfNone && selfNone.usedFen === 0 && selfNone.limitFen === 480000000, '自营没有单、只有集采单：自营已用 0，不把集采货款算进来：' + JSON.stringify(selfNone));
  // ② 日报批量：自营口径，额度读 CONFIG
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = []; S.plans = []; S.orders = [od('s1', '', 10, 40000), od('j1', JC, 5, 30000)];
  S.prices = [{ _id: 'p1', date: '2026-09-01', spread: 0, items: [{ diameter: 20, category: '螺纹钢', mill: 4100, price: 4100 }] }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 4800000 }, { _id: 'CONFIG#' + JC, fundLimit: 9990000 }];
  const ai = load('cloudfunctions/ai/index.js');
  const bi = await ai._t.briefInputsOf(DAY);
  const j = JSON.stringify(bi);
  ok(/480/.test(j) && !/999/.test(j), '日报备料额度读自营 480 万，不带集采 999 万：' + j.slice(0, 160));
  console.log(bad ? 'd8234 有失败：' + bad : 'd8234 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
