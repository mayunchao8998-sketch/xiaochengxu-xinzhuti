// 2026-10-19 问088 GH 组回答卡：工具结果里带 result.c88（程序算好的数），这里汇总成一份交给前端，前端只排版。
//   L414 lvl：价格来源级别——钢厂指导价 > 协会或交易所 > 媒体转载，高级排前；
//   L421 pair：对账差异成对引原文——左发票一行、右发货表一行，再给差（吨）、差（元）；
//   L426 hit：预警的历史命中——样本达标才给提前／晚／漏／误报，不达标只给样本数和达标线。
//   被拒（denied）、出错的工具结果一律不收。
'use strict';

// ---------- L414 来源级别 ----------
const LEVELS = {
  mill: { n: '钢厂指导价', cls: 'cer', r: 1 },
  assoc: { n: '协会或交易所', cls: 'blu', r: 2 },
  media: { n: '媒体转载', cls: 'gry', r: 3 }
};
// 外网来源的级别由配置定（环境变量 MARKET_SRC_LEVELS，形如「assoc=a.cn,b.cn」，只认 ASCII 域名）；
//   没登记的一律按最低一级「媒体转载」——宁低不高，分级要业务认可后再往上登记。
//   外网抓的只能登记到「协会或交易所」：「钢厂指导价」只给我方 prices 里的建龙指导价，外网参考价不许冒充指导价。
function hostLevel(host, raw) {
  const h = String(host || '').toLowerCase();
  if (!h) return 'media';
  const s = String(raw === undefined ? (process.env.MARKET_SRC_LEVELS || '') : raw);
  let hit = 'media', best = 9;
  s.split(';').forEach(seg => {
    const m = /^\s*(assoc|media)\s*=\s*(.+)$/.exec(seg);
    if (!m) return;
    m[2].split(/[\s,]+/).filter(Boolean).forEach(w => {
      const d = w.toLowerCase();
      if (!/^[\x21-\x7e]+$/.test(d)) return;
      if ((h === d || h.slice(-(d.length + 1)) === '.' + d) && LEVELS[m[1]].r < best) { best = LEVELS[m[1]].r; hit = m[1]; }
    });
  });
  return hit;
}
function money2(n) { return (Math.round(Number(n) * 100) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function lvlRow(key, src, price, at) {
  const L = LEVELS[key] || LEVELS.media;
  return { key: LEVELS[key] ? key : 'media', lvl: L.n, cls: L.cls, r: L.r, src: String(src || ''), price: money2(price), p: Number(price), at: String(at || '') };
}
function sortLvl(rows) {
  return rows.slice().sort((a, b) => a.r - b.r || b.p - a.p || a.src.localeCompare(b.src));
}

function bjMd(ms) { return ms ? new Date(ms + 8 * 3600000).toISOString().slice(5, 16).replace('T', ' ') : ''; }
// 指导价（prices 里建龙每日报价 mill）的来源行：取价时间＝那一期录入时刻；同 millOf 的选期口径（不晚于今天、最新一期）
function guideLvl(ps, spec, today, mill) {
  if (!(Number(mill) > 0)) return null;
  const P = require('./price.js');
  const dia = P.diaOf(spec), cat = P.catOf(spec), d = P.toPriceCeiling(String(today || ''));
  let ct = 0, pd = '';
  (ps || []).forEach(p => {
    if (Number(p.diameter) !== dia || String(p.category || '') !== cat || Number(p.mill || 0) !== Number(mill)) return;
    const x = String(p.date || ''); if (!x || x > d || P.isWeekendYMD(x)) return;
    const t = p.createTime ? new Date(p.createTime).getTime() : 0;
    if (x > pd || (x === pd && t > ct)) { pd = x; ct = isNaN(t) ? 0 : t; }
  });
  return { spec: spec, rows: [lvlRow('mill', '建龙钢铁', mill, ct ? bjMd(ct) : pd.slice(5))] };
}
// 外网参考行情的来源行（market_quotes：source 只存域名，级别按 hostLevel）
function marketLvl(rows, spec) {
  const rs = (rows || []).filter(x => x && Number(x.price) > 0);
  if (!spec || !rs.length) return null;
  return { spec: spec, rows: rs.map(x => lvlRow(hostLevel(x.source), x.source, x.price, bjMd(Number(x.fetchedAt || 0)))) };
}

// ---------- 汇总 ----------
function collect(outs) {
  const ok = (outs || []).filter(o => o && !o.denied && o.result && !o.result.error && !o.result.refused && o.result.c88);
  if (!ok.length) return undefined;
  const res = {};
  const lv = ok.map(o => o.result.c88.lvl).filter(x => x && Array.isArray(x.rows) && x.rows.length);
  if (lv.length) {
    const ns = require('./specs.js').normSpec, spec = lv[0].spec;   // 同一规格才合并（规格写法不同先归一）
    const rows = [].concat.apply([], lv.filter(x => ns(x.spec) === ns(spec)).map(x => x.rows));
    const seen = {};
    const uniq = rows.filter(r => { const k = r.key + '|' + r.src + '|' + r.price; if (seen[k]) return false; seen[k] = 1; return true; });
    res.lvl = { spec: spec, rows: sortLvl(uniq).slice(0, 8).map(r => ({ lvl: r.lvl, cls: r.cls, src: r.src, price: r.price, at: r.at })) };
  }
  const pr = ok.map(o => o.result.c88.pair).filter(x => x && x.l && x.r).pop();
  if (pr) res.pair = pr;
  const ht = ok.map(o => o.result.c88.hit).filter(x => x && typeof x.n === 'number').pop();
  if (ht) res.hit = ht;
  return Object.keys(res).length ? res : undefined;
}

module.exports = { LEVELS, hostLevel, lvlRow, sortLvl, guideLvl, marketLvl, collect, money2, bjMd };
