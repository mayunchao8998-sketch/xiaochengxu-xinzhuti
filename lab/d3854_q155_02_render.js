// -*- coding: utf-8 -*-
// d3854 · 问155-02 渲染核过：问108-P 的 P3（看板本月利润半屏混元句＋排名）、P5（预付额度页顶混元句）、P6（审批卡多规格可售数格）
// 桩数据走真函数（FSHEET.ranksOf、planapprove/logic.js 的 availListOf），页面用 e5b_expand 展开真 wxml／wxss，headless Chrome 截图。
// 用法：node lab/d3854_q155_02_render.js [输出目录]    只读 miniprogram，不改任何业务文件。末行「共 N 张」
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const root = path.join(__dirname, '..');
const out = path.resolve(process.argv[2] || path.join(__dirname, 'render_out/q155_02')); fs.mkdirSync(out, { recursive: true });
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
const { prep, renderBatch } = require('./d2433_render_lib.js');
const FSHEET = require('../miniprogram/utils/fundsheet.js');
const logic = fs.readFileSync(path.join(root, 'miniprogram/pages/planapprove/logic.js'), 'utf8');
const availListOf = new Function(logic.match(/function availListOf\(p\)[^\n]*/)[0] + '\nreturn availListOf;')();
const availRowOf = new Function(logic.match(/function availRowOf\(p\)[^\n]*/)[0] + '\nreturn availRowOf;')();

// ---- P3 ----
const eqP = [{ lab: '销售额（万元）', v: '115.626' }, { op: '−' }, { lab: '成本（万元）', v: '110.484' }, { op: '＝' }, { lab: '毛利（万元）', v: '5.142', res: true }];
const gridP = [{ lab: '出库销售额（万元）', v: '74.426' }, { lab: '直发销售额（万元）', v: '41.200' }, { lab: '出库成本（万元）', v: '71.884' }, { lab: '直发成本（万元）', v: '38.600' }, { lab: '毛利率（%）', v: '4.4' }];
const CU = ['山西翔恒商贸有限公司', '晋中保供项目部', '太原晟泰建材有限公司', '晋城鑫盛物资有限公司', '阳泉宏业商贸有限公司', '大同北方建工有限公司'];
const withCu = o => ({ best: o.best.map((e, i) => Object.assign({ cust: CU[i] }, e)), worst: o.worst.map((e, i) => Object.assign({ cust: CU[3 + i] }, e)) });
const orders3 = { best: [{ code: 'SJTH-202610-014', grossFen: 619779 }, { code: 'SJTH-202610-017', grossFen: 489295 }, { code: 'SJTH-202610-012', grossFen: 469076 }],
  worst: [{ code: 'SJTH-202610-023', grossFen: -50434 }, { code: 'SJTH-202610-025', grossFen: -33612 }, { code: 'SJTH-202610-021', grossFen: -28684 }] };   // 桩数据；客户名只用来验版式，服务端 orders3 现在不带客户
const AI = '本月毛利 5.142 万元，比上月同期增加 1.342 万元。';
const sheet = (ai, o) => ({ title: '本月利润', main: '5.142 万元', eq: eqP, grid: gridP, rows: [], note: '', ai: ai || '', ranks: (o && FSHEET.ranksOf(withCu(o))) || [], totals: o ? FSHEET.totalsOf(o) : null });
const stockBase = { kpiSheet: null, canReport: true, lite: false };
const P3 = [['P3a-混元句加排名', sheet(AI, orders3)], ['P3b-混元失败只排名', sheet('', orders3)], ['P3c-两路都空降级', sheet('', null)],
  ['P3d-混元长句60字', sheet('本月毛利集中在前三单，晋城、阳泉两家低于进价，建议复核报价，并留意下月预付额度占用天数是否继续拉长。', orders3)]];

// ---- P5 ----
const batches = [
  { id: 'a', no: 1, date: '09-05', done: true, amountWan: '150.000', doneDate: '09-27', turnDays: '22' },
  { id: 'b', no: 2, date: '09-18', done: true, amountWan: '130.000', doneDate: '10-12', turnDays: '24' },
  { id: 'c', no: 3, date: '10-02', done: true, amountWan: '100.000', doneDate: '10-22', turnDays: '20' },
  { id: 'd', no: 4, date: '10-15', done: false, remainWan: '84.390', totWan: '100.000', usedWan: '15.610', occDays: '10', adjK: '', note: '' }];
const climit = hint => ({ lite: false, loading: false, error: '', hint, usageLoading: false, usageErr: '', availWan: '84.390', totalWan: '480.000', usedWan: '395.610', pct: 82, over: false,
  canSeeBatch: true, hasBatches: true, batches, ledger: [], ledgerShown: [], canEdit: false, openingOnly: false, gx: 0, gy: 0 });
const P5 = [['P5a-混元句', climit('预付额度已用 82%，照近两周的提货速度，约 8 天后用完。')], ['P5b-混元失败或超时降级', climit('')]];

// ---- P6 ----
const pl = (g, r, neg, est) => ({ has: true, grossText: g, rateNum: r, neg, fifo: true, estText: est });
const card = (avail, extra) => Object.assign({ _id: 'p1', schemeCode: 'JH-202610-032', customerName: '晋中保供项目部', w: '60.000', amt: '207,300.00', credit: false, byName: '王建伟', t: '10-24 16:05', salesManager: '王建伟',
  pl: pl('−600.00', '−0.29', true, '−1,605.00'), ppRow: { text: '4.270', neg: false }, beRow: { text: '3,481.20' }, availN: avail, availRow: availRowOf({ availN: avail }), availList: availListOf({ availN: avail }),
  sp2: [{ disp: 'Φ28×12米', wText: '60.000', quoteText: '3,455.00' }], canReview: true, canPass: true, short: '', abnK: '', done: '' }, extra || {});
// e5b_expand 先算 wx:if 再进 wx:for 作用域（与真机相反），外层放一个 p 让 wx:if 里的 p.abnK 可算
const apr = list => ({ p: list[0], lite: false, navH: 44, segs: [{ k: 'todo', t: '待我办', n: 1 }, { k: 'done', t: '已完成', n: '' }], seg: 'todo', list, withdraws: [], abnN: 0, normN: 0, normOpen: true, loading: false, todayOk: false, brief: false, aip: [], ldr: [], busyId: '' });
const P6 = [
  ['P6a-三规格含缺口', apr([card({ list: [{ spec: 'Φ16×9000', have: '10.000' }, { spec: 'Φ20×9000', gap: '4.500' }, { spec: 'Φ25×9000', have: '0.250' }] })])],
  ['P6b-两规格都可售', apr([card({ list: [{ spec: 'Φ16×9000', have: '1.000' }, { spec: 'Φ25×9000', have: '2.000' }] })])],
  ['P6c-单规格可售', apr([card({ have: '149.000' })])],
  ['P6d-单规格缺口', apr([card({ gap: '6.000' })])],
  ['P6e-长规格名四规格', apr([card({ list: [{ spec: 'HRB400E Φ25×12米 盘螺', have: '12,345.678' }, { spec: 'HRB400E Φ32×12米', gap: '12,345.678' }, { spec: 'Φ16×9000', have: '0.250' }, { spec: 'Φ20×9000', have: '3.000' }] })])]];

const jobs = [];
const add = (route, tag, data) => { for (const w of [750, 640]) { const h = pageHtml(route, data, false); jobs.push({ tag: tag + '-' + w, w, html: prep(h, w), png: path.join(out, tag + '-' + w + '.png') }); } };
P3.forEach(([t, s]) => add('pages/stock/index', t, Object.assign({}, stockBase, { kpiSheet: s })));
P5.forEach(([t, d]) => add('pages/climit/index', t, d));
P6.forEach(([t, d]) => add('pages/planapprove/index', t, d));
renderBatch(jobs, path.join(out, '_tmp')).then(got => {
  fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true });
  got.forEach(g => console.log(g.tag, 'scrollW=' + g.res.scrollW, '横溢出' + g.res.overN, '数字断行' + g.res.num.wrapN + ' 重叠' + g.res.num.overlapN + ' 出框' + g.res.num.clipN + ' 挤字' + g.res.num.squeezeN, '非8倍数' + g.res.spN, g.res.overN > 1 ? JSON.stringify(g.res.over.slice(0, 3)) : ''));
  console.log('共 ' + got.length + ' 张');
  process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
