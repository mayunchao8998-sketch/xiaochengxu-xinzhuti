// -*- coding: utf-8 -*-
// d7111 · 问1004 W3 乙18 报错措辞：拿别家账真实 id 与根本不存在的 id 各调一次，回包必须逐字节相同（防探号）
//   现红＝坐实缺陷：carMedia／keeperConfirmBill／savePlanTrucks／markPlanExported（库管）、qPendingReq／qOrderDoc（库管）、
//                   sealTodo（贸易领导、空单位领导）真 id 与假 id 回包不同，可探号；waiveWb 带足 why 时已一致（不带 why 的探法见 W3-结果）
//   反证：D7111_MUT=1 只给 markPlanExported 补归属判（回 NOPE），该动作应转绿、其余仍红＝断言能区分
//         另有对照：本账真 id 与假 id 回包应不同（断言灵敏度自检，防两边都错得一样的假绿）
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D7111_MUT || 0);
const FA = path.join(ROOT, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT === 1) {
  const a = "  if (!ord) return fail('单据不存在，请下拉刷新');\n  if (ord.voided === true)";
  if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, "  if (!ord) return fail('单据不存在，请下拉刷新');\n  { const csu_ = consignUnitOf(me), so_ = String(ord.stockOwner || ''); if (me.role === 'keeper' && (csu_ ? so_ !== csu_ : (so_ === '集采分公司' || so_ === '物资贸易总部'))) return fail('单据不存在，请下拉刷新'); }\n  if (ord.voided === true)"));
}
const C = require('./d7124_q1004_w3_common.js');
const { L, S, FAM, NAME, TOK, reset, ok, finish, call } = C;
const api = L.load('cloudfunctions/api/index.js', {});
const KEEP = { '': 'o-kb', [C.J]: 'o-kj', [C.H]: 'o-kh' };
const LEAD = { '': 'o-bb', [C.J]: 'o-bj', [C.H]: 'o-bh' };
const ACTS = [
  ['carMedia', KEEP, id => ({ id, slot: 'plate' })], ['keeperConfirmBill', KEEP, id => ({ id })], ['savePlanTrucks', KEEP, id => ({ id })],
  ['markPlanExported', KEEP, id => ({ id })], ['qPendingReq', KEEP, id => ({ id })], ['qOrderDoc', KEEP, id => ({ id })],
  ['waiveWb', { '': 'o-bb', x: 'o-e0' }, id => ({ id, why: '核对后放行' })], ['sealTodo', { '': 'o-bb', x: 'o-e0' }, id => ({ id, why: '核对后关闭' })],
];
const quiet = async (who, ev) => { const lg = console.log; console.log = () => {}; try { reset(); return JSON.stringify(await call(api, who, ev)); } finally { console.log = lg; } };
(async () => {
  console.log('\n【d7111】问1004 乙18 真 id／假 id 回包一致' + (MUT ? '（反证 M' + MUT + '）' : ''));
  for (const [act, WHO, mk] of ACTS) {
    for (const [fk, who] of Object.entries(WHO)) {
      const own = fk === 'x' ? '' : fk;
      for (const f of FAM) {
        if (f === own) continue;
        if (who === 'o-kb' && f === C.H) continue;   // 2026-11-13 问1018 补：贸易库管可碰本部账，真假 id 本就不同
        const real = await quiet(who, Object.assign({ action: act }, mk('o' + TOK[f])));
        const fake = await quiet(who, Object.assign({ action: act }, mk('oQQQ' + TOK[f])));
        ok(real === fake, act + '：' + who + ' 调' + NAME[f] + '账真 id 与假 id 回包应逐字节相同\n      真：' + real.slice(0, 90) + '\n      假：' + fake.slice(0, 90));
      }
    }
  }
  // 灵敏度自检：本账真 id 与假 id 本就该不同（否则说明这些动作根本没驱动到）
  const r = await quiet('o-kj', { action: 'markPlanExported', id: 'oZZJ' }), f = await quiet('o-kj', { action: 'markPlanExported', id: 'oQQQ' });
  ok(r !== f, '自检：集采库管 markPlanExported 本账真 id 与假 id 回包不同（断言有灵敏度）');
  finish('d7111');
})();
