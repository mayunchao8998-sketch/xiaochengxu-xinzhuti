// d1754 · 2026-10-11 终审 P1-X1（乙）：看板利润明细里「待核收入」为负（冲回）时不能整行消失、公式不能自相矛盾。
// 真加载 miniprogram/pages/stock/index.js，把 periodKpi 真算出的期间指标喂给 _renderKpi，断言生成的明细行、公式文字、数值和备注（不是源码 grep）。
//   四种：① 待核收入为正 ② 待核收入为负（冲回）③ 待核收入为 0 ④ 正常销售额与负待核收入混合
//   规则：非零按绝对值判；负值行名「本期待核收入净变动（含冲回）」且保留负号；公式恒为 毛利 = 销售额 − 待核收入 − 成本；
//         毛利率分母 gSale（销售额−待核收入），不为正显示「—」；负待核吨写成「本期待核吨净变动 X 吨（含冲回）」，不当欠货正吨，也不隐藏。
// 撤修反证：把 pages/stock/index.js 换回基线 155b4ed3 的版本（git show 155b4ed3:miniprogram/pages/stock/index.js），本演练必须红；换回修复版再绿。
const path = require('path'), fs = require('fs');
require('./clock_after_launch');
const { mkPage } = require('./mpload');
const K = require('../miniprogram/utils/kpi.js');
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SP = 'Φ16×9000', SQ = 'Φ20×9000';
const IN = (id, d, spec, w, priced) => ({ _id: id, code: id, mode: 'in', voided: false, date: d, party: '厂', items: [Object.assign({ spec, weight: w }, priced ? { costPrice: 3000, costAmount: 3000 * w, settled: true } : {})], logs: [] });
const OUT = (id, d, spec, w, extra) => Object.assign({ _id: id, code: id, mode: 'out', wxStatus: 'done', voided: false, date: d, party: '甲', totalWeight: w, totalSale: w * 3500, items: [{ spec, weight: w, salePrice: 3500, saleAmount: w * 3500 }], logs: [] }, extra || {});

// 页面真本：不取数，只调 _renderKpi；this._uc.kpi 里放真算出的期间指标
function render(kpi) {
  const page = mkPage('pages/stock/index.js', { call: async () => [], alert: () => {}, askNotice: async () => true });
  page.data = JSON.parse(JSON.stringify(page.data || {}));
  page.setData = p => Object.assign(page.data, p);
  page._uc = { kpi };
  page._renderKpi([], []);
  return page;
}

// ① 待核收入为正：9 月入 10 吨未定价、出 2 吨 @3500（待核）
const pos = [IN('I1', '2026-09-01', SP, 10, false), OUT('O1', '2026-09-10', SP, 2)];
const kp = K.periodKpi(pos, [], '2026-09-01', '2026-09-30');
// ② 待核收入为负：10 月更正 −1 吨 / −3500 冲回上面那张待核出库
const negOrders = pos.concat([OUT('C1', '2026-10-05', SP, -1, { correctsCode: 'O1' })]);
const kn = K.periodKpi(negOrders, [], '2026-10-01', '2026-10-31');
// ③ 待核为 0：全部有价
const zr = [IN('I3', '2026-09-01', SP, 10, true), OUT('O3', '2026-09-10', SP, 5)];
const kz = K.periodKpi(zr, [], '2026-09-01', '2026-09-30');
// ④ 混合：A 规格有价正常销售 5 吨；B 规格未定价（9 月已出 2 吨待核），10 月冲回 1 吨
const mix = [IN('I4', '2026-09-01', SP, 10, true), IN('I5', '2026-09-01', SQ, 10, false), OUT('O5', '2026-09-10', SQ, 2), OUT('O4', '2026-10-03', SP, 5), OUT('C5', '2026-10-05', SQ, -1, { correctsCode: 'O5' })];
const km = K.periodKpi(mix, [], '2026-10-01', '2026-10-31');

console.log('\n【d1754】看板利润明细：待核收入正／负／零／混合');
ok(kp.ready !== false && kp.pendSale > 0 && kn.pendSale < 0 && Math.abs(kz.pendSale) < 0.0005 && km.pendSale < 0 && km.gSale > 0, '样本指标：正 ' + kp.pendSale + '、负 ' + kn.pendSale + '、零 ' + kz.pendSale + '、混合 ' + km.pendSale + '（混合 gSale ' + km.gSale + '）');

const P1 = render(kp), P2 = render(kn), P3 = render(kz), P4 = render(km);
const WAN = v => (Number(v) / 10000).toFixed(3);   // 问108-P4 起：利润明细改三格公式＋2×2 数格，单位写进标签、数值不带单位（本测随之改读 eq／grid，判得不比原来松：待核正／负／零／混合的行名、符号、公式项、毛利率「—」一项不少）
const eq = pg => pg.data.kpiDetail.profit.eq, gr = pg => pg.data.kpiDetail.profit.grid;
const eqLab = pg => eq(pg).filter(x => x.lab).map(x => x.lab), eqCell = (pg, re) => eq(pg).find(x => x.lab && re.test(x.lab));
const ops = pg => eq(pg).filter(x => x.op).map(x => x.op).join('');
ok([P1, P2, P3, P4].every(P => eq(P).concat(gr(P)).every(x => !x.v || !/万元/.test(String(x.v))) && eq(P).concat(gr(P)).filter(x => x.lab).every(x => /（(.*，)?(万元|%)）$/.test(x.lab))), '问146：数值不带单位，单位写进标签（万元／%）');
ok([P1, P2, P3, P4].every(P => !P.data.kpiDetail.profit.rows.length), '利润明细旧行已并入数格，不重复');
// ① 正
// 问1166 旧：ok(eqCell(P1, /^待核收入（万元）$/) && eqCell(P1, /^待核收入（万元）$/).v === WAN(kp.pendSale), '① 正待核：公式里有「待核收入（万元）」格，值 ' + WAN(kp.pendSale));
ok(eqCell(P1, /^缺进价或售价收入（万元）$/) && eqCell(P1, /^缺进价或售价收入（万元）$/).v === WAN(kp.pendSale), '① 正待核：公式里有「缺进价或售价收入（万元）」格，值 ' + WAN(kp.pendSale));
// 问1166 旧：ok(eqLab(P1).join('|') === '销售额（万元）|待核收入（万元）|成本（万元）|毛利（万元）' && ops(P1) === '−−＝', '① 公式 销售额 − 待核收入 − 成本 ＝ 毛利');
ok(eqLab(P1).join('|') === '销售额（万元）|缺进价或售价收入（万元）|成本（万元）|毛利（万元）' && ops(P1) === '−−＝', '① 公式 销售额 − 待核收入 − 成本 ＝ 毛利');
ok(eq(P1).find(x => x.res).v === WAN(kp.gross) && eq(P1).find(x => x.res).lab === '毛利（万元）', '① 毛利格值 ' + WAN(kp.gross) + ' 为结果格');
ok(gr(P1).some(x => x.lab === '毛利率（%）' && x.v === (kp.rate === null ? '—' : (Math.round(kp.rate * 10) / 10).toFixed(1))), '① 毛利率（%）');
// 问1166 旧：ok(/吨出库待核/.test(P1.data.kpiDetail.profit.note) && P1.data.kpiDetail.profit.note.indexOf(kp.noAvgW.toFixed(3)) === 0, '① 备注沿用原文「X 吨出库待核…」：' + P1.data.kpiDetail.profit.note);
ok(/吨缺进价或售价/.test(P1.data.kpiDetail.profit.note) && P1.data.kpiDetail.profit.note.indexOf(kp.noAvgW.toFixed(3)) === 0, '① 备注沿用原文「X 吨出库待核…」：' + P1.data.kpiDetail.profit.note);
// ② 负
// 问1166 旧：ok(eqCell(P2, /^本期待核收入净变动（含冲回，万元）$/) && eqCell(P2, /净变动/).v === WAN(kn.pendSale) && /^-/.test(eqCell(P2, /净变动/).v), '② 负待核：出格「本期待核收入净变动（含冲回，万元）」且保留负号，值 ' + WAN(kn.pendSale));
ok(eqCell(P2, /^本期缺进价或售价收入净变动（含冲回，万元）$/) && eqCell(P2, /净变动/).v === WAN(kn.pendSale) && /^-/.test(eqCell(P2, /净变动/).v), '② 负待核：出格「本期缺进价或售价收入净变动（含冲回，万元）」且保留负号，值 ' + WAN(kn.pendSale));
// 问1166 旧：ok(!eqCell(P2, /^待核收入（万元）$/), '② 负待核：不叫「待核收入」');
ok(!eqCell(P2, /^缺进价或售价收入（万元）$/), '② 负待核：不叫「待核收入」');
ok(eqLab(P2).length === 4 && ops(P2) === '−−＝', '② 公式仍含待核一项（不缩成「销售额 − 成本」）');
ok(gr(P2).some(x => x.lab === '毛利率（%）' && x.v === '—'), '② 毛利率分母 gSale=' + kn.gSale + ' 不为正 → 「—」');
// 问1166 旧：ok(P2.data.kpiDetail.profit.note === '本期待核吨净变动 ' + kn.noAvgW.toFixed(3) + ' 吨（含冲回），收入和成本都不计入毛利。' && kn.noAvgW < 0, '② 备注写「本期待核吨净变动 ' + kn.noAvgW.toFixed(3) + ' 吨（含冲回）…」：' + P2.data.kpiDetail.profit.note);
ok(P2.data.kpiDetail.profit.note === '本期缺进价或售价吨净变动 ' + kn.noAvgW.toFixed(3) + ' 吨（含冲回），收入和成本都不计入毛利。' && kn.noAvgW < 0, '② 备注写「本期缺进价或售价吨净变动 ' + kn.noAvgW.toFixed(3) + ' 吨（含冲回）…」：' + P2.data.kpiDetail.profit.note);
// 问1166 旧：ok(!/出库待核/.test(P2.data.kpiDetail.profit.note) && !/欠/.test(P2.data.kpiDetail.profit.note), '② 备注不把负吨说成「X 吨出库待核」或欠货');
ok(!/吨缺进价或售价/.test(P2.data.kpiDetail.profit.note) && !/欠/.test(P2.data.kpiDetail.profit.note), '② 备注不把负吨说成「X 吨出库待核」或欠货');
ok(P2.data.kpi.noAvg === '', '② 首屏 noAvg 仍只在正待核吨时出（负值不上首屏，首屏不加东西）');
// ③ 零
ok(eqLab(P3).join('|') === '销售额（万元）|成本（万元）|毛利（万元）' && ops(P3) === '−＝', '③ 零待核：不出待核格，简写公式 销售额 − 成本 ＝ 毛利');
ok(eq(P3).find(x => x.res).v === WAN(kz.gross) && gr(P3).some(x => x.lab === '毛利率（%）'), '③ 零待核：毛利值与毛利率格俱在');
ok(P3.data.kpiDetail.profit.note === '', '③ 零待核：备注为空');
// ④ 混合
ok(eq(P4).some(x => x.lab === '销售额（万元）' && x.v === WAN(km.sale)), '④ 销售额 ' + WAN(km.sale) + '（正常销售 − 冲回）');
ok(eq(P4).some(x => /净变动/.test(x.lab || '') && x.v === WAN(km.pendSale)), '④ 负待核格 ' + WAN(km.pendSale));
const ge = eq(P4).find(x => x.res), re2 = gr(P4).find(x => x.lab === '毛利率（%）');
ok(ge && ge.v === WAN(km.gross) && ops(P4) === '−−＝' && Math.abs(km.sale - km.pendSale - km.cost - km.gross) < 0.01, '④ 公式 销售额 − 待核 − 成本 ＝ 毛利，代入 ' + [km.sale, km.pendSale, km.cost].join('/') + ' ＝ ' + km.gross + '，页面值 ' + (ge && ge.v));
ok(re2 && re2.v === (Math.round(km.rate * 10) / 10).toFixed(1) && km.gSale > 0, '④ 毛利率分母 gSale=' + km.gSale + ' 为正 → ' + (re2 && re2.v));
// 问1166 旧：ok(/本期待核吨净变动/.test(P4.data.kpiDetail.profit.note), '④ 备注写净变动：' + P4.data.kpiDetail.profit.note);
ok(/本期缺进价或售价吨净变动/.test(P4.data.kpiDetail.profit.note), '④ 备注写净变动：' + P4.data.kpiDetail.profit.note);

// 问1166 新增：四个样本的利润明细整块不得含 待核／磅差／‰
ok([P1, P2, P3, P4].every(P => !/待核|磅差|‰/.test(JSON.stringify(P.data.kpiDetail.profit)) && !/待核|磅差|‰/.test(JSON.stringify(P.data.kpi))), '问1166：四样本利润明细与首屏数格不含 待核／磅差／‰');
// 问1166 新增：页面公式自洽——有缺进价或售价项时 销售额 − 缺项收入 − 成本 ＝ 毛利，页面上数字自己加得平
ok(Math.abs(Number(eq(P1)[0].v) - Number(eq(P1).find(x => /缺进价或售价收入/.test(x.lab || '')).v) - Number(eq(P1).find(x => x.lab === '成本（万元）').v) - Number(eq(P1).find(x => x.res).v)) < 0.0006, '① 页面四格算式自洽');
console.log(bad ? '\n❌ d1754 有 ' + bad + ' 项不过（共 ' + n + ' 项）' : '\n✅ d1754 全部通过（' + n + ' 项）');
process.exit(bad ? 1 : 0);
