// 到货通知单（2026-09-05）：当天导入建龙发货表建的入库单，按到货通知单号 DH-… 分组，
// 一个 DH 号出一张到货通知单表（版式与 exportCore/export 的 sheetForm 逐字一致，含我方编号），
// 随每日对账邮件落到 Mac，和大表按 DH 号一一对应。照片本体不搬（留微信云）。
const cloud = require('wx-server-sdk');
const XLSX = require('xlsx-js-style');
const db = cloud.database();
const _ = db.command;

const MB = require('./mailbook.js');   // 到货通知单「客户名称」列＝供货方，与用户模板一致
function n3(v) { const x = Number(v); return (v === null || v === undefined || v === '' || !isFinite(x)) ? '' : Number(x.toFixed(3)); }   // 问894/问941：显示格没数不当 0，空着不显示
function isCoilRow(it) {
  if (!it) return false;
  return it.cat ? String(it.cat) === '盘螺' : String(it.spec || '').indexOf('盘螺') >= 0;   // 2026-10-16 X02：同 export/index.js isCoilRow
}
function catOf(spec) {
  const s = String(spec || '');
  if (s.indexOf('盘螺') >= 0) return '盘螺';
  if (s.indexOf('高线') >= 0) return '高线';
  return '螺纹钢';
}
function cnDate(ymd) {
  const p = String(ymd || '').split('-');
  if (p.length !== 3) return String(ymd || '');
  return Number(p[0]) + '年' + Number(p[1]) + '月' + Number(p[2]) + '日';
}
function dateText(start, end) {
  return (start === end) ? cnDate(start) : (cnDate(start) + ' 至 ' + cnDate(end));
}

async function fetchInOrders(start) {
  const out = [];
  let skip = 0;
  for (let i = 0; ; i++) {
    if (i >= 50) {   // 2026-10-04 C8/C9 补核（d740）：50 页到顶再探一条，还有就照抛（原来静默截断，外层记「没导出」）
      const p1 = await db.collection('orders').where({ mode: 'in', voided: _.neq(true), date: _.gte(start) }).orderBy('date', 'asc').orderBy('createTime', 'asc').orderBy('_id', 'asc').skip(skip).limit(1).get();
      if ((p1.data || []).length) throw new Error('超过 ' + skip + ' 张单没读全');
      break;
    }
    const r = await db.collection('orders')
      .where({ mode: 'in', voided: _.neq(true), date: _.gte(start) })
      // 2026-09-26 审核 5el ⑤ 77b：skip 翻页一律带 orderBy('_id') 兜底排序（不排序两页之间顺序不定，会漏会重）
      .orderBy('date', 'asc').orderBy('createTime', 'asc').orderBy('_id', 'asc').skip(skip).limit(100).get();
    const d = r.data || [];
    out.push.apply(out, d);
    if (d.length < 100) break;
    skip += 100;
  }
  return out;
}

// 一张到货通知单表：与 sheetForm('arrival',…) 同版式，多印我方编号 DH-…
function arrivalSheet(orders, noticeNo) {
  const dates = orders.map(o => o.date).filter(Boolean).sort();
  const start = dates[0] || '', end = dates[dates.length - 1] || start;
  const intro = '　　我公司采购的钢材，于' + dateText(start, end)
    + '将有一批物资抵达闻喜承岳库，该批钢材将存放于贵公司仓库。请贵司做好验收准备，具体货物明细如下：';
  const header = ['序号', '客户名称', '品名', '材质', '规格', '数量(件/盘)', '重量(吨)', '车号', '备注'];
  const rows = [];
  let i = 0, wSum = 0;
  orders.forEach(o => {
    (o.items || []).forEach((it, k) => {
      i++; wSum += Number(it.weight || 0);
      rows.push([i, MB.get().org, catOf(it.spec), it.grade || '', it.spec || '',
        // 2026-09-24 待办 D23：盘螺按过磅吨，件数格留空（不写换算出来的假件数）
        (isCoilRow(it) ? '' : Number(it.pieces || 0)), n3(it.weight), o.truck || '', k === 0 ? require('./pii.js').maskText(o.remark || '') : '']);   // 2026-09-24 个人信息出口 #37
    });
  });
  const head = [['到货通知单'], ['闻喜县承岳商贸有限公司：'], [intro]];
  if (noticeNo) head.push(['', '', '', '', '', '', '', '编号：' + noticeNo, '']);
  head.push(header);
  const aoa = head.concat(rows);
  aoa.push(['合计', '', '', '', '', '', n3(wSum), '', '']);
  aoa.push(['', '', '', '', '', '', '', '申请日期：' + dateText(start, end), '']);
  aoa.push(['', '', '', '', '', '', '', '申请单位盖章：', '']);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  // 2026-10-16 X4：重量格 0.000
  aoa.forEach((row, ri) => { const a = XLSX.utils.encode_cell({ r: ri, c: 6 }); if (ws[a] && ws[a].t === 'n') ws[a].z = '0.000'; });
  const last = header.length - 1;
  const nRows = aoa.length;
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: last } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: last } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: last } },
    { s: { r: nRows - 2, c: 7 }, e: { r: nRows - 2, c: 8 } },
    { s: { r: nRows - 1, c: 7 }, e: { r: nRows - 1, c: 8 } }
  ];
  ws['!cols'] = [6, 26, 10, 10, 15, 12, 12, 12, 16].map(w => ({ wch: w }));
  return ws;
}

// 返回 { buf, count } —— count = 到货通知单张数（DH 号个数）；当天没有入库导入则返回 null
async function buildArrivalBook(start, end) {
  // 问452 留项（11-03 问498）：每日邮件是山晋自营账的桌面对账件——集采、本部的寄存入库单（stockOwner 非空）不进这份附件（同 exportCore 流水表只导自营）
  const orders = (await fetchInOrders(start)).filter(MB.owned);   // 问1203：账本显式＝自营('')
  if (!orders.length) return null;
  // 按 DH 号分组；没有 noticeNo 的老单（改版前导入的）归到「未编号」一张，仍能落 Mac
  const groups = {};
  const order = [];
  orders.forEach(o => {
    const no = String(o.noticeNo || '未编号');
    if (!groups[no]) { groups[no] = []; order.push(no); }
    groups[no].push(o);
  });
  const wb = XLSX.utils.book_new();
  let n = 0;
  order.forEach(no => {
    const ws = arrivalSheet(groups[no], no === '未编号' ? '' : no);
    let name = (no === '未编号') ? '未编号' : no.replace(/[\\/?*\[\]:]/g, '-');
    if (name.length > 31) name = name.slice(-31);
    let uniq = name, k = 1;
    while (wb.SheetNames.indexOf(uniq) >= 0) { uniq = (name.slice(0, 28) + '-' + (++k)); }
    XLSX.utils.book_append_sheet(wb, ws, uniq);
    n++;
  });
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return { buf: buf, count: n };
}

module.exports = { buildArrivalBook };
