// -*- coding: utf-8 -*-
// d8117 · 问1305-43：利润测算页 FIFO 按所选账取单（自营＝空，集采／本部＝单位全称），不再只取自营。
//   ①选集采账：集采有入库 20 吨、出库 5 吨，页面 FIFO 取到这些单，在库 15 吨；②选本部同理且不串集采；③自营照旧只取自营；
//   ④单位员工（无切账条）按本人单位定账。反证：把过滤改回 !o.stockOwner → 红。
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/profit/index.js'), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const UNITS = require('../miniprogram/utils/bookunits.js').UNITS, CS = UNITS[0], HQ = UNITS[1];
const fnSrc = (SRC.match(/function bookKeyOf\(\) \{[\s\S]*?\n\}\n/) || [''])[0];
const filtSrc = (SRC.match(/\(orders \|\| \[\]\)\.filter\((function \(o\) \{[^\n]*?\})\)/) || [])[1];
ok(!!fnSrc && !!filtSrc, '静态：bookKeyOf 与 buildStock 过滤都在');
function mk(src, cur, me) {
  const req = p => /curbook/.test(p) ? { get: () => cur } : /bookunits/.test(p) ? require('../miniprogram/utils/bookunits.js') : require(p);
  const f = new Function('require', 'peekMe', fnSrc + '\nreturn function (orders) { return (orders || []).filter(' + src + '); };\n');
  return f(req, () => me);
}
const O = [
  { code: 'Z1', mode: 'in', stockOwner: '' }, { code: 'C1', mode: 'in', stockOwner: CS }, { code: 'C2', mode: 'out', stockOwner: CS },
  { code: 'H1', mode: 'in', stockOwner: HQ }];
const codes = a => a.map(o => o.code).join(',');
ok(filtSrc && codes(mk(filtSrc, CS, { role: 'boss' })(O)) === 'C1,C2', '选集采账：取到集采的入库、出库，不含自营和本部');
ok(filtSrc && codes(mk(filtSrc, HQ, { role: 'boss' })(O)) === 'H1', '选本部账：只取本部');
ok(filtSrc && codes(mk(filtSrc, 'self', { role: 'boss' })(O)) === 'Z1', '自营：照旧只取自营');
ok(filtSrc && codes(mk(filtSrc, 'self', { role: 'sales', orgUnit: CS })(O)) === 'C1,C2', '集采业务经理没有切账条：按本人单位取集采账');
ok(filtSrc && codes(mk(filtSrc, 'self', { role: 'admin' })(O)) === 'Z1', '运维没切账：自营');
const mut = SRC.replace(filtSrc, 'function (o) { return o && !o.stockOwner; }');
const filtM = (mut.match(/\(orders \|\| \[\]\)\.filter\((function \(o\) \{[^\n]*?\})\)/) || [])[1];
ok(filtM && codes(mk(filtM, CS, { role: 'boss' })(O)) !== 'C1,C2', '反证：改回只取自营，选集采账取不到集采单（变红）');
console.log(bad ? '\n✗ d8117 有失败 ' + bad : '\n✓ d8117 全部通过');
process.exit(bad ? 1 : 0);
