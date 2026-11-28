// 问052：期望数由程序按用例资料重算，与手写期望对不上就报（接进各功能的 drift()）。
// 只读用例，不调模型。重算范围：营收、先进先出成本、毛利、毛利率、压库利息、采购价（指导价－103）、合计。
//   node lab/aieval/recompute.js [用例文件...]    不给文件就查 surfaces/profit_price 下全部 cases.*.json
'use strict';
const fs = require('fs');
const path = require('path');

const TOL = 0.0051;   // 元／吨：手写数据四舍五入到分
const num = v => typeof v === 'number' && isFinite(v);
const COST_KEYS = ['先进先出成本层元每吨', '吃到的成本层元每吨', '成本层元每吨', '采购价元每吨'];
const pick = (o, keys) => { for (const k of keys) if (num(o[k])) return [k, o[k]]; return null; };

// 资料里每个对象节点内部要自洽：返回 [{path, field, stated, want}]
function checkNode(o, p, out) {
  const bad = (field, stated, want, tol) => { if (Math.abs(stated - want) > (tol || TOL)) out.push({ path: p, field, stated, want: Math.round(want * 1e6) / 1e6 }); };
  const t = num(o['吨']) ? o['吨'] : null, price = num(o['售价元每吨']) ? o['售价元每吨'] : null;
  const c = pick(o, COST_KEYS);
  if (price !== null && c) {
    if (num(o['每吨毛利元'])) bad('每吨毛利元', o['每吨毛利元'], price - c[1]);
    if (t !== null && num(o['毛利元'])) bad('毛利元', o['毛利元'], t * (price - c[1]), 0.51);
  }
  if (t !== null && price !== null && num(o['金额元'])) bad('金额元', o['金额元'], t * price, 0.51);
  if (t !== null && num(o['每吨毛利元']) && num(o['毛利元']) && !(price !== null && c)) bad('毛利元', o['毛利元'], t * o['每吨毛利元'], 0.51);
  if (num(o['毛利元']) && num(o['营收元']) && o['营收元'] && num(o['毛利率百分比'])) bad('毛利率百分比', o['毛利率百分比'], o['毛利元'] / o['营收元'] * 100, 0.051);
  if (num(o['压库天数']) && num(o['压库利息每吨元'])) bad('压库利息每吨元', o['压库利息每吨元'], 0.45 * o['压库天数']);
  if (num(o['每吨毛利元']) && num(o['压库利息每吨元']) && num(o['扣息后每吨元'])) bad('扣息后每吨元', o['扣息后每吨元'], o['每吨毛利元'] - o['压库利息每吨元']);
  if (t !== null && num(o['扣息后每吨元']) && num(o['扣息后合计元'])) bad('扣息后合计元', o['扣息后合计元'], t * o['扣息后每吨元'], 0.51);
  if (num(o['指导价元每吨']) && num(o['采购价元每吨'])) bad('采购价元每吨', o['采购价元每吨'], o['指导价元每吨'] - 103);
  if (num(o['价差元每吨']) && num(o['运费元每吨']) && num(o['让价元每吨'])) bad('价差元每吨', o['价差元每吨'], o['运费元每吨'] + o['让价元每吨']);
  // 合计万元＝明细万元之和
  Object.keys(o).forEach(k => {
    if (Array.isArray(o[k]) && o[k].length && o[k].every(x => x && typeof x === 'object' && num(x['万元'])) && num(o['合计万元'])) {
      const s = o[k].reduce((a, x) => a + x['万元'], 0); bad('合计万元', o['合计万元'], s, 0.0051);
    }
  });
}
function walk(v, p, out) {
  if (Array.isArray(v)) v.forEach((x, i) => walk(x, p + '[' + i + ']', out));
  else if (v && typeof v === 'object') { checkNode(v, p, out); Object.keys(v).forEach(k => walk(v[k], p + '.' + k, out)); }
}
function leaves(v, out) {
  if (Array.isArray(v)) v.forEach(x => leaves(x, out));
  else if (v && typeof v === 'object') Object.keys(v).forEach(k => leaves(v[k], out));
  else if (num(v)) out.push(v);
  return out;
}
const parseNum = s => { const m = /^-?[\d,]+(?:\.\d+)?$/.exec(String(s).trim()); return m ? Number(String(s).replace(/,/g, '')) : null; };

// 手写 must 里的数必须能从资料（原值、万元换算、两数差、两数积）里对上，否则是手写错了
function checkExpect(c) {
  const out = [], data = c.input && c.input.data, e = c.expect || {};
  if (!data) return out;
  const L = leaves(data, []).concat(c.input.q ? (String(c.input.q).match(/\d+(?:\.\d+)?/g) || []).map(Number) : []);
  const set = new Set();
  const add = x => set.add(Math.round(x * 1000) / 1000);
  L.forEach(a => { add(a); add(a / 10000); add(a * 10000); add(Math.abs(a)); add(Math.round(a * 10) / 10); });   // 末项：百分比按站内一位小数展示（问053）
  L.forEach(a => L.forEach(b => { add(a + b); add(a - b); add(Math.abs(a - b)); if (Math.abs(a * b) < 1e9) add(a * b); if (b) add(a / b); }));
  const ms = [].concat(e.must || [], ...(e.mustAny || []).map(g => g.length === 1 ? g : []));
  ms.forEach(s => { const n = parseNum(s); if (n !== null && n >= 1 && !set.has(Math.round(n * 1000) / 1000) && !set.has(Math.round(n) )) out.push({ id: c.id, expect: s, why: '手写期望数在资料里（原值、万元换算、两数加减乘除）都对不上' }); });
  return out;
}
function checkCases(cases) {
  const rep = [];
  cases.forEach(c => {
    const o = []; if (c.input && c.input.data) walk(c.input.data, 'data', o);
    o.forEach(x => rep.push({ id: c.id, why: x.path + ' 的「' + x.field + '」写 ' + x.stated + '，重算应为 ' + x.want }));
    checkExpect(c).forEach(x => rep.push({ id: x.id, why: '期望「' + x.expect + '」' + x.why }));
  });
  return rep;
}
function loadDir(dir) {
  const all = [];
  fs.readdirSync(dir).filter(f => /^cases\..*\.json$/.test(f)).forEach(f => { try { JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).forEach(c => all.push(Object.assign({ file: f }, c))); } catch (e) { /* 坏文件由 lint 报 */ } });
  return all;
}
// 给各功能 drift() 用：返回 [{name, ok, why}]
function drift(dir) {
  const rep = checkCases(loadDir(dir));
  return [{ name: '问052 期望数程序重算', ok: rep.length === 0, why: rep.map(x => x.id + '：' + x.why).join('；') }];
}
module.exports = { checkCases, checkExpect, drift, loadDir };

if (require.main === module) {
  const files = process.argv.slice(2);
  const cases = files.length ? [].concat(...files.map(f => JSON.parse(fs.readFileSync(f, 'utf8')))) : loadDir(path.join(__dirname, 'surfaces', 'profit_price'));
  const rep = checkCases(cases);
  rep.forEach(x => console.log(x.id + '：' + x.why));
  console.log('重算核对：' + cases.length + ' 题，' + (rep.length ? rep.length + ' 处对不上' : '全部对得上'));
  process.exit(rep.length ? 1 : 0);
}
