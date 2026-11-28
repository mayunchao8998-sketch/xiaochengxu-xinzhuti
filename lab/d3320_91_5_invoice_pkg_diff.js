// -*- coding: utf-8 -*-
// d3320 · 问091-5 发票差异误报：数电票导出包（发票信息.xlsx 的「已开票」票头表＋「已开票明细」表＋建龙发票移交单）
// 真票 26142000001576319506 / 26142000001576172596 与系统入库逐分一致，原来仍报「存在差异」：
// 根因＝明细表没有「金额合计／税额合计」列，parseInvLines 把票头金额补成 0，明细合计对 0 → lineVsMeta=193588.86、lineTaxVsMeta=25166.55。
// 本演练：①真票正例不报差异 ②反证：数量差 0.01 吨、金额差、规格不同、税率不对、移交单税额对不上仍报 ③撤修复必红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const XLSX = require('xlsx'), fflate = require('fflate');   // lab 的 adm-zip 是只读替身，打包用 fflate
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
S.__env = 'FAKE-env1';
const FID = 'cloud://FAKE-env1.FAKE-bkt/invoice/FAKE_d3320.zip';
const F = String.fromCharCode(0x0424);   // 西里尔 Ф，票面写法
// 真票字段（建龙结算包 2026.10.22）
const HEAD = ['手工码', '发票请求流水号', '发票号码', '开票日期', '金额', '税额', '折扣额', '价税合计'];
const DET = ['开票历史近期表 手工码', '发票请求流水号', '发票号码', '开票日期', '项目名称', '开票项目名称', '规格型号', '单位', '数量', '单价', '金额', '价税合计', '税率', '税额'];
function pkg(o) {
  o = o || {};
  const inv = o.invs || [
    { no: '26142000001576319506', item: '盘螺HRB400E', name: '*黑色金属冶炼压延品*盘螺 HRB400E', spec: F + '10', qty: 35.44, price: 2833.62831858407, amt: 100423.79, tax: 13055.09, inc: 113478.88, rate: 0.13 },
    { no: '26142000001576172596', item: '螺纹钢HRB400E', name: '*黑色金属冶炼压延品*螺纹钢 HRB400E', spec: F + '20×9000', qty: 35.784, price: 2603.53987246982, amt: 93165.07, tax: 12111.46, inc: 105276.53, rate: 0.13 }];
  const wb = XLSX.utils.book_new();
  if (!o.noHead) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['已开票'], HEAD].concat(inv.map(v => ['2657991750243057710', '1792629754852', v.no, '2026-10-22 09:02:43', v.hAmt !== undefined ? v.hAmt : v.amt, v.hTax !== undefined ? v.hTax : v.tax, 0, v.inc]))), '已开票');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['已开票明细'], DET].concat(inv.map(v => ['2657991750243057710', '1792629754852', v.no, '2026-10-22 09:02:43', v.item, v.name, v.spec, '吨', v.qty, v.price, v.amt, v.inc, v.rate, v.tax]))), '已开票明细');
  const files = {};
  files['inv_info.xlsx'] = new Uint8Array(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  const wb2 = XLSX.utils.book_new();
  const ho = o.ho || inv;
  const rows = [['c'], ['', '', '', '', '', '', '移交日期：'],
    ['序号', '发票属性', '发票代码', '发票号码', '开票日期', '开票方名称', '不含税金额', '税额', '含税金额', '税率', '备注', '结算日期']]
    .concat(ho.map((v, i) => [i + 1, '专票', '', v.no, '2026-10-22 00:00:00', '山西建龙实业有限公司', v.hoAmt !== undefined ? v.hoAmt : v.amt, v.hoTax !== undefined ? v.hoTax : v.tax, v.inc, v.rate, '山晋国际', '10.8-10.18']));
  let a = 0, t = 0, c = 0; ho.forEach(v => { a += v.hoAmt !== undefined ? v.hoAmt : v.amt; t += v.hoTax !== undefined ? v.hoTax : v.tax; c += v.inc; });
  rows.push(['合计：', '', '', '', '', '', Number(a.toFixed(2)), Number(t.toFixed(2)), Number(c.toFixed(2))]);
  XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet(rows), '26.10.22山晋国际');
  files['handover.xlsx'] = new Uint8Array(XLSX.write(wb2, { type: 'buffer', bookType: 'xlsx' }));
  return Buffer.from(fflate.zipSync(files));
}
const mk = (id, date, spec, w, amt) => ({ _id: id, mode: 'in', date: date, items: [{ spec: spec, weight: w, settleQty: w, costAmount: amt, tax: 0, settled: true }] });
function seed(over) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-pu', _openid: 'FAKE_o-pu', name: 'FAKE_pu', role: 'purchase', status: 'active', phoneVerified: true }];
  ['requests', 'counters', 'oplogs', 'reqResults', 'switches', 'settlements', 'invoices'].forEach(k => { S[k] = []; });
  over = over || {};
  S.orders = [mk('a', '2026-10-08', 'Φ20×9000', over.q2 || 35.784, over.a2 || 105276.53), mk('b', '2026-10-15', over.s1 || '盘螺Φ10', 35.44, 113478.88)];
}
// 前端 pages/invoice 与 add-tool/sheets/invoice-sheet 的判定口径（取自 render：internalOk / batchOk / diffCount）
function verdict(res) {
  const rec = res.result, c = rec.checks, t = rec.totals;
  const internalOk = c.invoiceNoMatch !== false && Math.abs(c.lineVsMeta || 0) < 0.02 && Math.abs(c.lineTaxVsMeta || 0) < 0.02 && Math.abs(c.metaVsHandover || 0) < 0.02;
  return internalOk && Math.abs(t.dInc || 0) < 0.02 && rec.diffCount === 0 && !res.noSettleData;
}
async function run(st, buf, over) {
  seed(over);
  stub.downloadFile = async () => ({ fileContent: buf });
  as('FAKE_o-pu');
  return st.main({ action: 'invoiceParse', fileID: FID, _rawFiles: true });
}
(async () => {
  console.log('\n【d3320】问091-5 数电票导出包对账：真票不误报、真差异照报');
  const st = load('cloudfunctions/settle/index.js');
  let r = await run(st, pkg());
  ok(r.ok && verdict(r), '★ 真票两张（盘螺Ф10 35.44 吨 113,478.88；螺纹钢Ф20×9000 35.784 吨 105,276.53）：判「全部对上」');
  ok(r.ok && r.result.checks.lineVsMeta === 0 && r.result.checks.lineTaxVsMeta === 0 && r.result.checks.metaVsHandover === 0, '  票内自洽三项都是 0（明细合计 193,588.86／25,166.55 对上票头）');
  ok(r.ok && r.result.diffCount === 0 && r.result.totals.dInc === 0 && r.result.rows.length === 2, '  逐规格 2 行全平、含税差 0');

  r = await run(st, pkg({ noHead: true }));
  ok(r.ok && verdict(r), '无票头表时用移交单同号行补金额／税额，仍判对上');

  console.log('\n反证：真差异必须仍报');
  r = await run(st, pkg(), { q2: 35.794 });
  ok(r.ok && !verdict(r) && r.result.rows.some(x => x.status === 'diff' && Math.abs(x.dQty) >= 0.0099), '★ 系统入库多 0.01 吨 → 报差异（数量差 0.01）');
  r = await run(st, pkg(), { a2: 105277.53 });
  ok(r.ok && !verdict(r), '★ 系统入库金额差 1 元 → 报差异');
  r = await run(st, pkg(), { s1: '盘螺Φ12' });
  ok(r.ok && !verdict(r) && r.result.rows.some(x => x.status === 'settleOnly') && r.result.rows.some(x => x.status === 'invoiceOnly'), '★ 规格不同（系统是盘螺Φ12、票是Ф10）→ 报差异');
  const base = pkg.bind(null);
  const inv0 = () => [
    { no: '26142000001576319506', item: '盘螺HRB400E', name: '盘螺', spec: F + '10', qty: 35.44, price: 2833.63, amt: 100423.79, tax: 13055.09, inc: 113478.88, rate: 0.13 },
    { no: '26142000001576172596', item: '螺纹钢HRB400E', name: '螺纹钢', spec: F + '20×9000', qty: 35.784, price: 2603.54, amt: 93165.07, tax: 12111.46, inc: 105276.53, rate: 0.13 }];
  let v = inv0(); v[0].tax = 13056.09; v[0].inc = 113479.88;   // 明细行税额多 1 元（票头仍是 13055.09）
  v[0].hTax = 13055.09; v[0].hAmt = 100423.79;
  r = await run(st, pkg({ invs: v, ho: inv0() }));
  ok(r.ok && !verdict(r), '★ 明细行税额与票头税额差 1 元 → 报差异');
  v = inv0(); v[0].rate = 0.09; v[0].tax = 9038.14; v[0].inc = 109461.93;   // 税率错成 9%：税额、价税合计一路带偏
  r = await run(st, pkg({ invs: v }));
  ok(r.ok && !verdict(r), '★ 税率不对（9% 而非 13%，价税合计带偏）→ 报差异');
  v = inv0(); v[1].hoTax = 12112.46;   // 移交单税额与票面差 1 元
  r = await run(st, pkg({ invs: inv0(), ho: v }));
  ok(r.ok && !verdict(r), '★ 移交单税额与票头税额不一致 → 报差异（票内三项里至少一项非 0）');
  v = inv0(); v[0].amt = 100424.79;   // 明细金额错 1 元，票头不动
  v[0].hAmt = 100423.79;
  r = await run(st, pkg({ invs: v, ho: inv0() }));
  ok(r.ok && !verdict(r), '★ 明细金额与票头金额差 1 元 → 报差异');
  // 无票头表、移交单也对不上：补不上的不当平
  v = inv0(); v[0].hoAmt = 100424.79;
  r = await run(st, pkg({ invs: inv0(), ho: v, noHead: true }));
  ok(r.ok && !verdict(r), '★ 无票头表且移交单不含税金额差 1 元 → 报差异');

  console.log('\n撤修复必红（问894／906 后票头缺列记 null、由票头表／移交单／明细合计按「不含税＋税额＝含税」补；撤掉补数，真票必须不再判对上）');
  const stOld = load('cloudfunctions/settle/index.js', { replace: [{ from: 'if (hit) { m.amt = hit.amt; m.tax = hit.tax; m.src = hit.src; }', to: '' }] });
  r = await run(stOld, pkg({ noHead: true }));
  ok(!(r.ok && !verdict(r) && !(r.result && r.result.state === 'unobtainable')) && !!(r.result && r.result.state === 'unobtainable'), '★ 撤掉补数：无票头表时明细表缺不含税金额／税额，不再判「全部对上」、而是 state＝unobtainable 停下点名（原「补 0」写法已被问894／906 的 null＋补数取代）');
  const stOld2 = load('cloudfunctions/settle/index.js', { replace: [{ from: 'metaVsHandover: hoGap,', to: 'metaVsHandover: hoIncGap,' }] });
  v = inv0(); v[1].hoTax = 12112.46;
  r = await run(stOld2, pkg({ invs: inv0(), ho: v }));
  ok(r.ok && verdict(r), '★ 撤掉「移交单税额／不含税也比」：移交单税额差 1 元被放过（verdict 误判对上），反证那条会红');
  console.log(bad ? '\nd3320 不通过：' + bad + ' 项' : '\nd3320 通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
