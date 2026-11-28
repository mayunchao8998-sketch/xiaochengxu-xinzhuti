// -*- coding: utf-8 -*-
// d7252 · 问1020-03：专名写法核对（单号、客户名、天数）。纯程序判定，桩工具结果，不调模型。
// 反证：D7252_MUT=<k> 撤修必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
require('./aitrade/fixtures');
const { load } = require('./load');
const MUT = process.env.D7252_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const SP_F = path.join(AI, 'spell.js'), NC_F = path.join(AI, 'nocall.js');
const MUTS = {
  no_doc: [SP_F, "if (basis.indexOf(d) >= 0) continue;", "continue;"],
  no_name: [SP_F, "if (best && bs >= 0.6) push(", "if (false) push("],
  loose_name: [SP_F, "bs >= 0.6", "bs >= 0.0"],
  no_age: [SP_F, "if (AGE.test(s)) {", "if (false) {"],
  not_wired: [NC_F, "return sp.length ? base.concat", "return false ? base.concat"],
  no_fix_line: [NC_F, "  spell: '这里的单号", "  spellX: '这里的单号"]
};
if (MUT && !MUTS[MUT]) { console.log('没有这个反证 ' + MUT); process.exit(3); }
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
let SPELL, NC;
if (MUT) {
  const [f, a, b] = MUTS[MUT];
  const mm = load(path.relative(path.join(__dirname, '..'), f), { replace: [{ from: a, to: b }] });
  const ex = mm.exports || mm;
  if (f === SP_F) { SPELL = ex; require.cache[SP_F] = { id: SP_F, filename: SP_F, loaded: true, exports: ex, children: [], paths: [] }; NC = require(NC_F); }
  else { NC = ex; SPELL = require(SP_F); }
} else { SPELL = require(SP_F); NC = require(NC_F); }
const out = (tool, result, args) => ({ tool, result, args: args || {} });
const OUTS = [out('getDocStatus', { text: '单据 XS-261105-03 的购货单位 山西晋兴贸易有限公司，已出库，账龄 12 天。', data: { docNo: 'XS-261105-03', customer: '山西晋兴贸易有限公司', days: 12 } }, { docNo: 'XS-261105-03' })];
const fabOf = (t, q, outs) => NC.fab(t, q || '这单怎么样', outs || OUTS, { srcText: '' });
const spOf = (t, q, outs) => fabOf(t, q, outs).filter(x => x.kind === 'spell');

// A 单号
ok(spOf('XS-261105-03 已出库。').length === 0, 'A1 单号照工具原样写：不拦');
const a2 = spOf('XS-261105-08 已出库。');
ok(a2.length === 1 && /XS-261105-03/.test(a2[0].say), 'A2 单号写错一位：拦，说明点出应写 XS-261105-03');
ok(spOf('XS-261201-99 已出库。').length === 1, 'A3 单号工具里没有（编的）：拦');
ok(spOf('您问的 XS-261201-99 我没查到。', '查一下 XS-261201-99').length === 0, 'A4 用户问句里自己写的单号：不拦');
// B 客户名
ok(spOf('购货单位是山西晋兴贸易有限公司。').length === 0, 'B1 客户名照写：不拦');
const b2 = spOf('购货单位是山西晋兴贸易公司。');
ok(b2.length === 1 && /山西晋兴贸易有限公司/.test(b2[0].say), 'B2 客户名少两字写成简称：拦，说明点出应写全称');
ok(spOf('购货单位是山西晋星贸易有限公司。').length === 1, 'B3 客户名错一个字：拦');
ok(spOf('行情参考了建龙钢铁的挂牌价。').length === 0, 'B4 与工具结果里名字完全不像的外部名字：不判（不误伤）');
// C 天数
ok(spOf('这单账龄 12 天。').length === 0, 'C1 天数照工具：不拦');
ok(spOf('这单账龄 15 天。').length === 1, 'C2 天数对不上：拦');
ok(spOf('近 7 天出库 3 单。').length === 0, 'C3 不是账龄／逾期句：不判');
// D 没有工具结果／工具失败：不判（交原有路径）
ok(NC.fab('XS-261105-08 已出库。', 'x', [], { srcText: '' }).filter(x => x.kind === 'spell').length === 0, 'D1 没有工具结果：本核对不出手');
ok(spOf('XS-261105-08 已出库。', 'x', [out('getDocStatus', { error: '没查到' })]).length === 0, 'D2 工具报错：不出手');
// E 并入固定句路径：整句删＋固定句；其他句保留
const t5 = '购货单位是山西晋兴贸易有限公司。XS-261105-08 已出库。';
const it5 = fabOf(t5);
const fx = NC.fabFix(t5, it5);
ok(fx.indexOf('XS-261105-08') < 0 && fx.indexOf('山西晋兴贸易有限公司') >= 0 && fx.indexOf(NC.FIX_LINE.spell) >= 0, 'E1 重写后仍错：错句整句删、对的句保留、接固定句');
ok(typeof NC.fabNote(it5) === 'string' && /XS-261105-03/.test(NC.fabNote(it5)), 'E2 重写说明带上工具里的唯一写法');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
