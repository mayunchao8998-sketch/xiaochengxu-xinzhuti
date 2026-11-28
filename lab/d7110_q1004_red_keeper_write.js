// -*- coding: utf-8 -*-
// d7110 · 问1004 W3 乙3／乙2／乙4 写口跨账：库管拿别家账的单号直调 markPlanExported／reviewRetake
//   现红＝坐实缺陷：actMarkPlanExported（index.js:11035）只判 isKeeper、markOneOrderExported 无归属判；
//                   actReviewRetake（index.js:15835）只判 keeper/admin；permtable 库管 scope 为 any，tableGate 不拦。
//   正确口径：三家各一本账，库管调别家账的出库单／入库单，返回无权限，且那张单一个字不变。
//   反证：D7110_MUT=1 摘掉 markOneOrderExported／reviewRetake 两处账本闸，应变红（问1104-33 由「补判变绿」改为「撤修变红」）
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D7110_MUT || 0);
const FA = path.join(ROOT, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
function swapAll(pairs) { let s = BAK; for (const [a, b] of pairs) { if (s.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 40)); process.exit(2); } s = s.replace(a, b); } fs.writeFileSync(FA, s); }
// 问1104-33：修法已在 index.js，原「补归属判」的撤修锚点早已不存在；改为撤修——把两处账本闸（markOneOrderExported／reviewRetake）摘掉，演练必须转红
const GUARD_LINE = "  if (keeperBookDenied(me, %D%, true) || !bookLegalDoc(%D%)) return fail(NOPE_MSG);   // 2026-11-13 问1014／问1018 补\n";
if (MUT === 1) swapAll([
  ["  if (!ord) return fail(NOPE_MSG);   // 2026-11-12 问1004 乙18：不存在与别账的单同一句，防探号\n" + GUARD_LINE.replace(/%D%/g, 'ord'), "  if (!ord) return fail(NOPE_MSG);   // 2026-11-12 问1004 乙18：不存在与别账的单同一句，防探号\n"],
  [GUARD_LINE.replace(/%D%/g, 'o') , ""],
]);
const C = require('./d7124_q1004_w3_common.js');
const { L, S, FAM, NAME, TOK, reset, ok, finish, call } = C;
const api = L.load('cloudfunctions/api/index.js', {});
const KEEP = { '': 'o-kb', [C.J]: 'o-kj', [C.H]: 'o-kh' };
(async () => {
  console.log('\n【d7110】问1004 库管写口跨账' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const oc = console.log; 
  for (const own of FAM) for (const f of FAM) {
    if (f === own) continue;
    if (own === '' && f === C.H) continue;   // 2026-11-13 问1018 补：贸易分公司库管碰贸易、本部两本，只不碰集采；该行改在 d7230 判放行
    const t = TOK[f];
    for (const [act, ev] of [['markPlanExported', { id: 'o' + t }], ['reviewRetake', { id: 'o' + t, agree: true }], ['reviewRetake', { id: 'i' + t, agree: true }]]) {
      reset();
      const id = ev.id; const before = JSON.stringify(S.orders.find(o => o._id === id));
      const r = await call(api, KEEP[own], Object.assign({ action: act }, ev));
      const after = JSON.stringify(S.orders.find(o => o._id === id));
      ok(!(r && r.ok === true) && before === after, NAME[own] + '库管 ' + act + ' → ' + NAME[f] + '账 ' + id + '：应被拒且单据不变（实得 ' + JSON.stringify(r).slice(0, 60) + '，改了=' + (before !== after) + '）');
    }
  }
  // 正向对照：本账库管调本账出库单，能走通（防全拒的假绿）
  reset();
  const rp = await call(api, 'o-kj', { action: 'markPlanExported', id: 'oZZJ' });
  ok(rp && rp.ok === true, '正向：集采库管 markPlanExported 本账 oZZJ 应成功（实得 ' + JSON.stringify(rp).slice(0, 60) + '）');
  finish('d7110');
})();
