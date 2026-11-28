// -*- coding: utf-8 -*-
// d6115 · 问717 X 组（审核 11-08 裁定，缺工具层）：山晋库管问本部／集采库存——问452「库房共用」库管三本账都看，
//   但 getStock 没有单位参数，模型想问也问不了，只给了自营数还说「这一项没核上」。补 unit 参数；服务端闸仍按 bookgate／tools239.unitAllowed：
//   库管、公司领导、运维放行；业务经理、物采、集采／本部库管带 unit 问别家账一律拒。
// 反证：D6115_MUT=nounit 撤掉 unit 参数 → ①红；D6115_MUT=openall 撤掉服务端闸 → ⑥～⑧红。末行「共 N 项，通过 M，失败 K」
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const MUT = process.env.D6115_MUT || '';
const fs = require('fs'), rf = fs.readFileSync;
fs.readFileSync = function (f, ...r) {
  let c = rf.call(this, f, ...r);
  if (MUT && typeof c === 'string') {
    let n = c;
    if (MUT === 'nounit' && /cloudfunctions\/ai\/assistant\.js$/.test(String(f))) n = c.replace(/, unit: (?:UNIT_P|\{ type: 'string' \}) \} \} \},/g, ' } } },');
    if (MUT === 'openall' && /cloudfunctions\/ai\/tools239\.js$/.test(String(f))) n = c.replace('function unitAllowed(me, u, ledgerUnit, topStaff) {', 'function unitAllowed(me, u, ledgerUnit, topStaff) {\n  return { ok: true };');
    if ((MUT === 'nounit' && /assistant\.js$/.test(String(f)) || MUT === 'openall' && /tools239\.js$/.test(String(f))) && n === c) throw new Error('反证补丁找不到原文：' + MUT);
    c = n;
  }
  return c;
};
const { ai, as, seed, fake, asst } = require('./d2050_common');
const SD = require('./aieval/seed_main200.js');
process.env.AI_PREROUTE = '0';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
async function stockOf(who, spec, unit) {   // 走 ai.main 全链：假模型照脚本调 getStock，截下 asst.answer 的返回
  seed(S => SD.apply(S)); as(who);
  const a0 = asst.answer; let out = null;
  asst.answer = async function (me, intent, a, ...rest) { const r = await a0.call(this, me, intent, a, ...rest); if (intent === 'stock') out = r; return r; };
  const args = unit ? { spec, unit } : { spec };
  fake([{ call: 'getStock', args }, { say: '见上。' }, { say: '好。' }], {});
  await ai.main({ action: 'assistant', question: spec + '库存多少吨', history: [] });
  asst.answer = a0;
  return out;
}
const REF = '这个单位的账你看不了，只能看本单位的。';
(async () => {
  const sch = (asst.toolsFor ? asst.toolsFor('keeper') : []).filter(t => t.name === 'getStock')[0];
  const props = sch && ((sch.parameters && sch.parameters.properties) || (sch.function && sch.function.parameters && sch.function.parameters.properties) || {});
  ok(!!props && !!props.unit, '①getStock 的工具参数里有 unit（' + JSON.stringify(Object.keys(props || {})) + '）');
  ok(/unit/.test(String(sch && (sch.description || (sch.function && sch.function.description)) || '')), '②getStock 描述里说明了 unit 怎么用');
  ok(/unit/.test(rf.call(fs, __dirname + '/../cloudfunctions/ai/toolsel.js', 'utf8')), '③选工具词表（toolsel）里同步写了 unit');
  let r = await stockOf('o-k', 'Φ20×12000', '本部'); ok(r && /62\.250/.test(r.text) && !r.refused, '④库管带 unit=本部 → 本部账 62.250（' + (r && r.text) + '）');
  r = await stockOf('o-k', 'Φ18×9000', '集采'); ok(r && r.refused === true && r.text === REF && !/65\.750/.test(r.text), '⑤贸易库管带 unit=集采 → 拒（问1018／问1004-71：注册贸易的库管不碰集采账；原问717 放行已被后令收窄）（' + (r && r.text) + '）');
  r = await stockOf('o-sj-s', 'Φ20×12000', '集采'); ok(r && r.refused === true && r.text === REF, '⑥业务经理带 unit=集采（别家账）仍被拒（' + (r && r.text) + '）');
  r = await stockOf('o-p', 'Φ20×12000', '集采'); ok(r && r.refused === true && r.text === REF, '⑦物采带 unit=集采（别家账）仍被拒');
  r = await stockOf('o-sj-s', 'Φ20×12000', '本部'); ok(r && r.refused !== true && r.text !== REF, '⑥b业务经理（注册贸易分公司）带 unit=本部 → 放行（问1025 后令：贸易人本部权限同自营；旧「拒」判据已作废）');
  r = await stockOf('o-p', 'Φ20×12000', '本部'); ok(r && r.refused !== true && r.text !== REF, '⑦b物采（注册贸易分公司）带 unit=本部 → 放行（问1025）');
  r = await stockOf('o-jc-k', 'Φ20×12000', '本部'); ok(r && r.refused === true && r.text === REF, '⑧集采库管带 unit=本部（别家账）仍被拒');
  r = await stockOf('o-k', 'Φ20×12000', ''); ok(r && /97\.750/.test(r.text), '⑨库管不带 unit → 本账 97.750 不变');
  r = await stockOf('o-bT', 'Φ20×12000', '本部'); ok(r && /62\.250/.test(r.text), '⑩公司领导带 unit 照旧放行');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
