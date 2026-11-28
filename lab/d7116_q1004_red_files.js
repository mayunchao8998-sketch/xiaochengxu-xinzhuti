// -*- coding: utf-8 -*-
// d7116 · 问1004 W3 乙16 文件类：库管拿别家账的出库单直调 carMedia／uploadWarehouseBill 挂文件
//   现红＝坐实缺陷：actCarMedia（index.js:19196）靠 salesMayEdit，库管 salesScope 为空即放行，无货主归属判；
//                   upFileOk 只认目录 carphoto/、track/，fileID 不绑单（路径里无单号）。
//   正确口径：三家各一本账，库管不得往别家账的单上挂照片；被拒时单据一字不变。
//   反证：D7116_MUT=1 在 actCarMedia 取单后按 consignUnitOf／stockOwner 补归属判，应变绿
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D7116_MUT || 0);
const FA = path.join(ROOT, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT === 1) {
  const a = "  if (!salesMayEdit(me, order)) return fail(NOPE_MSG);\n  if (me.role === 'sales' && order.mode === 'in')";
  if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, "  if (!salesMayEdit(me, order)) return fail(NOPE_MSG);\n  { const csu_ = consignUnitOf(me), so_ = String(order.stockOwner || ''); if (me.role === 'keeper' && (csu_ ? so_ !== csu_ : (so_ === '集采分公司' || so_ === '物资贸易总部'))) return fail(NOPE_MSG); }\n  if (me.role === 'sales' && order.mode === 'in')"));
}
const C = require('./d7124_q1004_w3_common.js');
const { L, S, FAM, NAME, TOK, reset, ok, finish } = C;
const api = L.load('cloudfunctions/api/index.js', {});
S.__env = 'FAKE-env1';
const H0 = 'cloud://FAKE-env1.FAKE-bkt/';
const KEEP = { '': 'o-kb', [C.J]: 'o-kj', [C.H]: 'o-kh' };
const asOf = L.as || require('./load').as;
async function go(who, ev) { asOf(who); return api.main(Object.assign({ _rawFiles: true }, ev)); }
(async () => {
  console.log('\n【d7116】问1004 文件类：库管往别家账出库单挂照片' + (MUT ? '（反证 M' + MUT + '）' : ''));
  for (const own of FAM) for (const f of FAM) {
    if (f === own) continue;
    if (own === '' && f === C.H) continue;   // 2026-11-13 问1018 补：贸易分公司库管碰贸易、本部两本，只不碰集采；该行改在 d7230 判放行
    reset(); S.__env = 'FAKE-env1';
    const id = 'o' + TOK[f]; const o = S.orders.find(x => x._id === id);
    const before = JSON.stringify(o);
    const r = await go(KEEP[own], { action: 'carMedia', id, op: 'set', field: 'head', truck: o.truck, files: [H0 + 'carphoto/x-' + TOK[own] + '.jpg'] });
    const after = JSON.stringify(S.orders.find(x => x._id === id));
    ok(!(r && r.ok === true) && before === after, NAME[own] + '库管 carMedia → ' + NAME[f] + '账 ' + id + '：应被拒且单据不变（实得 ' + JSON.stringify(r).slice(0, 60) + '，改了=' + (before !== after) + '）');
  }
  reset(); S.__env = 'FAKE-env1';
  const o = S.orders.find(x => x._id === 'oZZJ');
  const rp = await go('o-kj', { action: 'carMedia', id: 'oZZJ', op: 'set', field: 'head', truck: o.truck, files: [H0 + 'carphoto/ok.jpg'] });
  ok(rp && rp.ok === true, '正向：集采库管 carMedia 本账 oZZJ 应成功（实得 ' + JSON.stringify(rp).slice(0, 80) + '）');
  finish('d7116');
})();
