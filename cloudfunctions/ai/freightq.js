// 问197-9：「到某地运费多少」的程序直答（纯函数，不碰库，不进工具白名单）。
// 数据源：freight.js 的《运费调整表》建龙列（元/吨，带符号）；太原／自提为 0。
// 口径：运费只对送货／直发有意义；同名地区（多个市都有「城区」）运费不一致时不猜，返回 ambiguous。
// 接入 toolsel/route 归 A1，本文件只给出 ask(q) → { ok, rows, text }。
'use strict';
const FREIGHT = require('./freight.js').FREIGHT;

function hits(q) {
  const s = String(q == null ? '' : q);
  return FREIGHT.filter(f => (f.region && f.region.length >= 2 && s.indexOf(f.region) >= 0) || (f.label && s.indexOf(f.label) >= 0));
}

function ask(q) {
  const s = String(q == null ? '' : q);
  if (!/运费|送到|运到|拉到/.test(s)) return { ok: false, why: 'not-freight' };
  // 问1081-24：没说「运费」、问的是保本／盈亏／报价这类带地区的价（「送到应县保本价」），要的是保本价不是运费表——交模型选 getBreakeven，运费由工具自己带
  if (!/运费/.test(s) && /保本|盈亏|赚|亏|利润|毛利|成本价|报价/.test(s)) return { ok: false, why: 'not-freight' };
  let hs = hits(s);
  // 标签更长的优先（「大同市 城区」盖过「城区」）
  const byLabel = hs.filter(f => f.label && s.indexOf(f.label) >= 0);
  if (byLabel.length) hs = byLabel;
  if (!hs.length) {
    // 问599：只说了市（「到大同」「送到忻州」）——按市取全部区县，同价的并成一行
    const cs = FREIGHT.filter(f => f.city && f.city.replace(/市$/, '').length >= 2 && s.indexOf(f.city.replace(/市$/, '')) >= 0);
    if (!cs.length) return { ok: false, why: 'no-region' };
    const g = {}; cs.forEach(f => { (g[f.v] = g[f.v] || []).push(f.label); });
    const vs2 = Object.keys(g).map(Number).sort((x, y) => y - x);
    return { ok: true, rows: cs.map(f => ({ label: f.label, v: f.v })), text: vs2.map(v => '地区 ' + g[v].join('、') + '\n运费（元/吨） ' + v.toFixed(2)).join('\n') };
  }
  const vs = Array.from(new Set(hs.map(f => f.v)));
  if (hs.length > 1 && vs.length > 1) return { ok: false, why: 'ambiguous', labels: hs.map(f => f.label) };
  const rows = hs.map(f => ({ label: f.label, v: f.v }));
  const text = rows.slice(0, 6).map(r => '地区 ' + r.label + '\n运费（元/吨） ' + r.v.toFixed(2)).join('\n')
    + (rows.length > 6 ? '\n另有 ' + (rows.length - 6) + ' 个同价地区' : '');
  return { ok: true, rows: rows, text: text };
}

module.exports = { ask: ask };
