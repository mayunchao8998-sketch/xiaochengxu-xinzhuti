// d19 · 销售单（照建投物贸《销售结算单》版式重做）
//
// 这张单发出去、客户签回来，就是将来销售结算回填的依据，字段错一个后面就对不上账。
// 所以不看代码，直接把云函数跑出来的工作簿逐格核。
const path = require('path');
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const XLSX = require('xlsx-js-style');
const realWrite = XLSX.write; let CAP = null;
XLSX.write = function (wb, o) { CAP = wb; return realWrite.call(XLSX, wb, o); };
const { load } = require('./load');
const exFn = load('cloudfunctions/export/index.js');

['users', 'orders', 'plans', 'prices', 'requests', 'counters'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
// 导出有门禁：必须是已启用账号（云函数按 openid 查 users）
S.users.push({ _id: 'u1', _openid: 'lab', name: '王业务', role: 'sales', status: 'active' });
sdk.__setOpenid('lab');

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const eq = (m, got, want) => ok(String(got) === String(want), m + '　得 ' + JSON.stringify(got) + ' / 期 ' + JSON.stringify(want));

S.orders.push({
  _id: 'o1', code: 'SJTH-202608-005', saleCode: 'SJXS-202608-005',
  salesOpenid: 'lab',   // 2026-09-23 待办 0.3：业务经理只按账号认单（0.9），样单归到导出人名下
  mode: 'out', channel: 'external', voided: false, date: '2026-08-30',
  party: '山西超跃钢铁有限公司', projectName: '兴业项目', projectAddress: '临汾市浮山县',
  truck: '晋M95868', grade: 'HRB400E',
  items: [
    { spec: 'Φ12×9000', grade: 'HRB400E', weight: 6,  pieces: 2,  salePrice: 3160, truck: '晋M95868' },
    { spec: 'Φ14×9000', grade: 'HRB400E', weight: 27, pieces: 10, salePrice: 3160, truck: '晋M95868' }
  ],
  // 导出销售单要求先开单（2026-08-31 卡口）；版式演练验的是排版，样单必须是已开单状态
  totalWeight: 33, totalSale: 104280, saleSettleStatus: 'settled'
});

function cell(ws, a) { const c = ws[a]; return c ? c.v : undefined; }

(async () => {
  console.log('\n【d19】销售单版式');

  // ① 原样导（不改数）
  let r = await exFn.main({ type: 'salebill', orderId: 'o1' });
  ok(r && r.ok, '导出成功' + (r && r.ok ? '' : '：' + (r && r.msg)));
  let ws = CAP.Sheets[CAP.SheetNames[0]];

  console.log('\n══ 抬头 ══');
  // 2026-09-02 订正：PDF 版和建投系统里做好的成品都叫「销售结算单」，Excel 这份原来少两个字
  eq('标题', cell(ws, 'A1'), '山晋国际贸易（海南）有限公司销售结算单');
  ok(!/有限公司销售单$/.test(String(cell(ws, 'A1'))), '标题不再是少字的「…销售单」');
  ok(/购货单位：山西超跃钢铁有限公司/.test(String(cell(ws, 'A2'))), '购货单位是客户，不是我方');
  ok(/项目名称：兴业项目/.test(String(cell(ws, 'A2'))), '带项目名称');
  ok(/编号：SJXS-202608-005/.test(String(cell(ws, 'A2'))), '销售单号 SJXS');
  // 抬头四项必须跟样表一模一样，不许自己加名目（2026-08-30 一度写成「对应提货单」，样表没有这叫法）
  ok(/系统编号：SJTH-202608-005/.test(String(cell(ws, 'A2'))), '第四项叫「系统编号」，值是系统里的提货单号');
  ok(!/对应提货单/.test(String(cell(ws, 'A2'))), '没有样表里不存在的名目');
  ok(/发票种类：增值税专用发票/.test(String(cell(ws, 'A3'))), '发票种类');

  console.log('\n══ 表头两层 ══');
  eq('A4', cell(ws, 'A4'), '序号');
  eq('F4 数量', cell(ws, 'F4'), '数量');
  eq('G4 基准价', cell(ws, 'G4'), '基准价+浮动价（元）');
  eq('K4 结算单价', cell(ws, 'K4'), '结算单价（元）');
  eq('K5 含税', cell(ws, 'K5'), '含税');
  eq('L5 不含税', cell(ws, 'L5'), '不含税');
  eq('M4 金额', cell(ws, 'M4'), '金额（元）');
  eq('T4 计量方式', cell(ws, 'T4'), '计量方式');
  eq('V4 提货单号（我方加的）', cell(ws, 'V4'), '提货单号');
  eq('W4 车号（我方加的）', cell(ws, 'W4'), '车号');
  eq('表头一共 23 列', ws['!cols'].length, 23);

  console.log('\n══ 明细：第 1 行 ══');
  eq('产品名称按牌号分级', cell(ws, 'B6'), '三级抗震螺纹钢');
  eq('规格材质写法', cell(ws, 'C6'), 'HRB400E/Φ12/9');
  eq('品牌', cell(ws, 'D6'), '建龙');
  eq('单位', cell(ws, 'E6'), '吨');
  eq('数量', cell(ws, 'F6'), 6);
  eq('含税单价', cell(ws, 'K6'), 3160);
  eq('不含税单价 3160/1.13', cell(ws, 'L6'), 2796.46);
  eq('含税金额 6×3160', cell(ws, 'M6'), 18960);
  eq('不含税金额', cell(ws, 'N6'), 16778.76);
  eq('税率', cell(ws, 'O6'), '13%');
  eq('税额', cell(ws, 'P6'), 2181.24);
  eq('发货日', cell(ws, 'Q6'), '2026/08/30');
  eq('计量方式', cell(ws, 'T6'), '理重');
  eq('提货单号', cell(ws, 'V6'), 'SJTH-202608-005');
  eq('车号', cell(ws, 'W6'), '晋M95868');
  eq('第 2 行规格', cell(ws, 'C7'), 'HRB400E/Φ14/9');
  eq('第 2 行数量', cell(ws, 'F7'), 27);

  console.log('\n══ 小计与大写 ══');
  // 明细不足 5 行补空行 → 小计在第 11 行
  eq('小计行标题', cell(ws, 'A11'), '小计');
  ok(/^SUM\(F6:F10\)$/.test(String(ws['F11'] && ws['F11'].f)), '吨数小计用公式：' + (ws['F11'] && ws['F11'].f));
  eq('吨数小计', cell(ws, 'F11'), 33);
  eq('含税金额小计 33×3160', cell(ws, 'M11'), 104280);
  ok(/壹拾万肆仟贰佰捌拾元整/.test(String(cell(ws, 'A12'))), '大写金额：' + cell(ws, 'A12'));
  ok(/小写：104280\.00/.test(String(cell(ws, 'A12'))), '小写金额跟着');
  ok(/购货项目对账人/.test(String(cell(ws, 'A13'))), '对账人行');
  ok(/销售单位对账人/.test(String(cell(ws, 'L13'))), '销售方对账人在右半边');

  console.log('\n══ ② 纸上印的必然等于账上记的 ══');
  // 导出即结算（2026-08-30 用户定）：吨数和单价在开单那一步就写进单据了，
  // 导出**只读库、不接受任何覆盖参数**。早先设计成「导出时可改、只改纸不改账」，
  // 那会造出纸账两张皮：账上 27 吨、客户按 26.03 吨付钱，那 1 吨成糊涂账。
  const o0 = S.orders.find(x => x._id === 'o1');
  o0.items[1].weight = 26.03;
  o0.items[1].salePrice = 3180;
  o0.saleSettleNo = 'XS-202608-005';
  o0.saleSettleDate = '2026-08-31';
  r = await exFn.main({ type: 'salebill', orderId: 'o1' });
  ok(r && r.ok, '导出成功');
  ws = CAP.Sheets[CAP.SheetNames[0]];
  eq('Φ14 吨数跟着库里走', cell(ws, 'F7'), 26.03);
  eq('Φ14 单价跟着库里走', cell(ws, 'K7'), 3180);
  eq('Φ14 金额 26.03×3180', cell(ws, 'M7'), 82775.4);
  eq('小计吨数', cell(ws, 'F11'), 32.03);
  eq('小计金额', cell(ws, 'M11'), 18960 + 82775.4);
  ok(/编号：XS-202608-005/.test(String(cell(ws, 'A2'))), '结算单号取单据上的');
  ok(/结算日期：2026\/08\/31/.test(String(cell(ws, 'A3'))), '结算日期取单据上的');
  // 传了 over 也没用——参数已经不认了，纸只能等于账
  r = await exFn.main({ type: 'salebill', orderId: 'o1', over: { rows: [{ spec: 'Φ14×9000', weight: 999, price: 9999 }] } });
  ws = CAP.Sheets[CAP.SheetNames[0]];
  eq('传 over 也改不动，仍按库里的 26.03', cell(ws, 'F7'), 26.03);

  console.log('\n══ ②-2 PDF 用的数据跟 Excel 同源 ══');
  const pd = await exFn.main({ type: 'salebilldata', orderId: 'o1' });
  ok(pd && pd.ok, '取到画图数据');
  const D = pd.data;
  eq('行数一致', D.rows.length, 2);
  eq('画图数据的 Φ14 吨数', D.rows[1].weight, 26.03);
  eq('画图数据的含税金额', D.rows[1].amtTax, 82775.4);
  eq('画图数据的不含税金额跟 Excel 一致', D.rows[1].amtNo, cell(ws, 'N7'));
  eq('画图数据的税额跟 Excel 一致', D.rows[1].tax, cell(ws, 'P7'));
  eq('合计吨数一致', D.totW, 32.03);
  eq('合计含税一致', D.totTax, cell(ws, 'M11'));
  ok(/元/.test(String(D.cnTotal)), '大写金额也算好了：' + D.cnTotal);

  console.log('\n══ ②之二 没开单不许导（2026-08-31 卡口） ══');
  // 这条卡口是补一个真窟窿：开单那三条路都挡了盖章出库单，
  // 唯独「导出销售单」这个按钮谁都能点、什么都不查，
  // 没开过单也能导出一张单价空白、吨数还是计划数、抬头却盖着我们公司的纸。
  const oGuard = S.orders.find(x => x._id === 'o1');
  const keep = oGuard.saleSettleStatus;
  oGuard.saleSettleStatus = 'none';
  let rg = await exFn.main({ type: 'salebill', orderId: 'o1' });
  ok(rg && rg.ok === false && /尚未开销售结算单/.test(rg.msg || ''), 'Excel 被拒：' + (rg && rg.msg));
  rg = await exFn.main({ type: 'salebilldata', orderId: 'o1' });
  ok(rg && rg.ok === false && /尚未开销售结算单/.test(rg.msg || ''), 'PDF 取数也被拒：' + (rg && rg.msg));
  // 提货申请单归库管导（DOC_ROLE 2026-09-02 起 outbill 与 pickup 同一份归岗），业务经理导会被拒
  rg = await exFn.main({ type: 'outbill', orderId: 'o1' });
  ok(rg && rg.ok === false && /库管/.test(rg.msg || ''), '业务经理导提货申请单被拒（归库管）：' + (rg && rg.msg));
  S.users.push({ _id: 'u9', _openid: 'lab-k', name: '张库管', role: 'keeper', status: 'active' });
  sdk.__setOpenid('lab-k');
  rg = await exFn.main({ type: 'outbill', orderId: 'o1' });
  ok(rg && rg.ok === true, '库管导提货申请单不受开单卡口影响（它本来就在开单之前导）');
  sdk.__setOpenid('lab');
  oGuard.saleSettleStatus = keep;

  console.log('\n══ ③ 大写金额：容易错的几个数 ══');
  // 这个函数 2026-08-30 第一版就把 104280 读成「壹拾零万…捌拾零元」，
  // 所以边角必须逐个喂：末位零、中间零、整节零、带角分。
  const CASES = [
    [104280,   '壹拾万肆仟贰佰捌拾元整'],
    [3160,     '叁仟壹佰陆拾元整'],
    [100005,   '壹拾万零伍元整'],
    [10000,    '壹万元整'],
    [1000000,  '壹佰万元整'],
    [101214.8, '壹拾万壹仟贰佰壹拾肆元捌角整'],
    [1234.56,  '壹仟贰佰叁拾肆元伍角陆分'],
    [2000.05,  '贰仟元零伍分']
  ];
  for (let i = 0; i < CASES.length; i++) {
    const amt = CASES[i][0], want = CASES[i][1];
    S.orders.length = 0;
    S.orders.push({ _id: 'm' + i, code: 'SJTH-202608-00' + i, mode: 'out', voided: false, salesOpenid: 'lab',
      date: '2026-08-30', party: '客户', grade: 'HRB400E',
      items: [{ spec: 'Φ12×9000', grade: 'HRB400E', weight: 1, salePrice: amt }],
      totalWeight: 1, totalSale: amt, saleSettleStatus: 'settled' });   // 卡口要求先开单
    await exFn.main({ type: 'salebill', orderId: 'm' + i });
    const w2 = CAP.Sheets[CAP.SheetNames[0]];
    const got = String(cell(w2, 'A12') || '').replace(/^价格合计（大写）：/, '').split('　')[0];
    eq(String(amt), got, want);
  }

  console.log('\n══ ④ 源码 ══');
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'export', 'index.js'), 'utf8');
  ok(/function cnMoney/.test(src), '有大写金额函数');
  ok(!/order\.settleStatus !== 'settled'/.test(src), '没有残留判采购状态的老写法');

  console.log(FAIL ? `\nd19 不通过：${FAIL} 项` : '\nd19 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
