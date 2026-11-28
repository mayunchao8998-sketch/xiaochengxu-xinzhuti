// -*- coding: utf-8 -*-
// 问1063～1066：行情分析块（价格页）。只读云函数 marketBrief 的 read；一切数字只照字段读：
//   layers[{n,name,head,cells[{k,v,u}]}]、series[{name,u,points[{d,v}]}]、view.mid／delta／conf。
// 缺字段的那格或那条线整个不画，不补 0，不从 body、claims 的文字里解析数；v 是 0 就显示 0。
// 同 expert.js：读不到、没有稿子＝整块不出，价格页退回原来的两块。
'use strict';
const NUMS = '一二三四五六七八九十';
const isNum = x => typeof x === 'number' && isFinite(x);
const MINUS = '−';

function b64(str) {   // SVG 转数据地址：只含 ASCII，不需要 UTF-8 展开
  const T = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let o = '';
  for (let i = 0; i < str.length; i += 3) {
    const a = str.charCodeAt(i), b = str.charCodeAt(i + 1), c = str.charCodeAt(i + 2), n = (a << 16) | ((b || 0) << 8) | (c || 0);
    o += T[(n >> 18) & 63] + T[(n >> 12) & 63] + (i + 1 < str.length ? T[(n >> 6) & 63] : '=') + (i + 2 < str.length ? T[n & 63] : '=');
  }
  return o;
}
function group(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
// 数的显示：整数加千分位；有小数的保留它自己的小数（最多 3 位）；signed 时正数补 +，负数用真减号。0 就是 0。
// 千分位只给 1 万以上的数（1379.82、3185 不加，1,067,259 加）；dec＝至少保留几位小数（同层涨跌格小数位对齐用）
function decOf(v) { const m = /\.(\d+)$/.exec(String(Number(Math.abs(v).toFixed(3)))); return m ? m[1].length : 0; }
function fmt(v, signed, per, dec) {
  if (!isNum(v)) return '';
  const a = Math.abs(v), s = a % 1 === 0 && !dec ? String(a) : (dec && decOf(v) < dec ? a.toFixed(dec) : String(Number(a.toFixed(3))));
  const parts = s.split('.'), body = (per || a < 10000 ? parts[0] : group(parts[0])) + (parts[1] ? '.' + parts[1] : '');
  if (v < 0) return MINUS + body;
  return (signed && v > 0 ? '+' : '') + body;
}
const SIGNED_RE = /涨跌|较|比|差|增减|变化/;
function cellView(c, dec) {   // {k,v,u} → 数格：标签在上（单位写进标签）、数字在下；v 不是数的整格不出；涨跌格的小数位按同层最多的一位对齐（+42.5、+53.0）
  if (!c || !isNum(c.v)) return null;
  const k = String(c.k || ''), u = String(c.u || ''), sg = SIGNED_RE.test(k);
  return { k: k + (u ? '（' + u + '）' : ''), v: fmt(c.v, sg, u === '元/吨', sg ? dec : 0) };
}
// 可能性：只看 view.conf 这个数，标签「可能性（%）」、数字原样（60），不再写成「五成五」
function confView(x) {
  if (!isNum(x)) return null;
  return { k: '可能性（%）', v: fmt(x, false, true) };
}
function mdOf(d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? String(d).slice(5) : ''; }
const WK = ['日', '一', '二', '三', '四', '五', '六'];
function dayText(d) {
  const m = mdOf(d); if (!m) return '';
  const t = new Date(d + 'T00:00:00Z'); return m + (isNaN(t.getTime()) ? '' : ' 周' + WK[t.getUTCDay()]);
}
function claimView(c) {
  if (!c || !c.id) return null;
  const srcs = (Array.isArray(c.sources) ? c.sources : []).map(s => ({
    self: s.type === 'self', site: s.type === 'self' ? '我们自己的推算' : (s.site || ''), title: s.title || '', at: s.publishedAt || '', url: s.url || '', caliber: s.caliber || ''
  }));
  return { id: c.id, text: c.text || '', why: c.why || '', srcs: srcs };
}

// 走势线：series[0] 的点（只用 v 是数的点，两点以上才画）＋ view.mid 有数时再画一段虚线到「下周最可能」
// view.range 是「低～高」两个数的字段（如 2965～3015）；读不出两个数就不画扇形
function rangeOf(r) {
  const m = /^\s*(\d+(?:\.\d+)?)\s*[～~\-–—至到]\s*(\d+(?:\.\d+)?)\s*$/.exec(typeof r === 'string' ? r : '');
  if (!m) return null; const a = Number(m[1]), b = Number(m[2]); return a <= b ? [a, b] : [b, a];
}
function chartOf(series, mid, range) {
  const S = (Array.isArray(series) ? series : []).filter(s => s && Array.isArray(s.points)).map(s => ({ name: s.name, pts: s.points.filter(p => p && isNum(p.v)) })).filter(s => s.pts.length >= 2);
  if (!S.length) return null;
  const s = S[0], rg = isNum(mid) ? rangeOf(range) : null, vals = s.pts.map(p => p.v).concat(isNum(mid) ? [mid] : []).concat(rg ? [rg[0], rg[1]] : []);
  const lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), span = hi - lo || 1;
  const n = s.pts.length + (isNum(mid) ? 1 : 0), W = 300, H = 96, X0 = 10, X1 = isNum(mid) ? 260 : 290;
  const xy = (i, v) => [Math.round((X0 + (X1 - X0) * (n === 1 ? 0 : i / (n - 1))) * 10) / 10, Math.round((84 - 72 * ((v - lo) / span)) * 10) / 10];
  const P = s.pts.map((p, i) => xy(i, p.v));
  let g = '<polyline points="' + P.map(p => p.join(',')).join(' ') + '" fill="none" stroke="#4A4F4E" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
  P.forEach((p, i) => { g += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i === P.length - 1 ? 4 : 3) + '" fill="#4A4F4E"/>'; });
  if (isNum(mid)) {
    const q = xy(n - 1, mid), l = P[P.length - 1], fc = mid < s.pts[s.pts.length - 1].v ? '#218358' : (mid > s.pts[s.pts.length - 1].v ? '#CE2C31' : '#4A4F4E');   // 预测段颜色只比 mid 与最后一个点的大小（都是字段）
    if (rg) { const yl = xy(n - 1, rg[0])[1], yh = xy(n - 1, rg[1])[1]; g = '<polygon points="' + l[0] + ',' + l[1] + ' ' + q[0] + ',' + yh + ' ' + q[0] + ',' + yl + '" fill="' + fc + '" fill-opacity=".22"/>' + g; }   // 扇形：last 点到下周 [低,高] 区间，淡色、画在线下面
    g += '<line x1="' + l[0] + '" y1="' + l[1] + '" x2="' + q[0] + '" y2="' + q[1] + '" stroke="' + fc + '" stroke-width="1.5" stroke-dasharray="3 3"/><circle cx="' + q[0] + '" cy="' + q[1] + '" r="3.5" fill="none" stroke="' + fc + '" stroke-width="1.5"/>';
  }
  // 下面一排标注：首、末、（有预测时）下周最可能；中间最多再取 1 个，全部来自 series 的点
  const idx = s.pts.length > 3 ? [0, Math.floor((s.pts.length - 1) / 2), s.pts.length - 1] : s.pts.map((_, i) => i);
  const u = String(s.u || ''), per = u === '元/吨';
  const pts = idx.map(i => ({ k: mdOf(s.pts[i].d), v: fmt(s.pts[i].v, false, per) }));
  if (isNum(mid)) pts.push({ k: '下周最可能', v: fmt(mid, false, true) });
  return { src: 'data:image/svg+xml;base64,' + b64('<svg xmlns="http://www.w3.org/2000/svg" width="' + W * 2 + '" height="' + H * 2 + '" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none">' + g + '</svg>'), name: s.name || '', u: u, pts: pts };
}

function layerCells(cs) {
  cs = Array.isArray(cs) ? cs : []; let dec = 0;
  cs.forEach(c => { if (c && isNum(c.v) && SIGNED_RE.test(String(c.k || ''))) dec = Math.max(dec, decOf(c.v)); });
  return cs.map(c => cellView(c, dec)).filter(Boolean);
}
// 标题里的方向词染色：只看 view.dir（涨红、跌绿，持平／不明不染）；在标题里找「方向字（前带小／大／微／略／稍）」那一段，找不到就整句不染
function dirMatch(t, dir) { return (dir === '涨' || dir === '跌') ? new RegExp('(小|大|微|略|稍)?' + dir).exec(String(t || '')) : null; }
function conclParts(t, dir) {
  t = String(t || ''); const cls = dir === '跌' ? 'dn' : (dir === '涨' ? 'up' : '');
  if (!cls) return [{ t: t, c: '' }];
  const m = dirMatch(t, dir);
  if (!m) return [{ t: t, c: '' }];
  return [{ t: t.slice(0, m.index), c: '' }, { t: m[0], c: cls }, { t: t.slice(m.index + m[0].length), c: '' }].filter(x => x.t);
}
// 问1138／1139：热点、政策新闻 → 页面行（来源＝钢厂／发文单位；要点；站点＋日期；原文链接）。字段缺就空，不编；没有标题的条目丢掉
function newsMd(t) { const s = String(t == null ? '' : t); return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(5, 10) : ''; }
function newsView(rows) {
  return (Array.isArray(rows) ? rows : []).filter(r => r && r.title).map((r, k) => ({
    k: k, src: r.mill ? String(r.mill) : '', no: r.docNo ? String(r.docNo) : '', title: String(r.title), gist: r.summary ? String(r.summary) : '',
    md: newsMd(r.pubAt), meta: [r.source, newsMd(r.pubAt)].filter(Boolean).join('　'), url: r.url ? String(r.url) : '', oa: /^https:\/\/mp\.weixin\.qq\.com\//.test(String(r.url || '')),
    img: /^https:\/\//.test(String(r.img || '')) ? String(r.img) : ''   // 问1253：只认真图地址；空＝不出图区
  }));
}
// brief（read 返回的那份）→ 页面用的数据；没有稿子（null、没标题）返回 null
function build(b) {
  if (!b || typeof b !== 'object' || !b.title) return null;
  const v = b.view && typeof b.view === 'object' ? b.view : {};
  const cells = [];
  if (typeof v.range === 'string' && v.range) cells.push({ k: '预计区间（元/吨）', v: v.range });
  if (isNum(v.mid)) cells.push({ k: '最可能（元/吨）', v: fmt(v.mid, false, true), cls: 'big' });
  if (isNum(v.delta)) cells.push({ k: '比现在（元/吨）', v: fmt(v.delta, true, true), cls: v.delta < 0 ? 'dn' : (v.delta > 0 ? 'up' : '') });   // 涨跌色只看 delta 的正负这个字段
  const cf = confView(v.conf); if (cf) cells.push(cf);
  const layers = (Array.isArray(b.layers) ? b.layers : []).filter(L => L && L.name).map((L, i) => ({
    i: i, no: NUMS.charAt(Number(L.n) - 1) || String(L.n || i + 1), name: L.name, head: L.head || '',
    cells: layerCells(L.cells), refs: Array.isArray(L.refs) ? L.refs : [],
    tone: L.tone === 'up' || L.tone === 'dn' ? L.tone : ''   // 问1139-01：层倾向（up 偏涨＝红、dn 偏跌＝绿）只照字段读，缺＝不着倾向色（用板块主色）
  }));
  const claims = {}; (Array.isArray(b.claims) ? b.claims : []).forEach(c => { const cv = claimView(c); if (cv) claims[cv.id] = cv; });
  // 层内说明句：layers[].refs（claims 的 id 数组）→ claims[id].text；refs 缺、空、指向不存在的 id 就不出，不编；每句带来源和「为什么」（点开）
  layers.forEach(L => { L.say = L.refs.map(id => claims[id]).filter(Boolean).map(c => Object.assign({}, c, { open: false })); });
  const refs = b.conclusion && Array.isArray(b.conclusion.refs) ? b.conclusion.refs : [];
  return {
    day: dayText(b.day), concl: b.title, sub: b.conclusion && typeof b.conclusion.text === 'string' ? b.conclusion.text : '', conclP: conclParts(b.title, v.dir), act: b.advice && b.advice.text ? b.advice.text : '',
    cells: cells, chart: chartOf(b.series, v.mid, v.range), layers: layers,
    say: refs.map(id => claims[id]).filter(Boolean), open: false, layerOpen: -1
  };
}

// 滚动条图标：16px 描边 chevron、12px 方向箭头（照问1077 预览的 SVG），转成数据地址给 <image> 用（不走 background，不动背景声明集合）
function tkIcons() {
  const svg = (w, vb, path, col, sw) => 'data:image/svg+xml;base64,' + b64('<svg xmlns="http://www.w3.org/2000/svg" width="' + w * 2 + '" height="' + w * 2 + '" viewBox="0 0 ' + vb + ' ' + vb + '"><path d="' + path + '" fill="none" stroke="' + col + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"/></svg>');
  return {
    chev: svg(16, 20, 'M7 4l6 6-6 6', '#AB6400', 1.8),
    u: svg(12, 12, 'M6 10V2M2.5 5.5L6 2l3.5 3.5', '#CE2C31', 1.6),
    d: svg(12, 12, 'M6 2v8M2.5 6.5L6 10l3.5-3.5', '#218358', 1.6),
    f: svg(12, 12, 'M2 6h8M6.5 2.5L10 6l-3.5 3.5', '#7A7F7E', 1.6)
  };
}
// 问1067／1070：看板滚动条。第一条「观点」＝view.range（缺就用 view.mid）＋比现在（view.delta），其后每层一条：标签＝layers[].name、句子＝layers[].head。
// 缺字段那一条不出，不编；ly＝点进价格页要定位的层序（观点是 -1）。
function tickOf(b) {
  if (!b || typeof b !== 'object' || !b.title) return [];
  const v = b.view && typeof b.view === 'object' ? b.view : {}, out = [];
  // 观点条：「下周可能{方向}，最可能 {mid}」；方向只看 view.dir（涨／跌／持平，不明不写）；mid 缺就退用 view.range（预计 …）；两个都缺这条不出。箭头也只看 view.dir
  const dirOk = v.dir === '涨' || v.dir === '跌' || v.dir === '持平', ar = v.dir === '涨' ? 'u' : (v.dir === '跌' ? 'd' : (v.dir === '持平' ? 'f' : ''));
  const at = isNum(v.mid) ? '最可能 ' + fmt(v.mid, false, true) : (typeof v.range === 'string' && v.range ? '预计 ' + v.range : '');
  if (at) out.push({ tg: '观点', tx: (dirOk ? '下周可能' + ((dirMatch(b.title, v.dir) || [v.dir])[0]) + '，' : '') + at, ly: -1, ar: ar });
  (Array.isArray(b.layers) ? b.layers : []).forEach((L, i) => { if (L && L.name && L.head) out.push({ tg: String(L.name), tx: String(L.head), ly: i }); });
  return out;
}
// 问1131／1133（看板滚动条预览 q1131__看板-滚动条-改前改后）：分析各层之后接热点、政策帧，句子＝来源（钢厂／发文单位）＋全角空格＋标题；没有标题的不出；ly 取负数（热点 -100 起、政策 -200 起，wx:key 不重），点进价格页顶上不展开层
// 问1253：新闻帧带 nw（点开半屏大卡片用）、ni（在同类里的序）；观点、分析层帧没有 nw，仍进价格页
function newsTick(rows, tg) { const b = tg === '政策' ? -200 : -100, v = newsView(rows).map(n => Object.assign({ cat: tg }, n)); return v.map((n, i) => ({ tg: tg, tx: (n.src ? n.src + '　' : '') + n.title, ly: b - i, nw: n, ni: i })); }
function loadTick() {   // 读不到、没有稿子＝[]（整行不出）
  return new Promise(resolve => {
    try {
      wx.cloud.callFunction({ name: 'marketBrief', data: { action: 'read' } })
        .then(r => { const x = r && r.result; resolve(x && x.ok ? (x.brief ? tickOf(x.brief) : []).concat(newsTick(x.news, '热点'), newsTick(x.policy, '政策')) : []); })
        .catch(() => resolve([]));
    } catch (e) { resolve([]); }
  });
}
function load() {   // 云函数不可用、无权限、没有稿子：一律返回 null（整块不出），不弹错
  return new Promise(resolve => {
    try {
      wx.cloud.callFunction({ name: 'marketBrief', data: { action: 'read' } })
        .then(r => { const x = r && r.result; let mb = x && x.ok && x.brief ? build(x.brief) : null; const hot = newsView(x && x.news), pol = newsView(x && x.policy);
          if (mb) { mb.hot = hot; mb.pol = pol; } else if (x && x.ok && (hot.length || pol.length)) { mb = { noBrief: true, layers: [], hot, pol }; }   // 问1139-02：没有行情分析稿也照常出热点／政策（没条目整块不出照旧）
          resolve(mb); })
        .catch(() => resolve(null));
    } catch (e) { resolve(null); }
  });
}
module.exports = { build, newsView, newsTick, load, tickOf, loadTick, tkIcons, fmt, cellView, chartOf, dayText };
