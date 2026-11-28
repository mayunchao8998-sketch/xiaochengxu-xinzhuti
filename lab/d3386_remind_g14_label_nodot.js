// d3386 · 问092-4 remind_order.g14 磅差卡出处不用「·」串字段：「出库单 CK-Q · 结算单」改为「出库单 CK-Q 对照结算单」
// 1 有单号：出库单 单号 对照结算单；无单号：出库单对照结算单；2 label 里不含「·」；数格四格不变（出库、结算、磅差、少收，标签在上、单位在标签里由页面渲染）
// 3 ai／api／aitrade 三份一致；REVERT=dot：把 label 改回带「·」的写法，必须有红。
'use strict';
const fs = require('fs'), path = require('path');
const { mk } = require('./d1800_base');
const { ok, done } = mk();
const root = path.join(__dirname, '..');
function load(rel) {
  const p = path.join(root, rel);
  if (!process.env.REVERT) return require(p);
  let src = fs.readFileSync(p, 'utf8');
  const a = "label: code ? '出库单 ' + String(code) + ' 对照结算单' : '出库单对照结算单'";
  if (src.indexOf(a) < 0) throw new Error('反证没改到代码');
  src = src.split(a).join("label: '出库单 ' + (code ? String(code) + ' ' : '') + '· 结算单'");
  const tmp = path.join(path.dirname(p), '__rev3386_' + path.basename(p)); fs.writeFileSync(tmp, src);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
}
for (const rel of ['cloudfunctions/ai/remind_order.js', 'cloudfunctions/api/remind_order.js', 'cloudfunctions/aitrade/runtime/remind_order.js']) {
  const O = load(rel), tag = rel.split('/')[1] + ' ';
  const f = O.scaleFacts(30, 29.4, 910, O.cfgOf(null));
  ok(!!f, tag + '磅差事实算得出');
  const g = O.g14(f, 'CK-Q'), g0 = O.g14(f), g1 = O.g14(f, '');
  ok(g.label === '出库单 CK-Q 对照结算单', tag + '有单号：' + g.label);
  ok(g0.label === '出库单对照结算单' && g1.label === '出库单对照结算单', tag + '无单号：' + g0.label);
  ok(g.label.indexOf('·') < 0 && g0.label.indexOf('·') < 0, tag + 'label 不含「·」');
  // 问1166 旧：'出库30.00,结算29.40,磅差0.60,少收546'（第三格标签「磅差」、第四格「少收」）；用户令全站不出现「磅差」，标签改「少收吨」「少收额」，四格数字与顺序不变
  ok(g.cells.map(c => c.l + c.n).join() === '出库30.00,结算29.40,少收吨0.60,少收额546' && !/磅差|待核|‰/.test(JSON.stringify(g.cells)), tag + '四格数字、顺序不变，标签不含磅差／待核／‰');
}
done('d3386');
