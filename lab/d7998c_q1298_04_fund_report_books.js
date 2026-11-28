'use strict';
// -*- coding: utf-8 -*-
// d7998c · 问1298-04：日报邮件、周报的额度按所选账读（CONFIG／CONFIG#集采分公司／CONFIG#物资贸易总部），不再一律用自营那份
//   断言：①周报 inventory 三本账各取本账额度（占用率＝本账已用÷本账额度）；②日报 buildDailyReport 三账各取本账 fundLimit，集采／本部没配额度＝「额度暂不可用」不拿 480 万；
//   ③weekly_sources 读三份配置（d612 另核）。反证：周报恢复只认 CONFIG、日报恢复只读 CONFIG 均须红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7998c_q1298_04_fund_report_books.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const cp = require('child_process');
const { load, S } = require('./load');
const MUTS = [
  ['M1 周报额度恢复只认自营 CONFIG', 'cloudfunctions/ai/weeklyreport.js', "x._id === (bk ? 'CONFIG#' + bk : 'CONFIG')", "x._id === 'CONFIG'"],
  ['M2 周报（api 副本）额度恢复只认自营 CONFIG', 'cloudfunctions/api/weeklyreport.js', "x._id === (bk ? 'CONFIG#' + bk : 'CONFIG')", "x._id === 'CONFIG'"],
  ['M3 日报额度恢复只读自营 CONFIG', 'cloudfunctions/dailyExportMail/report.js', "db.collection(MILL).doc(MAILBK.get().owner ? CONFIG_ID + '#' + MAILBK.get().owner : CONFIG_ID)", "db.collection(MILL).doc(CONFIG_ID)"],
  ['M4 日报集采／本部没配额度时顶自营期初', 'cloudfunctions/dailyExportMail/report.js', "? (MAILBK.get().owner ? { fundDown: true } : {}) :", "? {} :"]
];
const MI = process.env.D7998C_MUT === undefined ? -1 : Number(process.env.D7998C_MUT);
const rep = f => (MI >= 0 && MUTS[MI][1] === f) ? [{ from: MUTS[MI][2], to: MUTS[MI][3] }] : [];
const CS = '集采分公司', HQ = '物资贸易总部';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d7998c】问1298-04 日报／周报额度按账' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  const LIM = { '': 1100000, [CS]: 2200000, [HQ]: 3300000 };
  const cfgs = [{ _id: 'CONFIG', fundLimit: LIM[''] }, { _id: 'CONFIG#' + CS, fundLimit: LIM[CS] }, { _id: 'CONFIG#' + HQ, fundLimit: LIM[HQ] }];
  const IN = bk => Object.assign({ _id: 'I' + bk, code: 'I' + bk, mode: 'in', date: '2026-11-02', voided: false, items: [{ spec: 'Φ20×12000', weight: 10, settled: true, costPrice: 1000 }] }, bk ? { stockOwner: bk } : {});
  for (const f of ['cloudfunctions/ai/weeklyreport.js', 'cloudfunctions/api/weeklyreport.js']) {
    const WR = load(f, { replace: rep(f) });
    const tag = f.indexOf('/ai/') > 0 ? 'ai' : 'api';
    for (const bk of ['', CS, HQ]) {
      const inv = WR.inventory([IN(bk)], [], cfgs, '2026-11-15', null, '2026-11-09', undefined, false, bk);
      const used = inv.fundUsedFen / 100, want = used / LIM[bk] * 100;
      ok(used > 0 && Math.abs(inv.fundOccupancyPct - want) < 1e-6, '①' + tag + ' 周报「' + (bk || '自营') + '」占用率＝本账已用÷本账额度（已用 ' + used + '，额度 ' + LIM[bk] + '，得 ' + inv.fundOccupancyPct + '，应 ' + want + '）');
    }
  }
  const MR = load('cloudfunctions/dailyExportMail/report.js', { replace: rep('cloudfunctions/dailyExportMail/report.js') });
  const MB = require('../cloudfunctions/dailyExportMail/mailbook.js');
  for (const [key, bk] of [['self', ''], ['cs', CS], ['hq', HQ]]) {
    MB.set(key);
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    ['orders', 'prices'].forEach(c => { S[c] = []; });
    S.millstock = cfgs.map(c => Object.assign({}, c));
    const r = await MR.buildDailyReport('2026-11-15');
    ok(r.brief.fund && r.brief.fund.limit === LIM[bk] && !r.brief.fund.down, '②日报「' + (bk || '自营') + '」额度取本账（得 ' + (r.brief.fund && r.brief.fund.limit) + '，应 ' + LIM[bk] + '）');
  }
  for (const [key, bk] of [['cs', CS], ['hq', HQ]]) {
    MB.set(key);
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    ['orders', 'prices'].forEach(c => { S[c] = []; });
    S.millstock = [{ _id: 'CONFIG', fundLimit: LIM[''] }];
    const r = await MR.buildDailyReport('2026-11-15');
    ok(r.brief.fund && r.brief.fund.down === true && r.brief.fund.limit === null, '②日报「' + bk + '」没配额度＝额度暂不可用，不拿自营额度或 480 万顶（down ' + (r.brief.fund && r.brief.fund.down) + '）');
  }
  MB.set('self');
  if (MI < 0) {
    for (let i = 0; i < MUTS.length; i++) {
      const o = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D7998C_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
      ok(o.status !== 0 && /❌/.test(o.stdout || ''), '反证 ' + MUTS[i][0] + ' 撤改即红');
    }
  }
  console.log(bad ? '\n❌ d7998c 有 ' + bad + ' 处不对' : '\n✅ d7998c 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
