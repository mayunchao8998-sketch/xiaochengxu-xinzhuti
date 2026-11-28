// -*- coding: utf-8 -*-
// 问1332 第五节：演示回答打码（只在网关做，ai 不管）。规则先出样张给用户看，看过再定；改规则只改这一个文件。
//  名字：demo_mask/names 里 parties（客户、供应商全称）换「客户甲／乙…」，staff（员工姓名）换「员工甲／乙…」；长名先换，免得短名吃掉长名的一截。
//  名字：公司名另加去掉「有限公司／有限责任公司／股份／集团／公司」后缀的简称（≥2 字）一起换。
//  数字（问1332 隔离审查后改白名单）：只有吨、车、件、天、百分比、日期、时刻、单号规格里的数照出；其余一切数（含不带单位的金额、单价、额度、盈亏）换「××」。
//        表格只有列名是吨数、比率、日期、单号、规格、车号、件数这类的照出，其余列的数一律换「××」。
'use strict';
const ORD = '甲乙丙丁戊己庚辛壬癸';
const tag = (p, i) => p + (i < ORD.length ? ORD[i] : String(i + 1));
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function names(ml) {
  const out = [];
  const add = (arr, p) => (Array.isArray(arr) ? arr : []).map(x => String(x || '').trim()).filter(x => x.length >= 2)
    .filter((x, i, a) => a.indexOf(x) === i).forEach((x, i) => out.push([x, tag(p, i)]));
  const short = arr => { const o = []; (Array.isArray(arr) ? arr : []).forEach(x => { x = String(x || '').trim(); o.push(x); let y = x.replace(/(有限责任公司|股份有限公司|有限公司|集团|股份|公司)+$/, ''); if (y !== x && y.length >= 2) o.push(y); }); return o; };
  add(short(ml && ml.parties), '客户'); add(ml && ml.staff, '员工');
  return out.sort((a, b) => b[0].length - a[0].length);
}
const NUM_RE = /-?\d[\d,]*(?:\.\d+)?/g;
// 照出的单位（数后面紧跟，可隔空格）：吨、车、件、天、百分号、个、条、批、家、人、次、名、号、年、月、日、时、点、分钟、小时、周、季度、项、行、页、种、mm、毫米、米
const KEEP_AFTER = /^\s*(?:吨|车|件|天|%|％|个|条|批|家|人|次|名|号|年|月|日|时|点|分钟|小时|周|季度|项|行|页|种|mm|毫米|米(?!\d))/;
// 先护住日期、时刻、单号规格（字母或横杠连着的数）、行首序号，其余数一律打码
const PROTECT = /\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?|\d{1,2}[:：]\d{2}(?::\d{2})?|[A-Za-zΦφ][A-Za-z0-9]*[-_]?\d[\dA-Za-z\-_]*|(?:^|\n)\s*\d{1,2}[.、)）](?!\d)/g;
function digits(t) {
  const keep = [];
  t = t.replace(PROTECT, m => { keep.push(m); return '\u0000' + (keep.length - 1) + '\u0001'; });
  t = t.replace(/[¥￥]\s*/g, '');
  t = t.replace(NUM_RE, (m, off, all) => {
    if (all[off - 1] === '\u0000') return m;   // 占位号
    return KEEP_AFTER.test(all.slice(off + m.length, off + m.length + 4)) ? m : '××';
  });
  return t.replace(/\u0000(\d+)\u0001/g, (m, i) => keep[Number(i)]);
}
function text(s, ml) {
  let t = String(s == null ? '' : s);
  names(ml).forEach(([n, r]) => { t = t.replace(new RegExp(esc(n), 'g'), r); });
  return digits(t);
}
// 照出的列：吨数（不带元、价）、比率、日期、时刻、单号、规格、车号、品名、车数、件数、天数
const KEEP_COL = k => /率|%|％/.test(k) || (/吨/.test(k) && !/元|价|款|额/.test(k)) || /^(日期|时间|.*日期|单号|编号|.*单号|规格|品名|钢厂|车号|车数.*|件数.*|天数.*|状态|单位|岗位|客户|项目)$/.test(k);
function table(rows, ml) {
  if (!Array.isArray(rows)) return [];
  return rows.slice(0, 200).map(r => {
    if (!r || typeof r !== 'object') return typeof r === 'string' ? text(r, ml) : r;
    const o = {};
    Object.keys(r).forEach(k => {
      const v = r[k], k2 = text(k, ml);
      if (v === '' || v == null || v === '—' || typeof v === 'boolean') { o[k2] = v; return; }
      const pairKeep = k === '值' && typeof r['项目'] === 'string' && /吨|率|%|％/.test(r['项目']) && !/元|价|款|额/.test(r['项目']);   // 「项目／值」式表：项目是吨数、比率的才照出
      if (KEEP_COL(k) || pairKeep) o[k2] = typeof v === 'number' ? v : (pairKeep ? String(v).replace(/[^\d.,\-%％吨]/g, '') : text(typeof v === 'string' ? v : JSON.stringify(v), ml));
      else o[k2] = typeof v === 'number' ? '××' : text(typeof v === 'string' ? v : JSON.stringify(v), ml);
    });
    return o;
  });
}
module.exports = { text, table, names };
