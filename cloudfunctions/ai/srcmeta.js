// 2026-10-19 问088 L075／L077～L080：出处命名、导出出处列、摘录与定位（纯函数，不碰库、不碰模型）
// 命名：单据类型＋单号＋日期，不再露页面路径；摘录 150 字内按字段边界截，成本字段只给能看进价的岗位；定位三种写法
const TYPES = { JS: '销售结算', CK: '出库单', RK: '入库单', HK: '回款', CG: '采购单', HT: '合同', TH: '提货计划', JH: '提货计划' };
const KIND = { plan: '提货计划', order: '销售单', in: '入库单', out: '出库单' };
const CODE = /\b([A-Z]{2})-\d{4}-\d{2,}\b/;
const COST_ROLES = ['boss', 'admin', 'purchase', 'sales'];
const COST_FIELD = /进价|采购价|成本/;
const EXCERPT_MAX = 150;

const typeOf = (code, kind) => { const m = CODE.exec(String(code || '')); return (m && TYPES[m[1]]) || KIND[kind] || '单据'; };
// 芯片标题：类型 单号 月-日
const title = s => {
  if (!s) return '';
  const code = String(s.code || '').trim();
  const d = /^\d{4}-(\d{2})-(\d{2})/.exec(String(s.batch || s.date || ''));
  return [typeOf(code, s.kind), code, d ? d[1] + '-' + d[2] : ''].filter(Boolean).join(' ');
};
// 两行芯片：第一行类型，第二行单号
const chipLines = s => [typeOf(s && s.code, s && s.kind), String((s && s.code) || '')];
// 定位：表格第几行 ／ PDF 第几页 ／ 字符 A 至 B；只认正整数，其余不给
const pos = v => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : 0; };
const locator = (k, a, b) => {
  if (k === 'row' && pos(a)) return { k, text: '表格 第 ' + pos(a) + ' 行' };
  if (k === 'page' && pos(a)) return { k, text: 'PDF 第 ' + pos(a) + ' 页' };
  if (k === 'span' && pos(a) && pos(b) && pos(a) < pos(b)) return { k, text: '字符 ' + pos(a) + ' 至 ' + pos(b) };
  return null;
};
// 摘录：字段按岗位过滤，拼成「名 值」以字段为界累加，超 150 字就整字段丢弃，数字不会被截半
const excerpt = (fields, role) => {
  const ok = (Array.isArray(fields) ? fields : []).filter(f => f && f.k && f.v !== undefined && f.v !== null && (COST_ROLES.indexOf(role) >= 0 || !COST_FIELD.test(String(f.k))));
  let out = '';
  const kept = [];
  for (const f of ok) {
    const seg = f.k + ' ' + f.v;
    const next = out ? out + '　' + seg : seg;
    if (next.length > EXCERPT_MAX) break;
    out = next; kept.push(f);
  }
  return { text: out, fields: kept };
};
// 给 csrc 每条出处补 title／lines／loc／exc，不改原字段；摘录只放这一行自己有的字段（数量、批次），按岗位过滤
const decorate = (csrc, role) => {
  const o = {};
  Object.keys(csrc || {}).forEach(k => {
    o[k] = (csrc[k] || []).map(s => {
      const fs = [];
      if (typeof s.t === 'number' && isFinite(s.t)) fs.push({ k: '提货（吨）', v: s.t.toFixed(3) });
      if (s.batch) fs.push({ k: '入库日期', v: s.batch });
      if (typeof s.price === 'number' && isFinite(s.price)) fs.push({ k: '入库采购价（元）', v: s.price.toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',') });
      const ex = excerpt(fs, role);
      const ptr = require('./ragsrc.js').fromSrc(s);   // 2026-10-23 问088 L051／L052：一行一块的指针（来源类型＋单号＋行下标），点开直达这一行
      return Object.assign({}, s, { title: title(s), lines: chipLines(s), loc: locator('row', s.line) || undefined, exc: ex.text, excf: ex.fields }, ptr ? { ptr } : {});
    });
  });
  return o;
};
// 导出：一行的出处。先找行里的单号，没有就用表名
const rowSrc = (row, ttl) => {
  for (const k of Object.keys(row || {})) { const m = CODE.exec(String(row[k] == null ? '' : row[k])); if (m) return typeOf(m[0]) + ' ' + m[0]; }
  return String(ttl || '') || '回答表格';
};
const atText = ms => new Date(Number(ms) + 8 * 3600000).toISOString().replace('T', ' ').slice(0, 16);
module.exports = { TYPES, title, chipLines, locator, excerpt, decorate, rowSrc, atText, typeOf, EXCERPT_MAX };
