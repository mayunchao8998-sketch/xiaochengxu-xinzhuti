// -*- coding: utf-8 -*-
// 演练 d6959 · 问957：export 与 dailyExportMail 两份导出的漂移三件抽成共用模块（shared/exportfmt.js），以 export 版为准。
//   ① 流水表「结算状态」：出库单看 saleSettleStatus（daily 原先看进货侧行 settled，已结算的出库印「未结算」）
//   ② 提货申请单／到货通知单：重量格 0.000（daily 原先没有）
//   ③ 版式 decorate：指导价、进价、售价列 2 位千分位，万元列 3 位（daily 原先缺）
//   每件两份导出各验一遍，且两份对同一输入逐格相等；另验两份都经共用模块、不再各留一份手写。改前基线必须红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6959_q957_export_shared.js
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S } = require('./load');
const XLSX = require('xlsx-js-style');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '：' + JSON.stringify(a));
const ROOT = path.join(__dirname, '..');
const D = '2026-09-21';
(async () => {
  console.log('\n【d6959】问957 两份导出共用模块（流水结算状态／重量格 0.000／版式格式）');
  S.users = []; S.prices = [];
  const dm = load('cloudfunctions/dailyExportMail/exportCore.js', { replace: [{ from: 'exports.buildCustStockBook = buildCustStockBook;', to: 'exports.buildCustStockBook = buildCustStockBook; exports.__sheetForm = sheetForm; exports.__decorate = decorate;' }] });
  const ex = load('cloudfunctions/export/index.js', { drop: [require('./load').FORMAL_OFF].filter(Boolean), replace: [{ from: 'exports.main = async', to: 'exports.__sheetForm = sheetForm; exports.__decorate = decorate;\nexports.main = async' }] });

  // ── ① 流水表结算状态：4 种出库 + 入库（行已结算／暂估／内部寄存）
  const it = (w, x) => [Object.assign({ spec: 'Φ12×12', pieces: 1, weight: w, salePrice: 3300, saleAmount: w * 3300, lineId: 'l' + w }, x || {})];
  S.orders = [
    { _id: 'A', mode: 'out', code: 'Q957-OUT-SETTLED', date: D, voided: false, channel: 'external', saleSettleStatus: 'settled', items: it(2), logs: [] },
    { _id: 'B', mode: 'out', code: 'Q957-OUT-ROWSETTLED', date: D, voided: false, channel: 'external', items: it(3, { settled: true }), logs: [] },
    { _id: 'C', mode: 'out', code: 'Q957-OUT-PENDING', date: D, voided: false, channel: 'external', saleSettleStatus: 'pending', items: it(4), logs: [] },
    { _id: 'E', mode: 'in', code: 'Q957-IN-ROWSETTLED', date: D, voided: false, items: it(5, { settled: true }), logs: [] },
    { _id: 'F', mode: 'in', code: 'Q957-IN-OPEN', date: D, voided: false, items: it(6), logs: [] }];
  const ws = await dm.buildFlowSheet(D, D, '演练');
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const hdr = aoa[3], sc = hdr.indexOf('结算状态');
  const st = c => (aoa.find(x => x[1] === c && typeof x[0] === 'number') || [])[sc];
  ok(sc > 0, '日报流水表有「结算状态」列');
  eq(st('Q957-OUT-SETTLED'), '已结算', '① 出库单销售已结算（行 settled 没置）→ 已结算（原：未结算）');
  eq(st('Q957-OUT-ROWSETTLED'), '未结算', '① 出库单只有行 settled、销售没结算 → 未结算（原：已结算，错）');
  eq(st('Q957-OUT-PENDING'), '未结算', '① 出库单销售待结算 → 未结算');
  eq(st('Q957-IN-ROWSETTLED'), '已结算', '① 入库行已结算 → 已结算（入库按行判，不变）');
  eq(st('Q957-IN-OPEN'), '未结算', '① 入库行未结算且非暂估 → 未结算（不变）');
  const XF = require(path.join(ROOT, 'cloudfunctions/dailyExportMail/exportfmt.js')), XE = require(path.join(ROOT, 'cloudfunctions/export/exportfmt.js'));
  const cases = [[{ mode: 'out', saleSettleStatus: 'settled' }, {}, false], [{ mode: 'out' }, { settled: true }, false], [{ mode: 'in' }, { settled: true }, false], [{ mode: 'in' }, {}, true], [{ mode: 'in', stockOwner: '本部' }, { settled: true }, false], [{ mode: 'in', stockOwner: '本部', stockHost: 'x' }, {}, false]];
  eq(cases.map(c => XF.flowSettleText(c[0], c[1], c[2])), ['已结算', '未结算', '已结算', '未结算(暂估)', '已结算', '未结算'], '① 共用函数六种入参（问1203-11：集采、本部入库行与自营同样出结算状态，不再留空）');
  eq(cases.map(c => XE.flowSettleText(c[0], c[1], c[2])), cases.map(c => XF.flowSettleText(c[0], c[1], c[2])), '① 两份运行时里的共用模块逐例相同');

  // ── ② 重量格 0.000：到货通知单、提货申请单，两份导出的第 7 列每个数字格（含合计）都是 0.000，且两份逐格相等
  const orders = [{ _id: 'P', mode: 'out', truck: '晋A1', remark: '', items: [{ spec: 'Φ12×12', pieces: 1, weight: 2.5 }, { spec: 'Φ14×12', pieces: 2, weight: 3.125 }] }];
  for (const kind of ['arrival', 'pickup']) {
    const a = dm.__sheetForm(kind, orders, D, D), b = ex.__sheetForm(kind, orders, D, D);
    const zs = w => Object.keys(w).filter(k => /^G\d+$/.test(k) && w[k].t === 'n').map(k => w[k].z);
    eq(zs(a), ['0.000', '0.000', '0.000'], '② 日报 ' + kind + ' 重量格（2 行＋合计）都是 0.000');
    eq(zs(b), ['0.000', '0.000', '0.000'], '② export ' + kind + ' 重量格都是 0.000');
    const v = w => Object.keys(w).filter(k => k[0] !== '!' && !/^(导出时间|申请日期)/.test(String(w[k].v)) && k !== 'A3').sort().map(k => k + ':' + w[k].v + ':' + (w[k].z || '')).join('|');
    if (process.env.DUMP) { const A = v(a).split('|'), B = v(b).split('|'); console.log(A.filter(x => B.indexOf(x) < 0), B.filter(x => A.indexOf(x) < 0)); }
    ok(v(a) === v(b) && v(a).length > 200, '② ' + kind + ' 两份导出逐格（值＋格式）相等（export 多的「导出时间」戳、日期写法 YYYY-MM-DD／X年X月X日 的差异另案，不比）');
  }

  // ── ③ decorate：指导价、进价、售价、万元、吨、件数各列格式；两份相同
  const mk = () => XLSX.utils.aoa_to_sheet([['标题'], [], [], ['指导价(元/吨)', '进价', '售价(元/吨)', '库存货值(万元)', '重量(吨)', '件数', '备注'], [3300.5, 3111.111, 3555, 12.3456, 7.5, 3, '']]);
  const zOf = w => ['A', 'B', 'C', 'D', 'E', 'F'].map(c => w[c + '5'].z);
  const want = ['#,##0.00', '#,##0.00', '#,##0.00', '#,##0.000', '#,##0.000', '0'];
  eq(zOf(dm.__decorate(mk())), want, '③ 日报版 decorate：指导价、进价、售价 2 位千分位，万元 3 位，吨 3 位，件数整数');
  eq(zOf(ex.__decorate(mk())), want, '③ export 版 decorate 同上');
  ok(JSON.stringify(dm.__decorate(mk())) === JSON.stringify(ex.__decorate(mk())), '③ 两份对同一张表输出逐字节相同');

  // ── 一处只改一次：两份都经共用模块，没有各留一份手写
  const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const f of ['cloudfunctions/export/index.js', 'cloudfunctions/dailyExportMail/exportCore.js']) {
    const s = src(f);
    ok(/require\('\.\/exportfmt\.js'\)/.test(s) && /XF\.decorate\(/.test(s) && /XF\.weightFmt\(/.test(s) && /XF\.flowSettleText\(/.test(s), f + ' 经共用模块出版式、重量格、结算状态');
    ok(!/const fmtOf = function|function dispW\(|ws\[a\]\.z = '0\.000'; \}\);/.test(s), f + ' 不再手写 fmtOf／dispW／重量格循环');
  }
  console.log(bad ? '\n❌ ' + bad + ' 项不过' : '\n✅ d6959 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('演练出错', e); process.exit(1); });
