// -*- coding: utf-8 -*-
// d5960 · 问584-①3（问550 补）：看板换账后，运维／公司领导的读请求留痕要记真人原身份（meIn），所看的账另记 book；不许记成换后的 boss。
//   反证：D5960_MUT=1 分发层留痕改回换账后的 me；D5960_MUT=2 usage.js 不记 book。不带 MUT 时自己逐个起子进程，两个都必须红。末行「结果：…」。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5960_q584_usage_real_me.js
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const MUT = Number(process.env.D5960_MUT || 0);
const SW = {
  1: ['cloudfunctions/api/index.js', 'await USAGE.note(db, _, meIn, action, __res, Date.now(), __t0, (me && me._bookView) ? String(me.orgUnit || \'\') : \'\');', 'await USAGE.note(db, _, me, action, __res, Date.now(), __t0);'],
  2: ['cloudfunctions/api/usage.js', "const bk = typeof book === 'string' && book ? book : '';", "const bk = '';"],
};
if (MUT) {
  const [f, a, b] = SW[MUT]; const rd = fs.readFileSync;
  fs.readFileSync = function (p, ...rest) {
    const t = rd.call(this, p, ...rest);
    if (typeof t !== 'string' || String(p).indexOf(f) < 0) return t;
    if (t.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 40)); process.exit(3); }
    return t.replace(a, b);
  };
}
let mut = '';
if (!MUT) {
  const res = [];
  for (const m of Object.keys(SW)) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5960_MUT: m }), encoding: 'utf8' });
    const red = /❌/.test(r.stdout || '') && !/撤修锚点没找到/.test(r.stdout || '');
    res.push('M' + m + (red ? '红' : '没红'));
  }
  mut = res.join('、');
}
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const UG = require('../cloudfunctions/api/usage.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司';
function seed() {
  UG.resetMemory();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  S.users = [
    { _id: 'FAKE_U_admin', _openid: 'FAKE_admin', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部', company: '山西建投物资贸易有限公司' },
    { _id: 'FAKE_U_boss', _openid: 'FAKE_boss', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导', company: '山西建投物资贸易有限公司' },
  ];
}
const q = (who, action, extra) => { as('FAKE_' + who); return api.main(Object.assign({ action: action }, extra || {})); };
(async () => {
  console.log('\n【d5960】问584-①3 换账后读请求留痕记真人原身份' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const W = UG.weekOf(Date.now());
  for (const who of ['admin', 'boss']) {
    seed();
    const r = await q(who, 'custStockList', { book: JC });
    const rows = S.usage_week || [], act = S.usage_active || [];
    const mine = rows.filter(x => x.action === 'custStockList');
    ok(r && r.ok, who + '：带 book＝集采读 custStockList 办成（' + (r && (r.msg || r.ok)) + '）');
    ok(mine.length === 1 && mine[0].role === who, who + '：留痕岗位记真人 ' + who + '，不是换后的 boss 视图（实际 ' + JSON.stringify(mine.map(x => x.role)) + '）');
    ok(mine.length === 1 && mine[0].book === JC && mine[0]._id === W + '_' + who + '_custStockList_' + JC, who + '：另记所看账 book＝集采，且与本人账分开记（' + JSON.stringify(mine[0] || {}) + '）');
    ok(act.length === 1 && act[0].role === who && act[0].uid === 'FAKE_U_' + who, who + '：本周活跃记真人（' + JSON.stringify(act) + '）');
    // 不带 book：照旧一条、无 book 字段
    seed();
    await q(who, 'custStockList', {});
    const m2 = (S.usage_week || []).filter(x => x.action === 'custStockList');
    ok(m2.length === 1 && m2[0].role === who && !('book' in m2[0]) && m2[0]._id === W + '_' + who + '_custStockList', who + '：看自己的账不带 book 字段、键不变');
  }
  if (!MUT) ok(mut === 'M1红、M2红', '反证：' + mut);
  console.log('结果：' + (bad ? '有 ' + bad + ' 项没过' : 'd5960 全过 ' + n + ' 项'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常 ' + (e && e.stack)); process.exit(1); });
