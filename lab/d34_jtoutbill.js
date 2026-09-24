// ============ 演练三十四 · 建投格式出库单 ============
// 2026-09-01 用户定：销售最后一步导销售结算单时，同时能导这张建投格式的出库单，里面的东西要填对。
// 样表：docs/样表-建投格式出库单.xlsx（他从建投系统里导出来的空白模板）。
// 这条演练拿华欣创那单（5 行 70.371 吨，两车）真走一遍导出，逐格对样表：
//   版式（合并区 / 列宽 / 表头文字）必须和样表一模一样；
//   数（吨数 / 单价 / 金额 / 税 / 大写）必须和销售结算单同一批；
//   没开单的必须导不出来。
const fs = require('fs');
const sdk = require('wx-server-sdk');
const XLSX = require('xlsx-js-style');
const realWrite = XLSX.write; let CAP = null;
XLSX.write = function (wb, o) { CAP = wb; return realWrite.call(XLSX, wb, o); };
const { load } = require('./load.js');
const exFn = load('cloudfunctions/export/index.js');
const S = sdk.__STORE;

let bad = 0;
function ok(c, m) { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; }
function eq(m, got, want) { ok(JSON.stringify(got) === JSON.stringify(want), m + '  ' + JSON.stringify(got) + (JSON.stringify(got) === JSON.stringify(want) ? '' : '  应为 ' + JSON.stringify(want))); }
function cell(ws, a) { const c = ws[a]; return c ? c.v : undefined; }

sdk.__setOpenid('openid-sales');
S.users = [{ _id: 'u1', _openid: 'openid-sales', name: '姚旭升', role: 'sales', status: 'active' }];
const ORDER = {
  _id: 'o-hxc', code: 'SJTH-202608-007', mode: 'out', date: '2026-08-31', voided: false,
  salesOpenid: 'openid-sales',   // 2026-09-23 待办 0.3：只按账号认单（0.9）
  party: '陕西华欣创建筑材料有限公司', projectName: '台头化工园区建设',
  truck: '晋L73684、晋MW1878',
  saleSettleStatus: 'settled', saleSettleNo: 'XS-202608-007', saleSettleDate: '2026-08-31',
  items: [
    { cat: '螺纹钢', spec: 'Φ18×12000', grade: 'HRB400E', weight: 26.4,   salePrice: 3140, truck: '晋L73684' },
    { cat: '螺纹钢', spec: 'Φ12×12000', grade: 'HRB400E', weight: 9.376,  salePrice: 3220, truck: '晋L73684' },
    { cat: '螺纹钢', spec: 'Φ16×12000', grade: 'HRB400E', weight: 24.65,  salePrice: 3140, truck: '晋MW1878' },
    { cat: '螺纹钢', spec: 'Φ14×12000', grade: 'HRB400E', weight: 7.404,  salePrice: 3220, truck: '晋MW1878' },
    { cat: '螺纹钢', spec: 'Φ25×12000', grade: 'HRB400E', weight: 2.541,  salePrice: 3140, truck: '晋MW1878' }
  ]
};
S.orders = [ORDER];

(async () => {
  console.log('\n══ ① 没开单的导不出来 ══');
  S.orders[0].saleSettleStatus = 'pending';
  let r = await exFn.main({ type: 'jtoutbill', orderId: 'o-hxc' });
  ok(!r.ok && /尚未开销售结算单/.test(r.msg || ''), '被拦：' + (r.msg || ''));
  S.orders[0].saleSettleStatus = 'settled';

  console.log('\n══ ② 开过单的正常导 ══');
  CAP = null;
  r = await exFn.main({ type: 'jtoutbill', orderId: 'o-hxc' });
  ok(r.ok === true, '导出 ok：' + (r.fileName || r.msg));
  // 2026-09-02 用户定：名字里要带客户和项目，业务员才分得清是哪一笔计划出库
  ok(/^出库单（/.test(String(r.fileName || '')), '文件名以「出库单（」开头：' + r.fileName);
  ok(/（陕西华欣创·台头化工园区建设）/.test(String(r.fileName || '')), '括号里是客户简称·项目名');
  ok(!/[\\\/:*?"<>|]/.test(String(r.fileName || '')), '文件名里没有非法字符');
  ok(!!CAP, '抓到了生成的工作簿');
  const ws = CAP.Sheets[CAP.SheetNames[0]];

  console.log('\n══ ③ 版式逐项对样表 ══');
  const tpl = XLSX.readFile(require('path').resolve(__dirname, '../..') + '/小程序-新主体/docs/样表-建投格式出库单.xlsx');
  const tws = tpl.Sheets[tpl.SheetNames[0]];
  // 表头两行：18 列逐格
  for (const row of [4, 5]) {
    for (let c = 0; c < 18; c++) {
      const a = XLSX.utils.encode_cell({ r: row - 1, c: c });
      // L4、N4 压在「标准单价」「金额」横向合并区右半边，样表里残留着一个「不含税」，Excel 不显示。
      // 那是样表自己的垃圾数据，不照抄——比的是显示出来的东西。
      if (a === 'L4' || a === 'N4') continue;
      const want = tws[a] ? String(tws[a].v) : '';
      const got = ws[a] ? String(ws[a].v) : '';
      if (want !== got) { ok(false, '表头 ' + a + ' 样表「' + want + '」 我们「' + got + '」'); }
    }
  }
  ok(true, '表头两行 36 格逐格比过');
  eq('标题', cell(ws, 'A1'), '山晋国际贸易（海南）有限公司出库单');
  // 合并区：样表 2 行明细；我们 5 行，把「随行数走」的那几块按行数平移后再比
  const norm = m => XLSX.utils.encode_range(m);
  const tplM = (tws['!merges'] || []).map(norm).sort();
  const ourM = (ws['!merges'] || []).map(norm).sort();
  // 样表里跟行数相关的：B6:B7（项目名称）、第 9 行（价税合计）、第 10 行（落款）；我们是 B6:B10、第 12、13 行
  const shift = 3;   // 5 行 − 2 行
  const shifted = tplM.map(function (x) {
    const m = XLSX.utils.decode_range(x);
    if (m.s.r >= 5 && m.e.r <= 6 && m.s.c === 1) return XLSX.utils.encode_range({ s: { r: 5, c: 1 }, e: { r: 5 + 4, c: 1 } });
    if (m.s.r >= 7) { m.s.r += shift; m.e.r += shift; return XLSX.utils.encode_range(m); }
    return x;
  }).sort();
  eq('合并区（按行数平移后）与样表一致', ourM, shifted);
  // xlsx-js-style 读不回样表的列宽，这里用 openpyxl 从样表里量出来的数（F/L/R 三列样表没记，是默认宽）
  const tplW = [7.8, 24.4, 23.4, 14.1, 7.8, null, 11.7, 19.2, 16.1, 13.5, 14.0, null, 12.4, 11.1, 7.8, 14.5, 11.7, null];
  const ourW = (ws['!cols'] || []).map(c => c && c.wch ? Math.round(c.wch * 10) / 10 : null);
  let wdiff = 0;
  for (let c = 0; c < 18; c++) { if (tplW[c] != null && Math.abs((ourW[c] || 0) - tplW[c]) > 0.15) wdiff++; }
  ok(wdiff === 0, '列宽与样表一致（15 列有记录，差异 ' + wdiff + '）');
  const tplH = [59, 27, 29, 14.25, 14.25];
  const ourH = (ws['!rows'] || []).map(r => r && r.hpt);
  ok(tplH.every((h, i) => Math.abs((ourH[i] || 0) - h) < 0.01), '前 5 行行高与样表一致 ' + JSON.stringify(ourH.slice(0, 5)));

  console.log('\n══ ④ 内容填对 ══');
  ok(String(cell(ws, 'A2')).indexOf('陕西华欣创建筑材料有限公司') > 0, '购货单位：' + cell(ws, 'A2'));
  ok(String(cell(ws, 'H2')).indexOf('山晋国际贸易（海南）有限公司') > 0, '供应单位：' + cell(ws, 'H2'));
  eq('编号＝销售结算单号', cell(ws, 'N2'), '编号：XS-202608-007');
  eq('项目名称（合并格首格）', cell(ws, 'B6'), '台头化工园区建设');
  // 产品名称跟销售结算单同一个写法（billProduct：三级抗震螺纹钢），客户两张单上看到的是同一个词
  eq('第 1 行产品', cell(ws, 'C6'), '三级抗震螺纹钢');
  eq('第 1 行材质规格', cell(ws, 'D6'), 'HRB400E/Φ18/12');
  eq('第 1 行品牌', cell(ws, 'E6'), '建龙');
  eq('第 1 行数量', cell(ws, 'G6'), 26.4);
  eq('第 1 行基准价＝售价', cell(ws, 'H6'), 3140);
  eq('账期加价 0', cell(ws, 'I6'), 0);
  eq('运费 0', cell(ws, 'J6'), 0);
  eq('标准单价含税 = 基准价+账期+运费（公式）', ws['K6'] && ws['K6'].f, 'H6+I6+J6');
  eq('标准单价含税值', cell(ws, 'K6'), 3140);
  eq('不含税单价', cell(ws, 'L6'), 2778.76);
  eq('金额含税 26.4×3140', cell(ws, 'M6'), 82896);
  eq('金额不含税', cell(ws, 'N6'), 73359.29);
  eq('税率', cell(ws, 'O6'), '13%');
  eq('税额', cell(ws, 'P6'), 9536.71);
  eq('发货日', cell(ws, 'Q6'), '2026/08/31');
  eq('第 1 行车牌', cell(ws, 'R6'), '晋L73684');
  eq('第 3 行车牌是车二', cell(ws, 'R8'), '晋MW1878');

  console.log('\n══ ⑤ 合计与大写 ══');
  const totW = 26.4 + 9.376 + 24.65 + 7.404 + 2.541;
  const totTax = 82896 + 30190.72 + 77401 + 23840.88 + 7978.74;
  eq('小计吨数（公式）', ws['G11'] && ws['G11'].f, 'SUM(G6:G10)');
  ok(Math.abs(cell(ws, 'G11') - totW) < 0.0005, '小计吨数值 ' + cell(ws, 'G11'));
  ok(Math.abs(cell(ws, 'M11') - totTax) < 0.005, '小计含税金额 ' + cell(ws, 'M11') + '（应 ' + totTax.toFixed(2) + '）');
  eq('价税合计 行首', cell(ws, 'A12'), '价税合计');
  eq('金额大写', cell(ws, 'C12'), '贰拾贰万贰仟叁佰零柒元叁角肆分');
  ok(Math.abs(cell(ws, 'K12') - totTax) < 0.005, '金额小写 ' + cell(ws, 'K12'));
  ok(String(cell(ws, 'A13')).indexOf('姚旭升') > 0, '制单人取服务端认证到的真名：' + cell(ws, 'A13'));
  eq('系统编号＝提货单号', cell(ws, 'P13'), '系统编号：SJTH-202608-007');
  ok(/打印时间：\d{4}/.test(String(cell(ws, 'K13'))), '打印时间：' + cell(ws, 'K13'));

  console.log('\n══ ⑥ 跟销售结算单同一批数 ══');
  CAP = null;
  await exFn.main({ type: 'salebill', orderId: 'o-hxc' });
  const sb = CAP.Sheets[CAP.SheetNames[0]];
  // 销售结算单 F 列吨数、M 列含税金额、小计在第 11 行（5 行明细）
  ok(Math.abs(cell(sb, 'M11') - cell(ws, 'M11')) < 0.005, '两张单含税合计相同：' + cell(sb, 'M11') + ' / ' + cell(ws, 'M11'));

  // 产物落盘，人眼再看一遍
  // 2026-09-24（审核）：演练产物不许写进正式厂边库目录——落 lab/_产物/
  const OUT = require('path').join(__dirname, '_产物', '演习产物-建投格式出库单.xlsx'); require('fs').mkdirSync(require('path').dirname(OUT), { recursive: true });
  await exFn.main({ type: 'jtoutbill', orderId: 'o-hxc' });
  XLSX.writeFile(CAP, OUT);
  console.log('\n演习产物已落盘：' + OUT);

  console.log(bad ? ('\n❌ d34 不通过：' + bad + ' 项') : '\n✅ d34 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ 演练崩了：', e && (e.stack || e)); process.exit(1); });
