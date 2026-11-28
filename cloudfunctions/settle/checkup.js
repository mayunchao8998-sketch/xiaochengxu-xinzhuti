// 问088 L429 导入前体检：发货表逐行过一遍，缺规格或缺吨位的行不再静默丢掉，带原表行号列出来；同一磅单号重复的行也列出来。
// 行号＝原表第几行（从 1 起，含表头行）。发货表没有「单位」列，所以单位混用不查，界面写「—」；异常值没有业务定的阈值，同样写「—」。
// 阈值（审核裁定）：缺规格或缺吨位 ≥ 1 行就标；磅单号重复 ≥ 1 行就标。
const MISS_MIN = 1, DUP_MIN = 1;

// 问1150-01：表头区不是数据行。标题行、客户名称行、列头行（含「发货通知单号」）及合并单元格铺出的文字，不查缺吨位。
// 判据：有列头行（任一格＝「发货通知单号」）就只看它之后的行；磅单号格含汉字的是标题／表头文字，不是磅单号，不算数据行。
const CJK = /[\u4e00-\u9fa5]/;
function hdrRowOf(raw) {
  const a = raw || [];
  for (let i = 0; i < a.length; i++) if (a[i] && a[i].some && a[i].some(c => String(c == null ? '' : c).trim() === '发货通知单号')) return i;
  return -1;
}

// raw：表格二维数组；ctx：{ SH 列位, shipSpec, num }（由 settle 注入，避免循环引用）
function scan(raw, ctx) {
  const SH = ctx.SH, miss = [], dup = [], seen = {};
  let total = 0;
  const hdr = hdrRowOf(raw);
  (raw || []).forEach((r, i) => {
    if (!r || i <= hdr) return;
    const row = i + 1, ticket = String(r[SH.ticket] || '').trim();
    if (CJK.test(ticket)) return;   // 问1150-01：汉字文字是标题／表头，不是磅单号
    if (String(r[0] || '').indexOf('合计') >= 0) return;
    const weight = ctx.num(r[SH.weight]), category = String(r[SH.category] || '').trim();
    const spec = ctx.shipSpec(r[SH.spec], category);
    if (!ticket) {   // 问941：没有磅单号但有规格或吨位的行，parseShipment 不会收，原来静默丢（吨数少了没人知道）→ 列出来
      if (spec || weight > 0) { total++; miss.push({ row: row, ticket: '', why: '缺「磅单号」' }); }
      return;
    }
    total++;
    const why = [];
    if (!spec) why.push('规格');
    if (!(weight > 0)) why.push('吨位');
    if (why.length) { miss.push({ row: row, ticket: ticket, why: '缺「' + why.join('、') + '」' }); return; }
    const key = ticket + '|' + spec + '|' + weight.toFixed(3) + '|' + String(r[SH.truck] || '').trim();
    if (seen[key]) dup.push({ row: row, of: seen[key], ticket: ticket, why: ticket + ' 与第 ' + seen[key] + ' 行相同' });
    else seen[key] = row;
  });
  return { total: total, miss: miss, dup: dup, odd: null, unit: null,
    missFlag: miss.length >= MISS_MIN, dupFlag: dup.length >= DUP_MIN,
    bad: (miss.length >= MISS_MIN ? miss.length : 0) + (dup.length >= DUP_MIN ? dup.length : 0) };
}
module.exports = { scan, hdrRowOf, MISS_MIN, DUP_MIN };
