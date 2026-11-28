// 指导价导出：把小程序里录的每一期报价原样吐成一张表，随每日对账邮件发出来。
//
// 起因（2026-09-02）：用户每天在小程序里传报价单，可桌面《山晋国贸出入库总表》的
// 「指导价」页要人工再录一遍，两边从 8-28 起就断了。我每次缺哪天就回头问他，
// 他原话：「每日指导价的问题你问了我很多次，我每天都在小程序里上传，你不要再问这个问题。」
// 所以补这条通路：小程序是正本，大表这边靠 sync_prices_from_mp.py 按天拉齐，不再问人。
//
// 只导原始字段，不做任何换算——我方采购单价那一列在大表里是公式（=建龙价−价差），
// 这里再算一遍就是同一个数两套算法。价差跟着每期走，一并带出来。
// 长钢价小程序里没有这一项（录入页只收网价和建龙价），留空，大表那列本来也不进公式。
const cloud = require('wx-server-sdk');
const XLSX = require('xlsx-js-style');
const db = cloud.database();

const CAT_ORDER = { '高线': 1, '盘螺': 2, '螺纹钢': 3 };

async function loadPriceDocs() {
  const docs = [];
  let skip = 0;
  while (true) {
    // 分页定序，跟 exportCore.loadPrices 同一条教训：无序 skip 会重复取或漏取
    const r = await db.collection('prices').orderBy('_id', 'asc').skip(skip).limit(100).get();
    const d = r.data || [];
    docs.push.apply(docs, d);
    if (d.length < 100) break;
    skip += 100;
    if (skip > 20000) {   // 2026-10-04 C8/C9 补核（d740）：到顶再探一条，还有就照抛（原来静默截断，指导价表少期数）
      const p1 = await db.collection('prices').orderBy('_id', 'asc').skip(skip).limit(1).get();
      if ((p1.data || []).length) throw new Error('指导价超过 ' + skip + ' 条没读全');
      break;
    }
  }
  return docs;
}

function buildPriceSheet(docs) {
  const rows = [];
  (docs || []).forEach(function (d) {
    const date = String(d.date || '');
    if (!date) return;
    const spread = Number(d.spread || 0);
    const list = (d.items && d.items.length) ? d.items : (d.diameter !== undefined ? [d] : []);
    list.forEach(function (it) {
      const mill = Number(it.mill || 0);
      if (!(mill > 0)) return;
      rows.push({
        date: date,
        cat: String(it.category || ''),
        label: String(it.label || ''),
        dia: Number(it.diameter || 0),
        net: Number(it.net || 0) || '',
        mill: mill,
        spread: spread,
        own: Math.round(Number(((mill - spread) * 100).toPrecision(12))) / 100,   // 2026-09-24 定价技术修正 21：到分同 r2 公式
        mirror: d.mirrorOf ? '周末镜像' : '',
        by: String(d.byName || d.operator || d.by || ''),   // 2026-09-24 定价技术修正 24（Y23）：服务端存价写的是 byName（api saveTodayPrice），老记录才有 operator / by
        ct: d.createTime ? String(d.createTime).slice(0, 19).replace('T', ' ') : ''
      });
    });
  });
  rows.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const ca = CAT_ORDER[a.cat] || 9, cb = CAT_ORDER[b.cat] || 9;
    if (ca !== cb) return ca - cb;
    return a.dia - b.dia;
  });

  const aoa = [];
  aoa.push(['闻喜库 · 采购指导价（小程序为正本）']);
  aoa.push(['导出时间：' + new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ')
    + '　共 ' + rows.length + ' 行'
    + '　我方采购单价 = 建龙价 − 价差，长钢价小程序未录、留空']);
  aoa.push([]);
  aoa.push(['生效日期', '品类', '规格材质', '直径', '网价', '建龙价', '长钢价', '价差',
            '我方采购单价', '备注', '录入人', '录入时间']);
  rows.forEach(function (r) {
    aoa.push([r.date, r.cat, r.label, r.dia, r.net, r.mill, '', r.spread, r.own, r.mirror, r.by, r.ct]);
  });
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 12 }, { wch: 8 }, { wch: 16 }, { wch: 7 }, { wch: 9 }, { wch: 9 },
                 { wch: 9 }, { wch: 7 }, { wch: 13 }, { wch: 10 }, { wch: 10 }, { wch: 20 }];
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 11 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: 11 } }];
  return { ws: ws, count: rows.length, days: rows.length ? rows[rows.length - 1].date : '' };
}

async function buildPriceBook() {
  const docs = await loadPriceDocs();
  const r = buildPriceSheet(docs);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, r.ws, '指导价');
  return { buf: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), count: r.count, last: r.days };
}

module.exports = { buildPriceBook: buildPriceBook, buildPriceSheet: buildPriceSheet };
