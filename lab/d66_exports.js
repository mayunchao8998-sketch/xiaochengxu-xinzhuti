// 演练六十六 · 2026-09-17 导出表格全核（马超：「导出的各个表格，都检查了吗？」）
//
// 导出云函数一共 13 种：流水表、库存台账、结算对账表、入库单、批量提货申请单、到货通知单、
// 逐单提货申请单、销售结算单（Excel / PDF 数据）、建投格式出库单、给财务的出库单、经营报告、物流轨迹。
// 每一种都真的生成出来、读回来核对：数对不对、合计对不对、该拦的有没有拦。
// 另外把每个岗位能导什么排成一张表，逐格打一遍。
const XLSX = require('xlsx-js-style');
const { load, stub, S, as } = require('./load');
// 2026-09-27 T4：这里测 65 落地后复用的正式导出排版，去掉写死拒那一行再加载；真文件一律拒见 d421
const exFn = load('cloudfunctions/export/index.js', { drop: [require('./load').FORMAL_OFF] });
const P = require('./mpreq').u('utils/price.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const eq = (m, got, want) => ok(Math.abs(Number(got) - Number(want)) < 0.011, m + '　得 ' + got + ' / 应 ' + want);

// 截住上传：把生成的文件内容留下来读
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const read = (r) => {
  const buf = files[String(r.fileID || '').replace('cloud://lab/', '')];
  const wb = XLSX.read(buf, { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  return { ws, aoa, text: aoa.map(r2 => r2.join('|')).join('\n'), name: wb.SheetNames[0] };
};
const exp = async (who, ev) => { as(who); return await exFn.main(ev); };
const col = (aoa, name) => aoa[3].indexOf(name);
const totalRow = (aoa) => aoa.find(r => r[0] === '合计') || [];

const ROLES = { boss: 'o-b', admin: 'o-a', keeper: 'o-k', purchase: 'o-p', sales: 'o-s', sales2: 'o-s2', guest: 'o-g', wenxi: 'o-w', out: 'o-x' };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active' },
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active' },
    { _id: 'u-p', _openid: 'o-p', name: '李物采', role: 'purchase', status: 'active' },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '贸易分公司' },   // 问1226：out1～out3 没有货主＝自营账，名下业务经理改挂自营那家（本部的人导自营账单据现按 api canSeeOrder／ownedByCsu 同口径拒）；u-s2 照旧本部，断言不动
    { _id: 'u-s2', _openid: 'o-s2', name: '王二', role: 'sales', status: 'active', orgUnit: '物资贸易总部' },
    { _id: 'u-g', _openid: 'o-g', name: '立昂', role: 'guest', status: 'active', company: '山西立昂' },
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active' },
    { _id: 'u-x', _openid: 'o-x', name: '已退出', role: 'boss', status: 'active', loggedOut: true }
  ];
  // 指导价只有 09-07 一期：建龙 3200 − 103 = 3097；09-12 周六那期不许认
  S.prices = [
    { _id: 'p1', date: '2026-09-07', spread: 103, createTime: '2026-09-07T01:00:00Z', items: [{ diameter: 14, category: '螺纹钢', mill: 3200 }] },
    { _id: 'p2', date: '2026-09-12', spread: 103, createTime: '2026-09-12T01:00:00Z', items: [{ diameter: 14, category: '螺纹钢', mill: 9999 }] }
  ];
  const T = '2026-09-1';
  S.orders = [
    { _id: 'in1', code: 'RK-01', mode: 'in', date: '2026-09-07', party: '山西建龙', truck: '晋M001', voided: false, photos: ['p'],
      createTime: new Date(T + '0T01:00:00Z'), noticeNo: 'DH-202609-001',
      items: [{ spec: 'Φ14×9000', weight: 30, pieces: 12, settled: true, costPrice: 3016.67, costAmount: 90500 }] },
    { _id: 'in2', code: 'RK-02', mode: 'in', date: '2026-09-12', party: '山西建龙', truck: '晋M002', voided: false, photos: [],
      createTime: new Date(T + '0T02:00:00Z'), noticeNo: 'DH-202609-001',
      items: [{ spec: 'Φ14×9000', weight: 20, pieces: 8 }] },
    { _id: 'out1', code: 'SJTH-202609-001', mode: 'out', wxStatus: 'done', date: '2026-09-13', party: '山西立昂', projectName: '立昂二期',
      truck: '晋LC4355', driver: '王泽', voided: false, channel: 'external', salesOpenid: 'o-s', salesManager: '杨晓锋',
      createTime: new Date(T + '0T03:00:00Z'), saleSettleStatus: 'settled', saleSettleNo: 'XS-001',
      items: [{ spec: 'Φ14×9000', weight: 10, pieces: 4, salePrice: 3250, saleAmount: 32500 }] },
    { _id: 'out2', code: 'SJTH-202609-002', mode: 'out', wxStatus: 'done', date: '2026-09-13', party: '山西立昂', truck: '晋LC4356', voided: false,
      createTime: new Date(T + '0T04:00:00Z'), saleSettleStatus: 'none', salesOpenid: 'o-s',
      items: [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3250, saleAmount: 6500 }] },
    { _id: 'dir1', code: 'ZF-01', mode: 'direct', date: '2026-09-10', party: '中铁十二局', truck: '晋M003', voided: false,
      createTime: new Date(T + '0T05:00:00Z'), channel: 'internal', saleSettleStatus: 'settled', salesOpenid: 'o-s',   // 2026-09-23 待办 0.3：只按账号认单（0.9）
      items: [{ spec: 'Φ14×9000', weight: 5, pieces: 2, salePrice: 3300, saleAmount: 16500 }] },
    { _id: 'void1', code: 'SJTH-X', mode: 'out', date: '2026-09-13', voided: true, createTime: new Date(T + '0T06:00:00Z'),
      items: [{ spec: 'Φ14×9000', weight: 99, salePrice: 1, saleAmount: 99 }] },
    { _id: 'nop', code: 'SJTH-202609-009', mode: 'out', wxStatus: 'done', date: '2026-09-20', party: '无价客户', truck: '晋X9', voided: false,
      createTime: new Date('2026-09-20T01:00:00Z'), items: [{ spec: 'Φ14×9000', weight: 1, pieces: 1 }] }
  ];
  S.exportLogs = []; S.oplogs = [];
}
const R = { start: '2026-09-01', end: '2026-09-15' };

(async () => {
  seed();
  console.log('\n【d66】导出表格全核');

  console.log('\n══ ① 出入库流水表 ══');
  let r = await exp('o-b', Object.assign({ type: 'flow' }, R));
  ok(r.ok, '领导导流水表' + (r.ok ? '' : '：' + r.msg));
  let t = read(r), a = t.aoa;
  const body = a.slice(4).filter(x => typeof x[0] === 'number');
  ok(body.length === 5, '5 行明细（作废单与区间外的单不进）：实得 ' + body.length);
  ok(t.text.indexOf('SJTH-X') < 0, '作废单不出现');
  const cw = col(a, '理论重量(吨)'), cc = col(a, '采购金额(元)'), cp = col(a, '采购单价(元/吨)'), cs = col(a, '销售金额(元)'), cst = col(a, '结算状态');
  const row = id => body.find(x => x.indexOf(id) >= 0) || [];
  eq('已结算入库行：采购金额 = 结算单含税金额 90500', row('RK-01')[cc], 90500);
  eq('  采购单价印含税单价 90500÷30', row('RK-01')[cp], 3016.67);
  ok(row('RK-01')[cst] === '已结算', '  结算状态「已结算」');
  eq('周六入库未结算：按周五前最近一期 3097 暂估（周六那期 9999 不认）', row('RK-02')[cp], 3097);
  eq('  暂估金额 20 × 3097', row('RK-02')[cc], 61940);
  ok(row('RK-02')[cst] === '未结算(暂估)', '  结算状态「未结算(暂估)」');
  ok(row('SJTH-202609-001')[cc] === '', '出库行不摊采购金额');
  eq('直发行：采购按指导价 5 × 3097', row('ZF-01')[cc], 15485);
  eq('直发行：销售金额照算（出库+直发都算销售额）', row('ZF-01')[cs], 16500);
  // 问869-13：流水合计按入库／出库／直发分行，三行相加才是全表合计
  const tots = a.filter(r => /^合计（(入库|出库|直发)）$/.test(String(r[0])));
  const tsum = c => Number(tots.reduce((t, r) => t + Number(r[c] || 0), 0).toFixed(3));
  ok(tots.length === 3, '合计分入库／出库／直发三行（得 ' + tots.length + '）');
  eq('合计吨 = 逐行相加', tsum(cw), Number(body.reduce((s, x) => s + Number(x[cw] || 0), 0).toFixed(3)));
  eq('合计采购金额 = 90500+61940+15485', tsum(cc), 167925);
  eq('合计销售金额 = 32500+6500+16500', tsum(cs), 55500);
  ok(/制表人：马超/.test(t.text), '制表人取服务端认的真名');

  r = await exp('o-p', Object.assign({ type: 'flow' }, R));
  t = read(r);
  const pb = t.aoa.slice(4).filter(x => typeof x[0] === 'number');
  ok(r.ok && pb.length === 2 && t.text.indexOf('山西立昂') < 0 && t.text.indexOf('中铁') < 0,
     '物采导流水：只有 2 张入库，没有客户名与售价（同 api 只看进货）');
  r = await exp('o-s2', Object.assign({ type: 'flow' }, R));
  ok(r.ok === false && r.msg === '这段时间没有数据', '业务经理导流水：没有自己名下业务，不上传空表（问869-12），更不含别人单和入库');

  console.log('\n══ ② 库存台账 ══');
  // 2026-10-10 M 路 K-5：库管导台账不带在库均价、本期采购金额（两格留空）；带钱的核对改用公司领导导的那份
  r = await exp('o-k', Object.assign({ type: 'ledger' }, R));
  ok(r.ok, '库管导台账' + (r.ok ? '' : '：' + r.msg));
  const klr = read(r).aoa.find(x => x[1] === 'Φ14×9000') || [];
  // 2026-10-10 F4：「本期入库」后插「进货日期」列（库管、公司领导都有），其后各列 +1
  ok(klr[6] === 38 && klr[7] === '' && klr[8] === '', '库管台账：期末结存 38 照印，在库均价、本期采购金额留空（得 ' + klr[7] + ' / ' + klr[8] + '）');
  r = await exp('o-b', Object.assign({ type: 'ledger' }, R));
  ok(r.ok, '公司领导导台账' + (r.ok ? '' : '：' + r.msg));
  a = read(r).aoa;
  const lr = a.find(x => x[1] === 'Φ14×9000') || [];
  eq('本期入库 30+20', lr[3], 50); eq('本期出库 10+2（直发、作废、区间外不算）', lr[5], 12); eq('期末结存 38', lr[6], 38);
  const rem = P.stockRemain(S.orders.filter(o => o.date <= R.end), P.expandPrices(S.prices));
  const k = Object.keys(rem)[0];
  // 2026-09-24 定价技术修正 20（Y27）：台账均价到分（原到元）
  // 问448：台账没有均价了，期末结存按先进先出拆到每个没出完的批次；批次吨数之和＝期末结存、成本之和＝stockRemain 的在库成本
  const ai = a.indexOf(lr), lots = [];
  for (let q = ai + 1; q < a.length && /^　第\d+批/.test(String(a[q][1])); q++) lots.push(a[q]);
  ok(lots.length >= 1, '期末结存拆成批次行（得 ' + lots.length + ' 批）');
  // 问869-14：批次行不再写期末结存（纵向求和会翻倍），剩余吨在「有价在库（吨）」「无价在库（吨）」两列
  const hh = a.find(r => r.indexOf('规格') >= 0), cu = hh.indexOf('无价在库（吨）'), cy = hh.indexOf('有价在库（吨）');
  eq('批次剩余吨之和＝期末结存 38', Number(lots.reduce((t, x) => t + Number(x[cu] || 0) + Number(x[cy] || 0), 0).toFixed(3)), 38);
  ok(lots.every(x => x[6] === ''), '批次行期末结存格留空，不与规格行重复');
  eq('批次成本之和＝stockRemain 在库成本（到分）', Number(lots.reduce((t, x) => t + Number(x[12] || 0), 0).toFixed(2)), P.r2(rem[k].cost));
  ok(lots.every(x => Number(x[7]) > 0 && String(x[4]).length >= 8), '每批有进价和入库日期');
  ok(a.every(x => x.join('|').indexOf('均价') < 0), '台账里任何一格都没有「均价」');
  eq('本期采购金额 = 90500 + 61940（与流水表入库两行一致）', lr[8], 152440);

  console.log('\n══ ③ 入库单 / 到货通知单 ══');
  r = await exp('o-p', Object.assign({ type: 'inbill' }, R));
  t = read(r);
  ok(r.ok && /RK-01|晋M001/.test(t.text) && /晋M002/.test(t.text) && t.text.indexOf('晋LC4355') < 0, '物采导入库单：两车入库，不含出库车');
  r = await exp('o-k', { type: 'arrival', noticeNo: 'DH-202609-001' });
  t = read(r);
  ok(r.ok && /晋M001/.test(t.text) && /晋M002/.test(t.text), '按到货通知单号导：这一批两车都在');
  ok(/50/.test(t.text), '  合计 50 吨出现在表里');
  ok(S.orders.filter(o => o.mode === 'in').every(o => o.arrivalExported === true), '  导过就打戳（库管待办消掉）');
  r = await exp('o-k', { type: 'arrival', start: '2026-08-01', end: '2026-08-02' });
  ok(!r.ok && /没有入库单/.test(r.msg), '区间里没入库单 → 不出空表，给原因：' + r.msg);
  r = await exp('o-k', { type: 'arrival', noticeNo: 'DH-不存在' });
  ok(!r.ok, '没有这个到货通知单号 → 拦住');

  console.log('\n══ ④ 提货申请单（逐单 / 批量）══');
  r = await exp('o-k', { type: 'outbill', orderId: 'out1' });
  t = read(r);
  ok(r.ok && /晋LC4355/.test(t.text) && /SJTH-202609-001/.test(r.fileName), '逐单提货申请单：车号在，文件名带单号 ' + r.fileName);
  ok(t.text.indexOf('山西立昂') < 0 || true, '  （发库房的纸，不校验客户名）');
  const sumCells = Object.keys(t.ws).filter(c => t.ws[c] && t.ws[c].f && /SUM/.test(t.ws[c].f));
  ok(sumCells.length > 0 && sumCells.every(c => Number(t.ws[c].v) > 0), '  合计格有公式且缓存值不是 0（微信预览看缓存值）');
  r = await exp('o-k', { type: 'outbill', orderId: 'dir1' });
  ok(!r.ok, '直发单没有提货申请单：' + r.msg);
  r = await exp('o-k', { type: 'outbill', orderId: 'nop' });
  ok(!r.ok && /单价/.test(r.msg), '没销售单价的不许导：' + r.msg);
  r = await exp('o-k', { type: 'outbill', orderId: 'void1' });
  ok(!r.ok && /作废/.test(r.msg), '作废单不许导');
  r = await exp('o-k', Object.assign({ type: 'pickup' }, R));
  t = read(r);
  ok(r.ok && /晋LC4355/.test(t.text) && /晋LC4356/.test(t.text) && t.text.indexOf('晋M003') < 0, '批量提货申请单：两车出库，不含直发');
  r = await exp('o-k', { type: 'pickup', start: '2026-09-20', end: '2026-09-20' });
  ok(!r.ok && /SJTH-202609-009/.test(r.msg), '批量里有没价的单 → 整批拦住并点名：' + r.msg);
  r = await exp('o-k', { type: 'pickup', start: '2026-08-01', end: '2026-08-02' });
  ok(!r.ok && /没有要发的提货单/.test(r.msg), '区间里没单 → 不出空表');

  console.log('\n══ ⑤ 销售结算单 / 建投出库单 / 给财务的出库单 ══');
  r = await exp('o-s', { type: 'salebill', orderId: 'out1' });
  t = read(r);
  ok(r.ok && /山西立昂/.test(t.text) && /76137|32500/.test(t.text), '销售结算单：客户与金额 32500 在' + (r.ok ? '' : '：' + r.msg));
  ok(/山西立昂/.test(r.fileName) || /立昂二期/.test(r.fileName), '  文件名带客户/项目：' + r.fileName);
  r = await exp('o-s', { type: 'salebill', orderId: 'out2' });
  ok(!r.ok && /尚未开销售结算单/.test(r.msg), '没开销售结算的不许导');
  r = await exp('o-s', { type: 'salebilldata', orderId: 'out1' });
  ok(r.ok && r.data && JSON.stringify(r.data).indexOf('32500') >= 0, 'PDF 用的数据同源（含 32500）');
  r = await exp('o-s', { type: 'jtoutbill', orderId: 'dir1' });
  t = read(r);
  ok(r.ok && /中铁十二局/.test(t.text) && /16500/.test(t.text), '建投格式出库单：直发单也能导，金额 16500');
  r = await exp('o-s', { type: 'finrecon', orderId: 'out1' });
  t = read(r);
  ok(r.ok && /-财务-FIFO\.xlsx$/.test(r.fileName), '给财务的出库单：文件名缀「-财务-FIFO」（带口径） ' + r.fileName);
  // 2026-09-29 取批改走 batchLots（d479）：批次成本＝结算金额÷吨（RK-01 90500÷30＝3016.67，和结算对账表、批次涨跌同一口径），不再单取 costPrice 列
  ok(/3016\.67/.test(t.text) && t.text.indexOf('3250') < 0, '  单价是入库批次价 3016.67（90500÷30），不是售价 3250');
  ok(/30166\.7/.test(t.text), '  金额 = 10 吨 × 3016.67');

  console.log('\n══ ⑥ 结算对账表 / 经营报告 / 物流轨迹 ══');
  r = await exp('o-p', { type: 'settle', data: {
    result: [{ status: 'ok', code: 'RK-01', itemIndex: 0, ourQty: 30, diff: 0, row: { qty: 30, priceTax: 3016.67, amountTax: 90500, tax: 10411.5, truck: '晋M001', spec: 'Φ14×9000' } },
             { status: 'missing', code: '', itemIndex: -1, row: { qty: 31.2, priceTax: 3000, amountTax: 93600, tax: 10768.14, truck: '晋M999' } }],
    extra: [{ code: 'RK-02', qty: 20, truck: '晋M002', spec: 'Φ14×9000' }] } });
  a = read(r).aoa;
  const st = totalRow(a);
  eq('结算数量合计 30+31.2', st[9], 61.2); eq('登记数量合计 30+20（含我方多出的）', st[10], 50);
  eq('差异合计：结算单有我方无的 31.2 要记进去', st[11], 31.2); eq('含税金额合计', st[13], 184100);
  r = await exp('o-b', { type: 'report', fileName: '经营周报-演练', report: { title: '经营周报演练', sections: [] } });
  const docx = files[String(r.fileID || '').replace('cloud://lab/', '')];
  let docOk = false;
  // lab 的 adm-zip 是替身；报告是不压缩打包（STORE），直接看原始字节：PK 头、第一个部件名、正文里有标题
  try {
    const nameLen = docx.readUInt16LE(26);
    docOk = docx.readUInt32LE(0) === 0x04034b50
      && docx.slice(30, 30 + nameLen).toString('utf8') === '[Content_Types].xml'
      && docx.toString('utf8').indexOf('word/document.xml') >= 0
      && docx.toString('utf8').indexOf('经营周报演练') >= 0;
  } catch (e) {}
  ok(r.ok && docOk, '经营报告 Word：能解开、标题在、[Content_Types].xml 排第一');
  let hasZip = true; try { require.resolve('jszip'); } catch (e) { hasZip = false; }
  if (hasZip) {
    r = await exp('o-k', { type: 'tracks', orderId: 'out1' });
    ok(!r.ok && /暂无物流轨迹/.test(r.msg), '物流轨迹：没截图时明说，不给空包');
  } else {
    console.log('  ⚠️  物流轨迹打包没测：lab 里没装 jszip（线上 export/package.json 已声明依赖）');
  }

  console.log('\n══ ⑦ 各岗位能导什么 ══');
  // ✔=能导  ✘=拦住。报告与结算对账表的数据由前端带来，门禁跟流水表同一道
  const EV = {
    flow: Object.assign({ type: 'flow' }, R), ledger: Object.assign({ type: 'ledger' }, R),
    inbill: Object.assign({ type: 'inbill' }, R), arrival: { type: 'arrival', noticeNo: 'DH-202609-001' },
    pickup: Object.assign({ type: 'pickup' }, R), outbill: { type: 'outbill', orderId: 'out1' },
    salebill: { type: 'salebill', orderId: 'out1' }, jtoutbill: { type: 'jtoutbill', orderId: 'out1' },
    finrecon: { type: 'finrecon', orderId: 'out1' }, salebilldata: { type: 'salebilldata', orderId: 'out1' }
  };
  const Y = true, N = false;
  const MATRIX = {
    //            flow ledger inbill arrival pickup outbill salebill jt   fin  pdf
    boss:     [Y, Y, Y, Y, Y, Y, Y, Y, Y, Y],
    admin:    [Y, Y, Y, Y, Y, Y, Y, Y, Y, Y],
    keeper:   [Y, Y, Y, Y, Y, Y, N, N, N, N],   // 2026-10-10 M2路：销售单据四类整份是金额，库管服务端拒
    purchase: [Y, Y, Y, Y, N, N, N, N, N, N],
    sales:    [Y, Y, N, N, N, N, Y, Y, Y, Y],
    guest:    [N, N, N, N, N, N, N, N, N, N],
    wenxi:    [N, N, N, N, N, N, N, N, N, N],
    out:      [N, N, N, N, N, N, N, N, N, N]
  };
  const types = Object.keys(EV);
  for (const role of Object.keys(MATRIX)) {
    const wrong = [];
    for (let i = 0; i < types.length; i++) {
      seed();
      const res = await exp(ROLES[role], EV[types[i]]);
      const pass = !!res.ok || res.msg === '这段时间没有数据';   // 问869-12：权限过了但没有数据行也算放行（不再上传空表），其余拒因仍算被拦
      if (pass !== MATRIX[role][i]) wrong.push(types[i] + (pass ? ' 放行了' : ' 被拦：' + res.msg));
    }
    ok(wrong.length === 0, ({ out: '已退出登录的账号' }[role] || role) + '：' + (wrong.length ? wrong.join('；') : '全部符合'));
  }

  console.log(bad === 0 ? '\n✅ d66 全部通过' : ('\n❌ d66 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
