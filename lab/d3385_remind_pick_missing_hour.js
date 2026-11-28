// d3385 · 问092-3 remind_order.pickToday 缺 hour 时 Number(undefined)＝NaN，quiet(NaN) 为假，22～7 点不推的规矩被绕过
// 1 缺 hour／null／空串／非数字／NaN 一律静默（保守，不推）；2 正常小时 21 不静默、22 静默、6 静默、7 不静默，行为不变
// 3 ai／api／aitrade 运行副本三份同样；REVERT=hour：把判定改回 quiet(Number(o.hour))，必须有红。
'use strict';
const fs = require('fs'), path = require('path');
const { mk } = require('./d1800_base');
const { ok, done } = mk();
const root = path.join(__dirname, '..');
function load(rel) {
  const p = path.join(root, rel);
  if (!process.env.REVERT) return require(p);
  let src = fs.readFileSync(p, 'utf8');
  const a = "if (!Number.isFinite(hr) || quiet(hr)) return";
  if (src.indexOf(a) < 0) throw new Error('反证没改到代码');
  src = src.split(a).join("if (quiet(Number(o.hour))) return");
  const tmp = path.join(path.dirname(p), '__rev3385_' + path.basename(p)); fs.writeFileSync(tmp, src);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
}
const it = [{ id: 'a', key: 'a', mag: 5 }];
for (const rel of ['cloudfunctions/ai/remind_order.js', 'cloudfunctions/api/remind_order.js', 'cloudfunctions/aitrade/runtime/remind_order.js']) {
  const O = load(rel), tag = rel.split('/')[1] + ' ';
  for (const [nm, opt] of [['缺 hour', {}], ['不传 opt', undefined], ['hour 为 null', { hour: null }], ['hour 为空串', { hour: '' }], ['hour 非数字', { hour: 'x' }], ['hour 为 NaN', { hour: NaN }]]) {
    const r = O.pickToday(it, opt);
    ok(r.quiet === true && r.items.length === 0, tag + nm + '：静默、不出条');
  }
  ok(O.pickToday(it, { hour: 21 }).quiet === false && O.pickToday(it, { hour: 21 }).items.length === 1, tag + '21 点照常出');
  ok(O.pickToday(it, { hour: 22 }).quiet === true && O.pickToday(it, { hour: 6 }).quiet === true, tag + '22 点、6 点静默');
  ok(O.pickToday(it, { hour: 7 }).quiet === false && O.pickToday(it, { hour: '10' }).quiet === false, tag + '7 点、字符串 10 点不静默');
}
done('d3385');
