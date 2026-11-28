// -*- coding: utf-8 -*-
// d4851 审核裁定-2：库存结论句里点了规格又报吨数，吨数对表格里该规格的行；没有该规格的行＝不一致，verified=false、撤已核对。
const O = require('../cloudfunctions/ai/outfmt1031.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const mk = text => ({ text, table: [{ 规格: 'Φ16×9000', 在库吨: '140.000', 库龄天: 17 }, { 规格: 'Φ18×9000', 在库吨: '98.000', 库龄天: 9 }], cells: [{ k: '在库（吨）', v: '238.000' }], verified: true, chk: { ok: 1 } });
ok(O.audit(mk('Φ18×9000 在库 98 吨。'), null).length === 0, '规格行吨数对得上：一致');
ok(O.audit(mk('Φ16×9000 在库 140 吨，Φ18×9000 在库 98 吨。'), null).length === 0, '两个规格各对各的行：一致');
const a1 = O.audit(mk('Φ20×9000 在库 50 吨。'), null);
ok(a1.length > 0 && /没有这个规格的行/.test(a1.join()), '表格无该规格行：判不一致 ' + a1.join());
const a2 = O.audit(mk('Φ18×9000 在库 140 吨。'), null);
ok(a2.length > 0 && /该规格行合计/.test(a2.join()), '吨数拿了别的规格的数：判不一致 ' + a2.join());
const a3 = O.audit(mk('Φ18*9000 在库 98 吨。'), null);
ok(a3.length === 0, '写法 * 与 × 视同一规格');
const sw = O.sweep(mk('Φ20×9000 在库 50 吨。'), null);
ok(sw.verified === false && !sw.chk && sw.consistBad && sw.consistBad.length > 0, '出口：verified=false、撤已核对、带问题清单');
const sw2 = O.sweep(mk('Φ18×9000 在库 98 吨。'), null);
ok(sw2.verified === true && sw2.chk, '反证：规格行对得上的不被动');
ok(O.audit(mk('库存合计 238 吨。'), null).length === 0, '反证：句子没点规格的不受影响');
ok(O.audit({ text: 'Φ20×9000 在库 50 吨。', table: [], cells: [] }, null).length === 0, '反证：没有表格就无从对（不误判）');
console.log(bad ? '未通过 ' + bad : '全部通过');
process.exit(bad ? 1 : 0);
