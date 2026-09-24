// 提货单 + 凭证清单（2026-09-06，方案甲）：只发轻量表到 Mac，照片本体不搬（留微信云）。
// 两张 sheet：① 提货明细（当作提货单落 Mac、和大表按 SJTH 单号对应）
//            ② 凭证清单（哪单哪车、四组照片各几张、云端 fileID，供按需调图——不含图片本体）
const cloud = require('wx-server-sdk');
const XLSX = require('xlsx-js-style');
const db = cloud.database();
const _ = db.command;

function n3(v) { return Number(Number(v || 0).toFixed(3)); }

async function fetchOutOrders(start) {
  const out = [];
  let skip = 0;
  for (let i = 0; i < 50; i++) {
    const r = await db.collection('orders')
      .where({ mode: 'out', voided: _.neq(true), date: _.gte(start) })
      .orderBy('date', 'asc').orderBy('code', 'asc').skip(skip).limit(100).get();
    const d = r.data || [];
    out.push.apply(out, d);
    if (d.length < 100) break;
    skip += 100;
  }
  return out;
}

function aoaSheet(rows) {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  return ws;
}

// 返回 { buf, count } —— count = 出库单张数
async function buildPickupBook(start, end) {
  const orders = await fetchOutOrders(start);
  if (!orders.length) return null;

  // ① 提货明细：一行一货，带单号/客户/车牌/司机/规格/件数/吨数/单价/结算状态
  const detail = [['提货单号', '日期', '客户', '项目', '车牌', '司机', '规格', '件数', '吨数', '销售单价', '结算状态']];
  orders.forEach(function (o) {
    const its = o.items || [];
    if (!its.length) {
      detail.push([o.code || '', o.date || '', o.party || '', o.projectName || '', o.truck || '', o.driver || '', '', '', '', '', o.saleSettleStatus === 'settled' ? '已结算' : '未结算']);
      return;
    }
    its.forEach(function (it) {
      detail.push([
        o.code || '', o.date || '', o.party || '', o.projectName || '',
        it.truck || o.truck || '', o.driver || '',
        // 2026-09-24 待办 D23：盘螺按过磅吨，件数格留空（不写换算出来的假件数）
        it.spec || '', (String(it.spec || '').indexOf('盘螺') >= 0 ? '' : Number(it.pieces || 0)), n3(it.weight), Number(it.salePrice || 0),
        o.saleSettleStatus === 'settled' ? '已结算' : '未结算'
      ]);
    });
  });

  // ② 凭证清单：哪单哪车、四组各几张、云端 fileID（供按需调图，不含图片本体）
  const voucher = [['提货单号', '车牌', '凭证状态', '盖章提货单', '盖章图片', '车头', '车尾', '云端地址(fileID，按需调图用)']];
  orders.forEach(function (o) {
    const bills = Array.isArray(o.wenxiBills) ? o.wenxiBills : [];
    if (!bills.length) {
      voucher.push([o.code || '', o.truck || '', o.wxStatus === 'pending' ? '待闻喜库上传' : (o.wxStatus || '—'), 0, 0, 0, 0, '']);
      return;
    }
    bills.forEach(function (b) {
      const all = [].concat(b.bill || [], b.stamp || [], b.head || [], b.tail || []);
      voucher.push([
        o.code || '', b.truck || '',
        b.mismatch ? '与计划不符·待库管核实' : '已上传',
        (b.bill || []).length, (b.stamp || []).length, (b.head || []).length, (b.tail || []).length,
        all.join(' ')
      ]);
    });
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, aoaSheet(detail), '提货明细');
  XLSX.utils.book_append_sheet(wb, aoaSheet(voucher), '凭证清单');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return { buf: buf, count: orders.length, lines: detail.length - 1 };
}

module.exports = { buildPickupBook: buildPickupBook };
