'use strict';
// 价格走势预判卡的排版（问090），问092-21 从 utils/ai.js 原样搬来：只有 pages/prices 在用，放进分包省主包体积。函数体逐字未改。
const { fmt, fmtS, money } = require('../../utils/ai.js');
// 小图标：SVG 转数据地址（小程序没有内联 svg），颜色写死进去
function b64(str) {
  const T = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let o = '';
  const u = [];   // 先转 UTF-8 字节（成本线标签有汉字）
  for (let k = 0; k < str.length; k++) {
    let c = str.charCodeAt(k);
    if (c < 128) u.push(c); else if (c < 2048) u.push(192 | (c >> 6), 128 | (c & 63)); else u.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63));
  }
  for (let i = 0; i < u.length; i += 3) { const a = u[i], b = u[i + 1], c = u[i + 2], n = (a << 16) | ((b || 0) << 8) | (c || 0); o += T[(n >> 18) & 63] + T[(n >> 12) & 63] + (i + 1 < u.length ? T[(n >> 6) & 63] : '=') + (i + 2 < u.length ? T[n & 63] : '='); }
  return o;
}
function icon(inner, color, sw) { return 'data:image/svg+xml;base64,' + b64('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="' + (sw || 1.9) + '" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>'); }
const BOX = '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/>';
const SPARK = '<path d="M12 3l2 5.5L19.5 10 14 12l-2 5.5L10 12 4.5 10 10 8.5z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>';
const ICONS = {
  restock: icon(BOX + '<path d="M12 9v6M9 12h6"/>', '#1f5a5c'), cut: icon(BOX + '<path d="M9 12h6"/>', '#7A5A1E'),
  watch: icon('<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/>', '#4A4741'),
  chev: icon('<path d="M9 5l7 7-7 7"/>', '#8C867C', 1.8), close: icon('<path d="M6 6l12 12M18 6L6 18"/>', '#43464A', 1.8),
  up: icon('<path d="M7 17L17 7M9 7h8v8"/>', '#2A251C', 2), dn: icon('<path d="M7 7l10 10M17 9v8H9"/>', '#2A251C', 2), flat: icon('<path d="M5 12h14M13 6l6 6-6 6"/>', '#2A251C', 2),
  spark: icon(SPARK, '#1f5a5c'), sparkSm: icon(SPARK, '#1f5a5c'), thin: icon(SPARK, '#7A5A1E')
};
const ACT = { restock: { txt: '补货', cls: 'c', ic: ICONS.restock }, cut: { txt: '控量', cls: 'w', ic: ICONS.cut }, watch: { txt: '观望', cls: 'n', ic: ICONS.watch } };
const BAR_W = 622;   // 区间条、折线图内宽（rpx）：页边 32 ＋ 卡内边 32 各两侧
// 半屏折线（SVG 数据地址）：近 20 期挂牌价＋往后 h 期扇形；坐标同定稿预览 622×344
function chartSvg(it, cost, o) {
  const v = it.ser20 || [], n = v.length; if (n < 2) return '';
  const h = it.horizon || 5, W = BAR_W, H = 344, X1 = W - 164, ST = 28, top = 24, bot = 296;
  const lo = Math.min.apply(null, [it.low].concat(v, cost ? [cost] : [])), hi = Math.max.apply(null, [it.high].concat(v, cost ? [cost] : [])), sp = (hi - lo) || 1;
  const y = q => (bot - (q - lo) / sp * (bot - top)).toFixed(1), px = i => (i * X1 / (n - 1)).toFixed(1);
  const line = v.map((q, i) => px(i) + ',' + y(q)).join(' ');
  if (o) o.pt = { x: X1, y: y(it.last), txt: String(it.lastDate || '').slice(5).replace('-', '–') + ' ' + fmt(it.last, 2) + ' 元/吨' };
  const mid = (it.low + it.high) / 2, half = (it.high - it.low) / 2, up = [], dn = [];
  for (let j = 1; j <= h; j++) { const m = it.last + (mid - it.last) * j / h, hf = half * Math.sqrt(j / h), xx = (X1 + ST * j).toFixed(1); up.push(xx + ',' + y(m + hf)); dn.unshift(xx + ',' + y(m - hf)); }
  const fan = X1 + ',' + y(it.last) + ' ' + up.join(' ') + ' ' + dn.join(' ') + ' ' + X1 + ',' + y(it.last);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '"><defs><linearGradient id="f" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#4C9EA2" stop-opacity=".40"/><stop offset="1" stop-color="#4C9EA2" stop-opacity=".12"/></linearGradient></defs>'
    + '<line x1="0" x2="' + X1 + '" y1="' + y(Math.max.apply(null, v)) + '" y2="' + y(Math.max.apply(null, v)) + '" stroke="#B9B3A8" stroke-width="2" stroke-dasharray="8 8"/>'
    + '<line x1="0" x2="' + X1 + '" y1="' + y(Math.min.apply(null, v)) + '" y2="' + y(Math.min.apply(null, v)) + '" stroke="#B9B3A8" stroke-width="2" stroke-dasharray="8 8"/>'
    + (cost ? '<line x1="0" x2="' + (X1 + ST * h) + '" y1="' + y(cost) + '" y2="' + y(cost) + '" stroke="#8C6A3A" stroke-width="3"/><text x="' + (X1 + ST * h) + '" y="' + (Number(y(cost)) - 10).toFixed(1) + '" font-size="24" fill="#8C6A3A" text-anchor="end">成本线 ' + fmt(cost, 2) + '</text>' : '')
    + '<polygon points="' + fan + '" fill="url(#f)" stroke="rgba(66,146,150,.55)" stroke-width="2"/>'
    + '<polyline points="' + line + '" fill="none" stroke="#2A251C" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>'
    + '<circle cx="' + X1 + '" cy="' + y(it.last) + '" r="9" fill="#2A251C" stroke="#fff" stroke-width="4"/>' // PURE-OK 定稿预览图 090-2 落点描边就是白，照图
    + '<text x="' + W + '" y="' + (Number(y(it.high)) - 10).toFixed(1) + '" font-size="22" font-weight="700" fill="#2A251C" text-anchor="end">' + fmt(it.high, 2) + '</text>'
    + '<text x="' + W + '" y="' + (Number(y(it.low)) + 30).toFixed(1) + '" font-size="22" font-weight="700" fill="#2A251C" text-anchor="end">' + fmt(it.low, 2) + '</text>'
    + '<text x="0" y="336" font-size="22" fill="#766F65">' + String(it.d0 || '').slice(5) + '</text><text x="' + X1 + '" y="336" font-size="22" fill="#766F65" text-anchor="end">' + String(it.lastDate || '').slice(5) + '</text></svg>';
  return 'data:image/svg+xml;base64,' + b64(svg);
}
// 主卡迷你走势（预览 176×60，rpx 里放大一倍）：近 20 期线＋往后 h 期扇形＋区间两端价；两端价标签围着扇形末端居中、相距 14
function sparkSvg(it, o) {
  const v = it.ser20 || [], n = v.length; if (n < 2) return '';
  const h = it.horizon || 5, X1 = 84, ST = 6.4, top = 10, bot = 52;
  const lo = Math.min(it.low, Math.min.apply(null, v)), hi = Math.max(it.high, Math.max.apply(null, v)), sp = (hi - lo) || 1;
  const y = q => (bot - (q - lo) / sp * (bot - top)), f = q => q.toFixed(1);
  const mid = (it.low + it.high) / 2, half = (it.high - it.low) / 2, up = [], dn = [];
  for (let j = 1; j <= h; j++) { const m = it.last + (mid - it.last) * j / h, hf = half * Math.sqrt(j / h), xx = f(X1 + ST * j); up.push(xx + ',' + f(y(m + hf))); dn.unshift(xx + ',' + f(y(m - hf))); }
  const fan = X1 + ',' + f(y(it.last)) + ' ' + up.join(' ') + ' ' + dn.join(' ');
  const line = v.map((q, i) => f(i * X1 / (n - 1)) + ',' + f(y(q))).join(' ');
  if (o) o.pt = { x: X1 * 2, y: Math.round(y(it.last) * 20) / 10, txt: String(it.lastDate || '').slice(5).replace('-', '–') + ' ' + fmt(it.last, 2) + ' 元/吨' };
  const tx = (y(it.high) + y(it.low)) / 2 - 3;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="352" height="120" viewBox="0 0 176 60"><defs><linearGradient id="f" x1="0" x2="1"><stop offset="0" stop-color="#4C9EA2" stop-opacity=".42"/><stop offset="1" stop-color="#4C9EA2" stop-opacity=".12"/></linearGradient></defs>'
    + '<polygon points="' + fan + '" fill="url(#f)" stroke="rgba(66,146,150,.55)" stroke-width="1"/>'
    + '<polyline points="' + line + '" fill="none" stroke="#2A251C" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>'
    + '<circle cx="' + X1 + '" cy="' + f(y(it.last)) + '" r="4" fill="#2A251C" stroke="#fff" stroke-width="2"/>'   // PURE-OK 定稿预览图 问144-01 落点描边就是白，照图
    + '<text x="120" y="' + f(tx) + '" font-size="12" font-weight="700" fill="#2A251C">' + fmt(it.high, 2) + '</text><text x="120" y="' + f(tx + 14) + '" font-size="12" font-weight="700" fill="#2A251C">' + fmt(it.low, 2) + '</text></svg>';
  return 'data:image/svg+xml;base64,' + b64(svg);
}
// 理由句：只许出现半屏上有的数（和服务端同口径再校一遍）；不合格返回空
function reasonOk(text, it) {
  const raw = String(text || '').trim(), t = raw.replace(/\s+/g, ' ');
  if (!t || t.length > 120 || /[%％]/.test(t) || /[\r\n]/.test(raw)) return '';
  const ok = [it.last, it.low, it.high, it.chg5, it.chg20, it.max20, it.min20, it.tons, it.weeks, it.hit20, it.hitN, it.horizon, 5, 20, (String(it.spec || '').match(/(\d+)/) || [])[1], it.E, it.dhit, it.same5, it.nz5].filter(x => x !== null && x !== undefined && isFinite(Number(x))).map(x => Math.abs(Number(x)));
  const nums = t.match(/\d[\d,]*(?:\.\d+)?/g) || [];
  for (let i = 0; i < nums.length; i++) { const v = Number(nums[i].replace(/,/g, '')); if (!ok.some(x => Math.abs(x - v) < 0.0005)) return ''; }
  return t;
}
const catDia = it => { const m = String(it.spec || '').match(/(\d+)/); return (/盘螺/.test(it.spec) ? '盘螺' : (/高线|线材/.test(it.spec) ? '高线' : '螺纹钢')) + ' ' + (m ? m[1] : '') + ' mm'; };
const DIR_TXT = { up: '偏涨', dn: '偏跌', flat: '横盘' };
const CONF = { hi: { t: '高', n: 3 }, mid: { t: '中', n: 2 }, lo: { t: '低', n: 1 } };
// 红涨绿跌（同 app.wxss .dp-chg）：正数 pos 红、负数 neg 绿，0 不染
const sgn = v => (Number(v) > 0 ? 'pos' : (Number(v) < 0 ? 'neg' : ''));
const hasN = v => v !== null && v !== undefined && isFinite(Number(v));
// 一个规格（代表规格）的判断：新字段缺失时（老批次只有 trend）退回「横盘／低把握／—」，整卡不消失
function judge(rep) {
  const old = rep.dir === undefined;
  const dir = old ? (rep.trend === '偏涨' ? 'up' : (rep.trend === '偏跌' ? 'dn' : 'flat')) : rep.dir;
  const conf = CONF[rep.conf] || CONF.lo;
  const short = !(Number(rep.n) >= 21);
  const pos = !short && hasN(rep.max20) && Number(rep.max20) > Number(rep.min20) ? String(Math.round((rep.last - rep.min20) / (rep.max20 - rep.min20) * 100)) : '—';
  return { dir, dirTxt: DIR_TXT[dir], E: hasN(rep.E) ? fmtS(rep.E, 2) : '—', Ec: hasN(rep.E) ? sgn(rep.E) : '', conf, short, pos,
    dh: hasN(rep.dhit) && Number(rep.hitN) >= 5 ? rep.dhit + '/' + rep.hitN : '—' };
}
const cell = (k, u, v, cls) => ({ k, u, v, cls: cls || '' });
// card＝d.bandCard；canCost 以服务端是否下发 fifo／货值为准（没下发就不画）
function bandView(card) {
  if (!card || !Array.isArray(card.groups)) return null;
  const groups = card.groups.map(g => {
    const canCost = g.dlo !== undefined;
    const rep = (g.items || []).filter(x => x.spec === g.rep)[0] || null;
    const insuf = (g.items || []).filter(x => !x.enough).map(x => ({ spec: x.spec, name: catDia(x), cells: [cell('已有发布日', '（期）', String(x.n)), cell('出判断至少', '（期）', '3')] }));
    let j = null, sheet = null, main = null;
    if (rep) {
      j = judge(rep);
      const act = ACT[g.act] || ACT.watch, reason = reasonOk(rep.reason, rep);
      const imp = [cell('在库', '（吨）', fmt(g.tons, 3))];
      if (canCost) imp.push(cell('货值中位', '（万元）', fmtS(g.dmid, 3), sgn(g.dmid)), cell('货值下沿', '（万元）', fmtS(g.dlo, 3), sgn(g.dlo)), cell('货值上沿', '（万元）', fmtS(g.dhi, 3), sgn(g.dhi)));
      const sp = {}, cp = {};
      main = {
        dir: j.dir, dirTxt: j.dirTxt, dirIc: ICONS[j.dir], spark: sparkSvg(rep, sp), sp: sp.pt,
        judge: [cell('往后5期', '（元/吨）', j.E, j.Ec)],
        conf: j.conf, dh: j.dh,
        basis: [cell('近 5 期', '（元/吨）', fmtS(rep.chg5, 2), sgn(rep.chg5)), cell('近 20 期', '（元/吨）', j.short ? '—' : fmtS(rep.chg20, 2), j.short ? '' : sgn(rep.chg20)), cell('20 期位置', '（0 最低）', j.pos)],
        imp, weeks: g.weeks === null || g.weeks === undefined ? '—' : fmt(g.weeks, 1), act, reason
      };
      const mid = (rep.low + rep.high) / 2, cv = v => rep.tons * (v - rep.last) / 10000;
      const px = [{ k: '区间下沿', v: rep.low }, { k: '中位', v: mid }, { k: '区间上沿', v: rep.high }].map(o => ({ k: o.k, u: '（元/吨）', v: fmt(o.v, 2), k2: canCost ? '货值（万元）' : '', v2: canCost ? fmtS(cv(o.v), 3) : '', cls: canCost ? sgn(cv(o.v)) : '' }));
      const hits = (Array.isArray(rep.hits) ? rep.hits : []).map(x => !!x);
      sheet = {
        title: rep.label + ' mm', act, dir: j.dir, dirTxt: j.dirTxt, dirIc: ICONS[j.dir], E: j.E, Ec: j.Ec, conf: j.conf, canCost,
        chart: chartSvg(rep, canCost && Number(rep.fifo) > 0 ? Number(rep.fifo) : 0, cp), cp: cp.pt, reason, ask: rep.label + ' 的价格走势怎么看',
        px, hits, btTitle: '回测，近 ' + (hits.length || '—') + ' 个起点',
        cells: [cell('近5期平均变动', '（元/吨）', hasN(rep.drift) ? fmtS(rep.drift, 2) : '—', hasN(rep.drift) ? sgn(rep.drift) : ''), cell('预计变动', '（元/吨）', j.E, j.Ec), cell('把握', '（z值）', hasN(rep.z) ? fmt(rep.z, 2) : '—'),
          cell('近20期区间命中', '（次）', hasN(rep.hit20) ? rep.hit20 + '/' + rep.hitN : '—'), cell('方向命中', '（次）', j.dh), cell('同向期数', '（期）', hasN(rep.same5) && hasN(rep.nz5) ? rep.same5 + '/' + rep.nz5 : '—')]
      };
    }
    return { grp: g.grp, name: g.name, count: g.count + ' 个规格', hasRep: !!rep, main, sheet, insuf };
  });
  return { head: card.head || '', groups, ic: ICONS };
}
// 老接口留着：旧调用方传 bands 数组时的单行区间
function bandRows(bands) {
  return (bands || []).map(b => ({ spec: b.spec, range: money(b.low) + '–' + money(b.high), n: b.n }));
}

module.exports = { bandView, bandRows, reasonOk };
