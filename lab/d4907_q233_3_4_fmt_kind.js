// -*- coding: utf-8 -*-
// d4907 问233-3／4：金额格式按「表头规则」判，不逐列特判。
//   ③ 「每吨测算毛利（未扣资金成本）」「每吨毛利」「毛利」没写单位也按元 2 位出（不再 103.000）；「每吨」「/吨」里的吨是分母不是数量；毛利率不动；
//   ④ 晨会数格 cellsOf：数值型一律收，带千分位的字符串也按表头单位重排。
// 反证：D4907_MUT=perton 撤掉分母摘除；=profit 撤掉毛利词；=comma 撤掉千分位字符串处理 → 必红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const MUT = process.env.D4907_MUT || '';
const loadSrc = (f, fix, req) => { let s = fs.readFileSync(path.join(AI, f), 'utf8'); if (fix) s = fix(s); const m = { exports: {} }; new Function('module', 'exports', 'require', s)(m, m.exports, req || require); return m.exports; };
const F = loadSrc('fmt239.js', s => {
  if (MUT === 'perton') s = s.replace("const u = t.replace(/每吨|元?\\s*[\\/／]\\s*吨/g, '');", "const u = t;");
  if (MUT === 'profit') s = s.replace('|毛利|利润|盈亏|差价|涨跌/.test(t)', '/.test(t)');
  return s;
});
const M = loadSrc('morning.js', s => { if (MUT === 'comma') s = s.replace(/    if \(\/\^-\?\\d\{1,3\}\(,\\d\{3\}\)\+[^\n]*\n/, ''); return s; }, r => (r === './fmt239' ? F : require(path.join(AI, r))));
let N = 0, P = 0, K = 0; const ck = (m, c) => { N++; c ? P++ : K++; console.log((c ? '通过 ' : '失败 ') + m); };
ck('③ 每吨测算毛利（未扣资金成本）→ 元', F.kindOf('每吨测算毛利（未扣资金成本）') === 'yuan');
ck('③ 每吨毛利、毛利 → 元', F.kindOf('每吨毛利') === 'yuan' && F.kindOf('毛利') === 'yuan');
ck('③ 已出吨、库存（吨）仍是吨 3 位', F.kindOf('已出吨') === 'ton' && F.kindOf('库存（吨）') === 'ton');
ck('③ 毛利率、车数不动', F.kindOf('毛利率') === '' && F.kindOf('车数') === '');
const rows = [{ '每吨测算毛利（未扣资金成本）': 103, 已出吨: 12.5 }]; F.fixTable(rows);
ck('③ 103 出 103.00、吨出 12.500（实际 ' + rows[0]['每吨测算毛利（未扣资金成本）'] + '／' + rows[0].已出吨 + '）', rows[0]['每吨测算毛利（未扣资金成本）'] === '103.00' && rows[0].已出吨 === '12.500');
const c = M.cellsOf({ table: [{ '销售额（元）': 3123456.78, '毛利': '103', '成本（元）': '2,000.5' }] }, '');
const v = k => (c.cells.find(x => x.label === k) || {}).value;
ck('④ 带小数的数值收格并按元 2 位千分位', v('销售额（元）') === '3,123,456.78');
ck('④ 无单位「毛利」也收、按元', v('毛利') === '103.00');
ck('④ 千分位字符串按单位重排（2,000.5→2,000.50）', v('成本（元）') === '2,000.50');
console.log('共 ' + N + ' 项，通过 ' + P + '，失败 ' + K);
process.exit(K ? 1 : 0);
