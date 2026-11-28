// 每日指导价 · 报价（2026-09-23 待办 1.14，总表 D15，用户定）——看板报价块和客户「今日报价」共用这一份算法。
// ★ 与 cloudfunctions/api/dailyquote.js 逐字一致（preflight【十二】镜像闸），从这里复制过去；只 require 同目录的 holiday.js（两边都有）。
// 口径（D15）：看板只作参考、不做实际定价。
//   指导价 = 用户每天发的建龙价（mill）；自提价 = 建龙价 − 90（运费，DEFAULT_SELF_PICK_DEDUCT）+ 加价，**默认加价 15 元/吨**；
//   送货价 = 建龙价 + 加价 + 所选地区运费（utils/freight.js 带符号）＝ 自提价 + 90 + 运费。（09-29 审核记录：Φ12 建龙 3225 → 自提 3150、太原 3240、大同 3289）
//   加价领导、运维可调（用户 10-02），其余岗只读；调的人只在自己手机上算（不上服务端）；客户只拿服务端算好的自提价 / 送货价 / 涨跌，不下发建龙价和加价。
//   在库天数费不上看板（按规格、不按批次，算不了）。
// 日期：非工作日不单独出价（utils/price.js 同口径）——周末 / 节假日看的是前一个工作日的价，那不算「未更新」；
//   只有「今天是工作日、今天的价还没录」才算未更新（stale），显示最近一期。
const { isWorkday, prevWorkday } = require('./holiday.js');

const DEFAULT_ADD = 15;
const DEFAULT_SELF_PICK_DEDUCT = 90;   // 自提价比送货少的这笔运费（09-29 用户令），只在这一处
const CATS = ['螺纹钢', '高线', '盘螺'];

function ceilDay(d) { return isWorkday(d) === false ? prevWorkday(d) : d; }

// items：展开后的价目行 [{ date, category, diameter, mill, mirrorOf? }]（前端 expandPrices / 服务端同形）
// 返回 { date: 最近一期日期, want: 今天该有的那一期, stale, byKey: { '品类|直径': { mill, chg, date } } }
function latest(items, today) {
  const pk = {};
  (items || []).forEach(function (it) {
    if (!it || it.mirrorOf) return;                          // 周末镜像行（= 周五同值）不算一期
    const dt = String(it.date || '');
    const mill = Number(it.mill || 0);
    if (!dt || !(mill > 0)) return;
    if (isWorkday(dt) === false) return;                     // 非工作日录的价不认（price.js 硬规则）
    const key = String(it.category || '螺纹钢') + '|' + Number(it.diameter);
    if (!pk[key]) pk[key] = {};
    if (pk[key][dt] === undefined) pk[key][dt] = mill;
  });
  const want = ceilDay(String(today || ''));
  const byKey = {};
  let top = '';
  Object.keys(pk).forEach(function (key) {
    const ds = Object.keys(pk[key]).filter(function (d) { return !want || d <= want; }).sort();
    if (!ds.length) return;
    const d = ds[ds.length - 1];
    const prev = ds.length >= 2 ? pk[key][ds[ds.length - 2]] : null;
    byKey[key] = { mill: Math.round(pk[key][d]), chg: prev == null ? 0 : Math.round(pk[key][d] - prev), date: d };
    if (d > top) top = d;
  });
  return { date: top, want, stale: !!top && !!want && top < want, byKey };
}

// 某一品类的行：add(dia) 给这一规格的加价（没给按默认 15），freight 所选地区运费（元/吨，带符号）
// 未更新时涨跌不给（没有今天的价，就没有「较昨日」）
function rows(info, cat, add, freight) {
  const fr = Number(freight) || 0;
  const out = [];
  Object.keys((info && info.byKey) || {}).forEach(function (key) {
    const k = key.split('|');
    if (k[0] !== cat) return;
    const dia = Number(k[1]);
    const x = info.byKey[key];
    const a = typeof add === 'function' ? Number(add(dia)) : DEFAULT_ADD;
    const addV = isFinite(a) ? Math.round(a) : DEFAULT_ADD;
    out.push({ dia, mill: x.mill, add: addV, p1: x.mill - DEFAULT_SELF_PICK_DEDUCT + addV, p2: x.mill + addV + fr,
      chg: info.stale || x.date !== info.date ? 0 : x.chg });
  });
  return out.sort(function (a, b) { return a.dia - b.dia; });
}

// 客户注册地址 → 运费表里的地区（市 + 区县都对上才算；对不上回「客户自提」，由他自己改）
function regionOf(addr, table) {
  const s = String(addr || '');
  const t = table || [];
  for (let i = 0; i < t.length; i++) {
    const r = t[i];
    if (r.city && s.indexOf(r.city.replace(/市$/, '')) >= 0 && s.indexOf(String(r.region).replace(/(区|县|市)$/, '')) >= 0) return r.label;
  }
  if (/太原/.test(s)) return '太原市区';
  return '客户自提';
}
function freightOf(label, table) {
  const r = (table || []).filter(function (x) { return x.label === label; })[0];
  return r ? Number(r.v) || 0 : 0;
}

// 千分位整数；带符号（涨跌、加价用）
function money(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function signed(n) { const v = Math.round(Number(n) || 0); return (v > 0 ? '+' : (v < 0 ? '−' : '')) + money(Math.abs(v)); }

module.exports = { DEFAULT_ADD, DEFAULT_SELF_PICK_DEDUCT, CATS, latest, rows, regionOf, freightOf, money, signed };
