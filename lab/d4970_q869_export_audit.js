// d4970 · 问869 AI 导出全查：已查出的 11 项修补（问869-1～11）。改前红、改后绿。
// 用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d4970_q869_export_audit.js
// 断言口径：只数据层——行内容、列序、数格、对齐、数字格式；不为某道题写特判。
const K = require('./d1900_common');
const { U, ok } = K;
const R = require('../cloudfunctions/ai/report187.js');
const LX = require('../cloudfunctions/export/listx.js');
const PRICE = require('../cloudfunctions/export/price.js');
const XLSX = require('xlsx-js-style');
const sortKeys = r => { const o = {}; Object.keys(r).sort().forEach(k => { o[k] = r[k]; }); return o; };   // 模拟传输把键按码点重排
const txt = m => JSON.stringify(m.blocks);
const tblOf = m => m.blocks.find(b => b.t === 'table');
(async () => {
  console.log('\n【d4970】问869 AI 导出全查');
  const S1 = [{ 规格: 'Φ12×12000', 在库吨: '23.440', 库龄天: 18 }].map(sortKeys), C1 = ['规格', '在库吨', '库龄天'];
  const SN = [
    { 规格: 'Φ12×12000', 在库吨: '23.440', 库龄天: 18, '指导价（元/吨）': '3420', '压款万元': '8.012' },
    { 规格: 'Φ16×12000', 在库吨: '41.250', 库龄天: 35, '指导价（元/吨）': '3380', '压款万元': '13.943' }].map(sortKeys);
  const NF = [
    { 单号: '20261101', 客户: '客户甲', 吨: '12.500', '售价（元/吨）': '3450' },
    { 单号: '20261103', 客户: '客户丙', 吨: '15.000', '售价（元/吨）': '3410' }].map(sortKeys);
  // 1 列序
  let m = R.answerModel({ title: '库存', table: S1, cols: C1 });
  ok('1a', tblOf(m).head.join('|') === C1.join('|'), '1a 带 cols：明细表列序＝回答里的表（' + tblOf(m).head.join('、') + '）');
  m = R.answerModel({ title: '库存', table: S1 });
  ok('1b', tblOf(m).head[0] === '规格', '1b 不带 cols：文字列在前兜底，首列是名称（' + tblOf(m).head[0] + '）');
  m = R.answerModel({ title: '库存', table: S1, cols: ['规格', '在库吨', '多余'] });
  ok('1c', tblOf(m).head[0] === '规格' && tblOf(m).head.length === 3 && tblOf(m).head.indexOf('多余') < 0, '1c cols 与首行键对不上：不认，走兜底');
  ok('1d', typeof R.colsOf === 'function' && R.colsOf(S1, ['在库吨', '规格', '库龄天']).join() === '在库吨,规格,库龄天', '1d colsOf：合法 cols 原样采用');
  // 2 一行研判
  m = R.answerModel({ title: '库存', table: S1, cols: C1 });
  const li = m.blocks.filter(b => b.t === 'li').map(b => b.text);
  ok('2', li.length === 1 && /仅 1 行/.test(li[0]) && !/最高|最低/.test(li[0]), '2 一行：研判只一句、不比高低（' + li.length + ' 条）');
  // 3 单价口径
  m = R.answerModel({ title: '各规格', table: SN, cols: ['规格', '在库吨', '库龄天', '指导价（元/吨）', '压款万元'] });
  const T = tblOf(m);
  ok('3a', T.rows[0][T.head.indexOf('指导价（元/吨）')] === '3,420.00', '3a 元/吨 写 2 位千分位（' + T.rows[0][T.head.indexOf('指导价（元/吨）')] + '）');
  ok('3b', !/指导价（元\/吨）合计/.test(txt(m)) && !/库龄天合计/.test(txt(m)), '3b 单价、库龄不求和进概览');
  ok('3c', T.tot && T.tot[T.head.indexOf('指导价（元/吨）')] === '' && T.tot[T.head.indexOf('库龄天')] === '' && T.tot[T.head.indexOf('在库吨')] === '64.690', '3c 合计行：单价、库龄留空，吨 3 位求和');
  ok('3d', T.rows[0][T.head.indexOf('压款万元')] === '8.012', '3d 万元 3 位');
  // 4 标识列
  m = R.answerModel({ title: '出库', table: NF, cols: ['单号', '客户', '吨', '售价（元/吨）'] });
  ok('4a', tblOf(m).rows[0][0] === '20261101', '4a 首列数字单号当名称原样');
  const IDB = [{ 名称: 'A', 单号: '1001', 吨: '2.000' }, { 名称: 'B', 单号: '1002', 吨: '3.000' }];
  m = R.answerModel({ title: 'x', table: IDB, cols: ['名称', '单号', '吨'] });
  ok('4b', !/单号合计/.test(txt(m)) && !/单号：最高/.test(txt(m)) && tblOf(m).tot[1] === '', '4b 非首列的单号不求和、不比高低');
  // 5 对齐
  m = R.answerModel({ title: '出库', table: NF, cols: ['单号', '客户', '吨', '售价（元/吨）'] });
  ok('5', tblOf(m).al === 'llrr', '5 文字列靠左、数值列靠右（' + tblOf(m).al + '）');
  // 6 序号
  const many = []; for (let i = 0; i < 22; i++) many.push({ q: '问题' + (i + 1), text: 'a', cells: [{ k: '数（吨）', v: '1.000' }] });
  m = R.convModel({ title: '多轮', turns: many, stamp: 'x' });
  const hs = m.blocks.filter(b => b.t === 'h2').map(b => b.text);
  ok('6', !/undefined/.test(hs.join()) && /^十一、/.test(hs[10]) && /^二十、/.test(hs[19]) && /^二十二、/.test(hs[21]), '6 第 11、20、22 条标题：' + [hs[10], hs[19], hs[21]].join(' / '));
  // 1、7 Excel 列序与数字格式（走 exportTable 全链路）
  K.setExport(); K.seed(); K.as(U.b._openid);
  const ai = K.mkAi(), me = K.S.users.find(x => x._openid === U.b._openid);
  const cols = ['单号', '客户', '吨', '售价（元/吨）'];
  const tsig = ai._t.tblSig(me, NF, Date.now(), '近期出库单');
  const ex = await ai.main({ action: 'exportTable', table: NF, tsig, title: '近期出库单', cols });
  const wb = XLSX.read(K.store[String(ex.data.file.fileID).replace('cloud://lab/', '')], { type: 'buffer', cellNF: true });
  const ws = wb.Sheets[wb.SheetNames[0]], aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const hr = aoa.find(r => r.indexOf('客户') >= 0) || [];
  ok('1e', ex.ok && hr.slice(0, 4).join('|') === cols.join('|'), '1e Excel 表头列序＝cols（' + hr.slice(0, 4).join('、') + '）');
  const ri = aoa.indexOf(hr), pc = XLSX.utils.encode_cell({ r: ri + 1, c: 3 }), tc = XLSX.utils.encode_cell({ r: ri + 1, c: 2 });
  ok('7a', ws[pc] && ws[pc].z === '#,##0.00', '7a Excel 元/吨列格式 #,##0.00（' + (ws[pc] && ws[pc].z) + '）');
  ok('7b', ws[tc] && ws[tc].z === '0.000', '7b Excel 吨列格式 0.000（' + (ws[tc] && ws[tc].z) + '）');
  // 8 额度合计落金额列
  const lx = await LX.build('climit', {}, { role: 'boss', api: async () => ({ canSeeBatch: true, fundLimit: 12345678.5, fundBatches: [{ date: '2026-11-01', amount: 1000000, byName: '张经理' }] }), PRICE });
  const hd = lx.cols || lx.head || [];
  const amtI = hd.findIndex(h => /金额/.test(String(h)));
  ok('8', amtI >= 0 && /12,345,678\.50|12345678\.5/.test(String(lx.rows[0][amtI])) && lx.rows[0].every((v, i) => i === amtI || !/12,?345,?678/.test(String(v))), '8 额度合计在「金额」列（列 ' + amtI + '：' + (lx.rows[0] || [])[amtI] + '）');
  // 9 页名和文件名
  const E = K.L.load('cloudfunctions/export/index.js')._t || {};
  const sn = typeof E.safeSheet === 'function' ? E.safeSheet('车辆-晋A/12' + '甲'.repeat(40)) : '';
  let wrote = false; try { XLSX.utils.book_append_sheet(XLSX.utils.book_new(), XLSX.utils.aoa_to_sheet([[1]]), sn || '车辆-晋A/12'); wrote = !!sn; } catch (e) { wrote = false; }
  ok('9', wrote && sn.length <= 31 && !/[\\\/?*\[\]:]/.test(sn), '9 页名去非法字符、≤31 字、可写（' + sn.length + ' 字）');
  // 11 指导价千分位
  const dec = E.decorate;
  ok('11', typeof E.decorate === 'function' && (m => m && /指导价/.test(m[0]) && /进价/.test(m[0]) && /售价/.test(m[0]))(require('fs').readFileSync(__dirname + '/../cloudfunctions/export/exportfmt.js', 'utf8').match(/金额\|单价[^\/]*/)), '11 fmtOf 金额类含指导价、进价、售价（fmtOf 已搬到 exportfmt.js）');
  K.done('d4970');
})();
