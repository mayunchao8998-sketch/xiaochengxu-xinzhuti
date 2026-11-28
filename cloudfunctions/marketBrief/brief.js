// -*- coding: utf-8 -*-
// 问1064：行情分析（由审核 Claude 每天写，混元不参与）。三个动作：
//   prep  ——给写作用的只读材料（只认无 OPENID 的后台调用：开发者工具 cli／tcb）
//   write ——写入当天一份（只认无 OPENID 的后台调用；按 day 覆盖，不新增条目）
//   read  ——小程序端读（客户、闻喜库拒；其余岗位同一份）
// 两条后台通道：①开发者工具 cli／tcb（无 OPENID，凭部署凭据，by='mac'）；②问1065 的 HTTP 入口（云端备份任务，by='cloud'）。
//   HTTP 只开 prep、write，read 一律拒；请求头 X-Ingest-Key 与环境变量 EXPERT_INGEST_KEY 比对（同 expertIngest 的写法）；钥匙值不经任何人的手、不进代码。
//   同一天两条路都可能写：同一来源重写自己那份覆盖（仍一条）；不同来源后到的不覆盖，只记一行日志（先到为准）。
// 库存口径复用 ai 的副本（runtime/，tools/build_marketbrief_runtime.py 生成）：自营 core.stockBySpec；集采、本部 consignrep.stock（闻喜库填完才算出库）。
'use strict';
const CORE = require('./runtime/core.js'), CON = require('./runtime/consignrep.js'), PRC = require('./runtime/price.js'), PB = require('./runtime/priceband.js');
const crypto = require('crypto');
const { bjDay } = require('./runtime/bjday.js');
const KPI = require('./runtime/kpi.js'), HOL = require('./runtime/holiday.js');
const { specKey } = require('./runtime/speckey.js');
const EC = require('./ensurecol.js');
const COLL = 'market_briefs', VIEWS = 'expert_views', DATA = 'market_data';
const DIRS = ['涨', '跌', '持平', '不明'];
const READ_ROLES = ['boss', 'admin', 'sales', 'purchase', 'keeper'];   // 客户 guest、闻喜库 wenxi 与一切不认识的岗位不给
const LIM = { title: 40, bodyMin: 20, bodyMax: 4000, range: 40, claimN: 12, claimText: 200, whyMax: 300, srcN: 5, numN: 12, quoteMax: 300, layerN: 8, cellN: 8, refN: 8, labelMax: 12, headMax: 60, unitMax: 8, seriesN: 6, pointN: 60 };
const BOOKS = [['山晋', ''], ['集采分公司', '集采分公司'], ['物资贸易总部', '物资贸易总部']];   // 三家各自一本账（自营、集采、本部）
const OUT_DAYS = 28;   // 近 4 周出库
const r3 = n => Math.round((Number(n) || 0) * 1000) / 1000;
const ok = (o) => Object.assign({ ok: true }, o), no = (error, code) => ({ ok: false, error, code: code || 'bad' });
const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const clean = (s) => String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, ' ').trim();

// ---- 校验：不截断，超限退回 ----
// 问1068：读者是业务员，一律大白话。黑话命中就退回（带上命中的词，让写的一方重写一次）；只许加词，不许删
const JARGON = ['偏弱震荡', '中枢', '贴水', '升水', '净多', '净空', '去库', '累库', '表观消费', '表需', '出清', '去化', '托底', '挺价', '放量', '缩量', '倒挂', '盘面', '基本面',
  // 问1078③：面上换成白话的词（统一说法：库龄→放了多少天；保本价→不亏本的最低价；把握几成→可能性 55%；五大材→主要钢材）。只许加词，不许删
  '合约', '持仓', '多头', '空头', '减仓', '结算', '五大材', 'HRB400', '库龄', '保本价', '把握几成', '成把握'];
const WRITE_RULE = '读者是业务员：一律写大白话，不用行业黑话；实在要用的，当句说清。'
  + '每层先用一句人话说清「会怎样、我们该怎么办」，数放后面；一句只说一件事，每层面上正文不超过 3 句。'
  + '专业数（期货持仓手数、合约号、结算价、主要钢材总库存和周用量等）不摆在面上，换一句白话，原数和出处放进来源。'
  + '统一说法：库龄写「放了多少天」，保本价写「不亏本的最低价」，把握几成写「可能性 60%」，五大材写「主要钢材」；挂牌价、在库、出库照用。'
  + '引专家原话：每层最多 1 条、一两句、加引号，标机构、作者、日期，必须从当天材料里逐字摘；原话里有行业词的，引文后紧跟一句「意思是……」。';
// 问1079③：引号内的专家原话照原文引，不判黑话；但原话里有黑话的，引文后要紧跟白话解释
const QUOTE_RE = /[「“]([^」”]*)[」”]/g;
const EXPLAIN_RE = /^[\s，,：:；;、—-]*[（(]?\s*(意思是|就是说|也就是说|也就是|说白了|白话说|换句话说)/;
function stripQuotes(s) { return String(s || '').replace(QUOTE_RE, ' '); }
function quotesOf(s) { const out = []; String(s || '').replace(QUOTE_RE, (m, q, i) => { out.push({ q, after: String(s).slice(i + m.length) }); return m; }); return out; }
function unexplained(s) {   // 引文里有黑话、后面没紧跟白话解释的词
  const bad = [];
  quotesOf(s).forEach(x => { const w = JARGON.filter(j => x.q.indexOf(j) >= 0); if (w.length && !EXPLAIN_RE.test(x.after)) w.forEach(j => bad.indexOf(j) < 0 && bad.push(j)); });
  return bad;
}
const STRUCT_RULE = '可选的结构化字段（前端分层展示用）：layers[{n,name,head,cells[{k,v,u}]}] 每层一句话 head 加最多 8 个数格（k 标签、v 数字、u 单位），再给 refs（这层说明句依据的 claims 的 id 数组，id 必须是本次 claims 里有的）；series[{name,u,points[{d,v}]}] 走势线；view 里可再给 mid（下周预测价）、delta（比现价高低）、conf（可能性 0～100）。数格和走势点的数只能取自本材料；取不到就不给那一格或那条线，不要填 0、不要编。';

// ---- 问1063～1066 契约扩展：结构化字段 layers／series／view.{mid,delta,conf}；都是可选的，没给就不存，读出来是空（null／[]），不是 0 ----
// 数的规矩：layers.cells[].v、series.points[].v 只许是当天 prep 材料（三家数据、挂牌价、行情数据、Muse 观点原文）里能找到的数；找不到的不给那个格子／那条线，不编。
// view.mid／delta／conf 是写稿人的判断（预测价、比现价高低、可能性%），只核类型和范围，不核出处。
const isNum = x => typeof x === 'number' && isFinite(x);
function normStruct(b) {   // 只做形状整理；返回 { out:{layers?,series?,view?}, err }
  const out = {}, bad = m => ({ out: null, err: m });
  if (b.layers !== undefined) {
    if (!Array.isArray(b.layers) || b.layers.length > LIM.layerN) return bad('layers 要是数组，≤' + LIM.layerN + ' 层');
    const ls = [];
    for (let i = 0; i < b.layers.length; i++) {
      const L = b.layers[i];
      if (!L || typeof L !== 'object' || !Number.isInteger(L.n) || L.n < 1) return bad('layers[' + i + '].n 要是正整数');
      const name = clean(L.name), head = clean(L.head);
      if (!name || Array.from(name).length > LIM.labelMax) return bad('layers[' + i + '].name 要 1～' + LIM.labelMax + ' 字');
      if (!head || Array.from(head).length > LIM.headMax) return bad('layers[' + i + '].head 要 1～' + LIM.headMax + ' 字（面上一句话）');
      const cs = L.cells === undefined ? [] : L.cells;
      if (!Array.isArray(cs) || cs.length > LIM.cellN) return bad('layers[' + i + '].cells 要是数组，≤' + LIM.cellN + ' 格');
      const cells = [];
      for (let j = 0; j < cs.length; j++) {
        const c = cs[j], k = clean(c && c.k), u = clean(c && c.u);
        if (!c || typeof c !== 'object' || !k || Array.from(k).length > LIM.labelMax) return bad('layers[' + i + '].cells[' + j + '].k 要 1～' + LIM.labelMax + ' 字');
        if (!isNum(c.v)) return bad('layers[' + i + '].cells[' + j + '].v 要是数字（取不到这个数就整格不给，不要填 0 或空）');
        if (Array.from(u).length > LIM.unitMax) return bad('layers[' + i + '].cells[' + j + '].u 最多 ' + LIM.unitMax + ' 字');
        cells.push({ k, v: c.v, u });
      }
      let refs = [];
      if (L.refs !== undefined) {   // 问1080：说明句依据哪几条说法（claims 的 id）；形状在这里整理，id 在不在 claims 里由 vetLayerRefs 核
        if (!Array.isArray(L.refs) || L.refs.length > LIM.refN) return bad('layers[' + i + '].refs 要是 claims 的 id 数组，≤' + LIM.refN + ' 个');
        for (let j = 0; j < L.refs.length; j++) { const r = clean(L.refs[j]); if (typeof L.refs[j] !== 'string' || !r) return bad('layers[' + i + '].refs[' + j + '] 要是 claims 里的 id（字符串）'); if (refs.indexOf(r) < 0) refs.push(r); }
      }
      const tone = L.tone === 'up' || L.tone === 'dn' ? L.tone : '';   // 问1139-02：层倾向 up／dn，有就存、没有或乱写＝不存，不报错
      ls.push(tone ? { n: L.n, name, head, cells, refs, tone } : { n: L.n, name, head, cells, refs });
    }
    out.layers = ls;
  }
  if (b.series !== undefined) {
    if (!Array.isArray(b.series) || b.series.length > LIM.seriesN) return bad('series 要是数组，≤' + LIM.seriesN + ' 条线');
    const ss = [];
    for (let i = 0; i < b.series.length; i++) {
      const S = b.series[i], name = clean(S && S.name), u = clean(S && S.u);
      if (!S || typeof S !== 'object' || !name || Array.from(name).length > LIM.labelMax * 2) return bad('series[' + i + '].name 要 1～' + LIM.labelMax * 2 + ' 字');
      if (Array.from(u).length > LIM.unitMax) return bad('series[' + i + '].u 最多 ' + LIM.unitMax + ' 字');
      if (!Array.isArray(S.points) || S.points.length < 2 || S.points.length > LIM.pointN) return bad('series[' + i + '].points 要 2～' + LIM.pointN + ' 个点');
      let last = '';
      const pts = [];
      for (let j = 0; j < S.points.length; j++) {
        const pt = S.points[j];
        if (!pt || !isDay(pt.d) || !isNum(pt.v)) return bad('series[' + i + '].points[' + j + '] 要 {d:YYYY-MM-DD, v:数字}（没有这天的数就不给这个点，不要填 0）');
        if (pt.d <= last) return bad('series[' + i + '].points 日期要从早到晚、不重复');
        last = pt.d; pts.push({ d: pt.d, v: pt.v });
      }
      ss.push({ name, u, points: pts });
    }
    out.series = ss;
  }
  const v = b.view || {}, vx = {};
  if (v.mid !== undefined) { if (!isNum(v.mid) || v.mid <= 0) return bad('view.mid 要是大于 0 的数（下周预测价）'); vx.mid = v.mid; }
  if (v.delta !== undefined) { if (!isNum(v.delta)) return bad('view.delta 要是数（比现价高低，可负）'); vx.delta = v.delta; }
  if (v.conf !== undefined) { if (!isNum(v.conf) || v.conf < 0 || v.conf > 100) return bad('view.conf 要是 0～100 的数（可能性 %）'); vx.conf = v.conf; }
  if (Object.keys(vx).length) out.viewExtra = vx;
  return { out, err: '' };
}
function structPool(prep) {   // layers／series 的数只许出自这里：自己的数（挂牌价、库存出货、行情数据、经营与库龄）＋ Muse 观点原文里的数
  const pool = flatNums([prep.挂牌价, prep.库存出货, prep.行情数据, prep.经营与库龄], []);
  (prep.观点 || []).forEach(v => { if (v) numsIn([v.title, v.summary, v.excerpt].join('\n')).forEach(x => pool.push(x)); });
  return pool;
}
function vetStruct(doc, prep, retry) {   // 数核不过：没 retry 就整份退回（点出哪格）；retry 时去掉那一格／那条线，其余照存
  if (!doc.layers && !doc.series) return { ok: true, doc };
  const pool = structPool(prep), bad = [];
  const layers = (doc.layers || []).map(L => ({ n: L.n, name: L.name, head: L.head, refs: L.refs || [], tone: L.tone, cells: L.cells.filter(c => {
    if (numHit(c.v, pool)) return true;
    bad.push('layers[n=' + L.n + '] 「' + c.k + '」的 ' + c.v + ' 在当天材料里找不到'); return false; }) }));
  const series = (doc.series || []).filter(S => {
    const miss = S.points.filter(pt => !numHit(pt.v, pool));
    if (!miss.length) return true;
    bad.push('series「' + S.name + '」的 ' + miss.map(x => x.d + '=' + x.v).slice(0, 3).join('、') + ' 在当天材料里找不到'); return false; });
  if (!bad.length) return { ok: true, doc };
  if (!retry) return Object.assign(no('layers／series 里有 ' + bad.length + ' 处数在当天材料里找不到，请只用材料里有的数、取不到的格子／线不要给，再写一次（再写时带 retry:true；仍不过的格子或线会被去掉）', 'struct'), { structErrors: bad });
  const nd = Object.assign({}, doc); if (doc.layers) nd.layers = layers; if (doc.series) nd.series = series;
  return { ok: true, doc: nd, droppedStruct: bad };
}
function vetLayerRefs(doc, retry) {   // 问1080：layers[].refs 的每个 id 必须在本次（核过来源后留下的）claims 里；指空的没 retry 整份退回重写一次（问313），retry 仍不过就去掉那个 id，不放宽别的校验
  if (!doc.layers) return { ok: true, doc };
  const ids = {}; (doc.claims || []).forEach(c => { ids[c.id] = 1; });
  const bad = [];
  const layers = doc.layers.map(L => ({ n: L.n, name: L.name, head: L.head, cells: L.cells, refs: (L.refs || []).filter(r => { if (ids[r]) return true; bad.push('layers[n=' + L.n + '].refs 里的「' + r + '」不在本次 claims 里'); return false; }) }));
  if (!bad.length) return { ok: true, doc };
  if (!retry) return Object.assign(no('layers 的 refs 里有 ' + bad.length + ' 个 id 不在本次 claims 里，请只引 claims 里有的 id 再写一次（再写时带 retry:true；仍不过的 id 会被去掉）', 'refs'), { refErrors: bad });
  return { ok: true, doc: Object.assign({}, doc, { layers }), droppedRefs: bad };
}
function shapeOut(doc) {   // 读出：缺了就是空（null／[]），绝不补 0
  const nv = x => isNum(x) ? x : null, v = doc.view && typeof doc.view === 'object' ? doc.view : {};
  const layers = (Array.isArray(doc.layers) ? doc.layers : []).map(L => ({ n: L.n, name: L.name, head: L.head, tone: L.tone === 'up' || L.tone === 'dn' ? L.tone : undefined, cells: (Array.isArray(L.cells) ? L.cells : []).map(c => ({ k: c.k, v: nv(c.v), u: c.u || '' })).filter(c => c.v !== null), refs: Array.isArray(L.refs) ? L.refs.filter(r => typeof r === 'string') : [] }));
  const series = (Array.isArray(doc.series) ? doc.series : []).map(S => ({ name: S.name, u: S.u || '', points: (Array.isArray(S.points) ? S.points : []).filter(pt => pt && nv(pt.v) !== null).map(pt => ({ d: pt.d, v: pt.v })) }));
  return { layers, series, view: Object.assign({}, v, { mid: nv(v.mid), delta: nv(v.delta), conf: nv(v.conf) }) };
}
function checkWrite(b, today) {
  if (!b || typeof b !== 'object') return no('缺入参');
  if (!isDay(b.day)) return no('day 要是 YYYY-MM-DD');
  if (b.day > CORE.ymdAdd(today, 1)) return no('day 不能晚于明天');
  const title = clean(b.title), body = clean(b.body);
  if (!title || Array.from(title).length > LIM.title) return no('title 要 1～' + LIM.title + ' 字');
  const bl = Array.from(body).length;
  if (bl < LIM.bodyMin || bl > LIM.bodyMax) return no('body 要 ' + LIM.bodyMin + '～' + LIM.bodyMax + ' 字（现 ' + bl + '）');
  const v = b.view;
  if (!v || typeof v !== 'object' || DIRS.indexOf(v.dir) < 0) return no('view.dir 要是 ' + DIRS.join('、') + ' 之一');
  const range = clean(v.range);
  if (!range || Array.from(range).length > LIM.range) return no('view.range 要 1～' + LIM.range + ' 字');
  const cl = Array.isArray(b.claims) ? b.claims : null;
  if (!cl || cl.length < 1 || cl.length > LIM.claimN) return no('claims 要 1～' + LIM.claimN + ' 条（每条说法都要带 sources、nums、why，问1069）');
  const concl = textRefs(b.conclusion), adv = textRefs(b.advice);
  if (!concl) return no('conclusion 要 {text, refs[]}：观点，并写明靠哪几条说法（refs 填说法的 id）');
  if (!adv) return no('advice 要 {text, refs[]}：行动建议，并写明靠哪几条说法（refs 填说法的 id）');
  const claims = cl.map(normClaim);
  // 问1079②：每层最多引 1 条专家原话——正文每个「## 」层、每条说法、观点、建议各最多 1 个引号段；超出退回重写一次
  const layers = String(body).split(/^##\s/m).concat([concl.text, adv.text], claims.map(c => c.text)), over = layers.filter(s => quotesOf(s).length > 1).length;
  if (over) return Object.assign(no('有 ' + over + ' 处引了不止 1 条专家原话。每层最多引 1 条（一两句、加引号），其余用自己的白话说，请重写一次', 'quotemany'), { over });
  const st = normStruct(b); if (st.err) return no(st.err);
  const all = [title, body, range, concl.text, adv.text].concat((st.out.layers || []).map(L => L.name + '\n' + L.head + '\n' + L.cells.map(c => c.k + c.u).join('\n'))).concat((st.out.series || []).map(S => S.name)).concat(claims.map(c => c.text + '\n' + c.why)).join('\n'), plain = stripQuotes(all), hit = JARGON.filter(w => plain.indexOf(w) >= 0).concat(unexplained(all).filter(w => plain.indexOf(w) < 0));
  if (hit.length) return Object.assign(no('用了行业黑话：' + hit.join('、') + '。读者是业务员，请改成大白话重写（实在要用的，当句说清）', 'jargon'), { hit });
  const doc = { day: b.day, title, body, view: Object.assign({ dir: v.dir, range }, st.out.viewExtra || {}), claims, conclusion: concl, advice: adv };
  if (st.out.layers) doc.layers = st.out.layers;
  if (st.out.series) doc.series = st.out.series;
  return { ok: true, doc };
}

// ---- 问1069：每一条说法都要有来源、数字出处和「为什么这么说」；程序逐条核，核不过不许上线 ----
const SRC_TYPES = ['web', 'self'];
function textRefs(x) {
  if (!x || typeof x !== 'object') return null;
  const text = clean(x.text), refs = Array.isArray(x.refs) ? x.refs.map(clean).filter(Boolean) : [];
  if (!text || Array.from(text).length > LIM.claimText * 2 || !refs.length) return null;
  return { text, refs };
}
function normSrc(x) {
  x = x && typeof x === 'object' ? x : {};
  const type = x.type === 'self' ? 'self' : 'web';
  return { type, site: clean(x.site), title: clean(x.title), publishedAt: clean(x.publishedAt), url: clean(x.url), quote: clean(x.quote), caliber: clean(x.caliber) };
}
function normClaim(c) {
  c = c && typeof c === 'object' ? c : {};
  return { id: clean(c.id), text: clean(c.text), sources: Array.isArray(c.sources) ? c.sources.slice(0, LIM.srcN + 1).map(normSrc) : [],
    nums: Array.isArray(c.nums) ? c.nums.slice(0, LIM.numN + 1).map(n => typeof n === 'number' ? n : (typeof n === 'string' && n.trim() !== '' ? Number(n.replace(/,/g, '')) : NaN)) : null,
    why: clean(c.why) };
}
const numsIn = t => (String(t === undefined || t === null ? '' : t).replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) || []).map(Number);
function decOf(n) { const m = String(n).match(/\.(\d+)$/); return m ? m[1].length : 0; }
function numHit(n, pool) {   // n 在原文数字里找得到；允许按 n 的小数位数四舍五入对上（如原文 3126 → 写 3130 不行，写 3126；原文 11.762 → 写 11.76）
  const k = decOf(n), f = Math.pow(10, k), a = Math.abs(n);
  return pool.some(x => x === a || Math.round(x * f) / f === a);
}
function flatNums(o, out) {
  if (typeof o === 'number') out.push(Math.abs(o));
  else if (typeof o === 'string') numsIn(o).forEach(x => out.push(x));
  else if (Array.isArray(o)) o.forEach(x => flatNums(x, out));
  else if (o && typeof o === 'object') Object.keys(o).forEach(k => flatNums(o[k], out));
  return out;
}
const squash = t => String(t || '').replace(/\s+/g, '');
function refPool(prep) {   // 当天 prep 材料里能被引用的：url → 原文；我们自己的数
  const urls = {};
  (prep.观点 || []).forEach(v => { if (v && v.url) urls[v.url] = { kind: 'view', text: [v.title, v.summary, v.excerpt].join('\n') }; });
  (prep.行情数据 || []).forEach(r => { if (r && r.url) { const t = [r.source, r.region, r.spec, r.metric, r.asOf, r.value, r.unit].join(' '); urls[r.url] = { kind: 'data', text: ((urls[r.url] && urls[r.url].text) || '') + '\n' + t }; } });
  return { urls, self: flatNums([prep.挂牌价, prep.库存出货, prep.行情数据, prep.经营与库龄], []) };
}
function checkClaim(c, pool) {   // 返回这条说法没过的原因（空数组＝过）
  const why = [];
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(c.id)) why.push('id 要 1～20 位字母数字');
  if (!c.text || Array.from(c.text).length > LIM.claimText) why.push('text 要 1～' + LIM.claimText + ' 字');
  if (!c.why || Array.from(c.why).length > LIM.whyMax) why.push('why 不能空（用大白话写清「从哪几个数怎么得出这句话」，≤' + LIM.whyMax + ' 字）');
  if (!Array.isArray(c.nums) || c.nums.length > LIM.numN || c.nums.some(n => !(typeof n === 'number' && isFinite(n)))) why.push('nums 要是数字数组（没有数字的说法填 []）');
  if (!c.sources.length) { why.push('没有 sources：每条说法都要写明来源'); return why; }
  if (c.sources.length > LIM.srcN) { why.push('sources 最多 ' + LIM.srcN + ' 条'); return why; }
  let have = [];   // 这条说法所引原文里的全部数字
  c.sources.forEach((s, i) => {
    const tag = 'sources[' + i + ']';
    if (s.type === 'self') {
      if (!s.title || !s.caliber) why.push(tag + ' 自己的数要写 title 和 caliber（口径）');
      have = have.concat(pool.self);
      return;
    }
    if (!s.site || !s.title || !isDay(s.publishedAt)) why.push(tag + ' 要写 site、title、publishedAt(YYYY-MM-DD)');
    if (!/^https:\/\//.test(s.url)) { why.push(tag + ' url 要是 https 链接'); return; }
    const ref = pool.urls[s.url];
    if (!ref) { why.push(tag + ' url 不在当天 prep 材料里（只许引 prep 给的观点和行情数据链接）：' + s.url); return; }
    if (ref.kind === 'view') {
      if (!s.quote || Array.from(s.quote).length > LIM.quoteMax) why.push(tag + ' quote 要 1～' + LIM.quoteMax + ' 字：原文里的那句话或那个数');
      else if (squash(ref.text).indexOf(squash(s.quote)) < 0) why.push(tag + ' quote 在这个链接的原文里找不到');
      else have = have.concat(numsIn(s.quote));
    } else {
      if (s.quote && squash(ref.text).indexOf(squash(s.quote)) < 0) why.push(tag + ' quote 在这个链接的数据里找不到');
      have = have.concat(numsIn(s.quote || ref.text));
    }
  });
  // 问1079④：说法里加引号的专家原话，必须能在所引链接的当天原文里逐字找到
  const srcText = c.sources.map(s => (pool.urls[s.url] && pool.urls[s.url].text) || '').join('\n');
  quotesOf(c.text).forEach(x => { if (squash(x.q) && squash(srcText).indexOf(squash(x.q)) < 0) why.push('text 里的引文「' + x.q.slice(0, 20) + '…」在所引链接的当天原文里找不到（引号里只许放原文逐字）'); });
  if (Array.isArray(c.nums)) c.nums.forEach(n => { if (typeof n === 'number' && isFinite(n) && !numHit(n, have)) why.push('nums 里的 ' + n + ' 在所引原文或我们自己的数据里找不到'); });
  return why;
}
function vetClaims(doc, prep, retry) {   // 问1069：整条没过就退回重写一次（问313）；重写仍不过（retry:true）就去掉那一条，剩下的不够撑结论和建议就整份退回
  const pool = refPool(prep), seen = {}, bad = [], good = [];
  doc.claims.forEach(c => {
    const why = checkClaim(c, pool);
    if (c.id && seen[c.id]) why.push('id 重复');
    seen[c.id] = 1;
    if (why.length) bad.push({ id: c.id || '(无 id)', reasons: why }); else good.push(c);
  });
  const ids = {}; good.forEach(c => { ids[c.id] = 1; });
  const fixRefs = x => Object.assign({}, x, { refs: x.refs.filter(r => ids[r]) });
  const concl = fixRefs(doc.conclusion), adv = fixRefs(doc.advice);
  const refBad = concl.refs.length !== doc.conclusion.refs.length || adv.refs.length !== doc.advice.refs.length;
  if (!bad.length && !refBad) return { ok: true, doc };
  const base = { claimErrors: bad };
  if (!retry) return Object.assign(no('有 ' + bad.length + ' 条说法没过来源核对' + (refBad ? '，且观点或建议引了不存在的说法' : '') + '，请逐条改好重写一次（再写时带 retry:true；仍不过的说法会被去掉，不会无源上线）', 'nosrc'), base);
  if (!good.length || !concl.refs.length || !adv.refs.length) return Object.assign(no('去掉没过核对的说法后，观点或建议没有可靠的依据，整份退回', 'nosrc'), base);
  return { ok: true, doc: Object.assign({}, doc, { claims: good, conclusion: concl, advice: adv }), dropped: bad };
}

// ---- 取数材料（全只读）----
const BASE = o => !!o && o.voided !== true;
function outTons(orders, from, to, filled) {   // 区间内出库吨（按规格键）；consign 账只认闻喜库填完的
  const m = {};
  (orders || []).forEach(o => {
    if (!BASE(o) || o.mode !== 'out') return;
    if (filled && !(o.wxStatus === 'kconfirm' || o.wxStatus === 'done' || o.wbConfirmed === true)) return;
    const d = String(o.date || ''); if (d < from || d > to) return;
    (o.items || []).forEach(it => { const w = Number(it && it.weight) || 0; if (w && it.spec) { const k = specKey(it.spec); m[k] = (m[k] || 0) + w; } });
  });
  return m;
}
function bookOrders(owner, allOrders) {   // 一家账的单据（问1203：按 stockOwner === book 显式取，不改写单据；自营 book＝''）
  return allOrders.filter(o => BASE(o) && String(o.stockOwner || '') === String(owner || ''));
}
function bookRows(name, owner, allOrders, prices, today) {
  const cut = PRC.stockCutDay(today), from = CORE.ymdAdd(cut, -(OUT_DAYS - 1));
  const mine = bookOrders(owner, allOrders);
  const bal = {};
  if (owner) CON.stock(mine, cut).forEach(r => { if (r.bal > 0) bal[r.spec] = (bal[r.spec] || 0) + r.bal; });
  else { const st = CORE.stockBySpec(mine, prices, today); Object.keys(st).forEach(k => { if (st[k].bal > 0) bal[specKey(k)] = (bal[specKey(k)] || 0) + st[k].bal; }); }
  return { name, bal, out: outTons(mine, from, cut, !!owner) };
}
function stockPart(orders, prices, today) {
  const books = BOOKS.map(b => bookRows(b[0], b[1], orders, prices, today));
  const keys = {};
  books.forEach(b => { Object.keys(b.bal).forEach(k => keys[k] = 1); Object.keys(b.out).forEach(k => keys[k] = 1); });
  const total = Object.keys(keys).sort().map(k => {
    const bal = books.reduce((a, b) => a + (b.bal[k] || 0), 0), out = books.reduce((a, b) => a + (b.out[k] || 0), 0);
    const weekly = out / (OUT_DAYS / 7);
    return { spec: k, 在库吨: r3(bal), 近4周出库吨: r3(out), 够卖周: weekly > 0 ? Math.round(Math.max(0, bal) / weekly * 10) / 10 : null };
  });
  return { 口径: '三家合计：山晋自营＋集采分公司＋物资贸易总部；库存在领导审批后才核减，未来单不算在库，出库以闻喜库填的数为准（集采、本部只认闻喜库填完的出库）；吨 3 位', total,
    books: books.map(b => ({ name: b.name, 在库吨: Object.keys(b.bal).sort().map(k => ({ spec: k, t: r3(b.bal[k]) })), 近4周出库吨: Object.keys(b.out).sort().map(k => ({ spec: k, t: r3(b.out[k]) })) })) };
}
function viewsPart(rows, now) {
  const from = now - 7 * 24 * 3600 * 1000;
  return (rows || []).filter(v => v && v.status === '在架' && Number(v.publishedAt) >= from).sort((a, b) => Number(b.publishedAt) - Number(a.publishedAt))
    .map(v => ({ summary: v.summary, org: v.org, source: v.source, publishedAt: bjDay(Number(v.publishedAt)), direction: v.direction, excerpt: v.excerpt, title: v.title, site: v.siteName, url: v.url }));
}
function pricesPart(docs, today) {
  const flat = PRC.expandPrices((docs || []).filter(d => d && !d.mirrorOf));   // 镜像价（节假日补的）不算挂牌
  const seen = {}, specs = [];
  flat.forEach(p => { if (p && p.diameter !== undefined) { const cat = String(p.category || '螺纹钢'), k = cat + 'Φ' + Number(p.diameter); if (!seen[k]) { seen[k] = 1; specs.push(k); } } });
  return specs.sort().map(spec => {
    const ser = PB.publishedSeries(flat, spec, today).slice(-20).map(x => { const mill = x.v !== undefined ? x.v : x.mill; return { date: x.d || x.date, mill, 采购价: mill - PRC.SPREAD_YUAN }; });
    const last = ser.length ? ser[ser.length - 1] : null;
    // 问1228-04-03：价差由程序算好进备料（最新价比每个前一天低／高多少元），稿里的「比 10-26 低 80 元」只许抄这里，不许自己减
    const 比前各日差 = last ? ser.slice(0, -1).map(x => ({ date: x.date, 最新价减该日价元: last.mill - x.mill })) : [];
    return { spec, 近20个工作日建龙挂牌价: ser, 最新价比前各日: 比前各日差 };
  });
}

// ---- 问1066：更深的材料（全只读；口径同上：审批后才核减、未来单不算在库、出库以闻喜库填的为准）----
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const wxDone = o => o.mode !== 'out' || o.wxStatus === 'kconfirm' || o.wxStatus === 'done' || o.wbConfirmed === true;
function workdayFrom(today, n) {   // 往回数 n 个工作日（含今天）的起始日
  let d = today, c = 0;
  for (let i = 0; i < 80; i++) { if (HOL.isWorkday(d) !== false) { c++; if (c >= n) return d; } d = CORE.ymdAdd(d, -1); }
  return d;
}
function dataPart(rows, today) {
  const from = workdayFrom(today, 20);
  return (rows || []).filter(r => r && String(r.asOf) >= from && String(r.asOf) <= today)
    .sort((a, b) => String(a.metric).localeCompare(String(b.metric)) || String(a.region).localeCompare(String(b.region)) || String(a.spec).localeCompare(String(b.spec)) || String(a.asOf).localeCompare(String(b.asOf)))
    .map(r => ({ metric: r.metric, region: r.region, spec: r.spec, value: r.value, unit: r.unit, asOf: r.asOf, source: r.source, url: r.url }));
}
function marginOne(mine, prices, a, b, filled, book) {   // 近 4 周均售价、FIFO 采购价、毛利（引擎同看板／经营报告：kpi.periodKpi）
  const src = filled ? mine.filter(wxDone) : mine;
  let k = null;
  try { k = KPI.periodKpi(src, prices, a, b, book); } catch (e) { k = null; }
  if (!k || k.ready === false) return { 可算: false, 原因: 'FIFO 引擎认不了这批单据（' + ((k && k.code) || '异常') + '）' };
  const sold = r3((k.outW || 0) + (k.directW || 0)), t = r3(sold - (k.noAvgW || 0));
  const per = x => (t > 0.0005 && x !== null && x !== undefined) ? r2(x / t) : null;
  return { 可算: true, 售出吨: sold, 待核吨: r3(k.noAvgW || 0), 计毛利吨: t, 均售价_元每吨: per(k.gSale), FIFO采购价_元每吨: per(k.cost), 吨毛利_元: per(k.gross), 毛利_元: r2(k.gross), 毛利率_百分比: k.rate === null || k.rate === undefined ? null : r2(k.rate) };
}
function ageBands(mine, cut, filled) {   // 在库库龄：数量先进先出，≤2 周、2～4 周、>4 周（吨）
  const g = {};
  mine.forEach(o => {
    if (!BASE(o) || (o.mode !== 'in' && o.mode !== 'out') || (filled && !wxDone(o)) || String(o.date || '') > cut) return;
    (o.items || []).forEach(it => {
      const w = Number(it && it.weight) || 0; if (!w || !it.spec) return;
      const k = specKey(it.spec); g[k] = g[k] || { ins: [], out: 0 };
      if (o.mode === 'in' && w > 0) g[k].ins.push({ d: String(o.date || ''), w }); else g[k].out += Math.abs(w);
    });
  });
  const res = { '≤2周': 0, '2～4周': 0, '>4周': 0 };
  Object.keys(g).forEach(k => {
    let left = g[k].out;
    g[k].ins.sort((a, b) => a.d.localeCompare(b.d)).forEach(b => {
      const take = Math.min(left, b.w); left -= take; const rem = b.w - take;
      if (rem > 0.0005) { const days = b.d ? Math.max(0, Math.round((Date.parse(cut + 'T00:00:00Z') - Date.parse(b.d + 'T00:00:00Z')) / 86400000)) : 0; res[days <= 14 ? '≤2周' : days <= 28 ? '2～4周' : '>4周'] += rem; }
    });
  });
  Object.keys(res).forEach(k => { res[k] = r3(res[k]); });
  return res;
}
function planTons(plans, owner) {
  const mine = (plans || []).filter(p => p && (owner ? String(p.stockOwner || '') === owner : !p.stockOwner));
  return r3(CON.planSum(mine).approved);
}
function futureTons(mine, cut) {
  let t = 0;
  mine.forEach(o => { if (o.mode === 'out' && String(o.date || '') > cut) (o.items || []).forEach(it => { t += Math.abs(Number(it && it.weight) || 0); }); });
  return r3(t);
}
function deepPart(orders, plans, prices, today) {
  const cut = PRC.stockCutDay(today), from = CORE.ymdAdd(cut, -(OUT_DAYS - 1));
  const per = BOOKS.map(b => {
    const mine = bookOrders(b[1], orders), filled = !!b[1];
    return { name: b[0], 近4周经营: marginOne(mine, prices, from, cut, filled, b[1]), 在库库龄吨: ageBands(mine, cut, filled), 已批准未出货吨: planTons(plans, b[1]), 未来单吨: futureTons(mine, cut) };
  });
  const sum = f => r3(per.reduce((a, x) => a + f(x), 0));
  const ages = ['≤2周', '2～4周', '>4周'].reduce((m, k) => { m[k] = sum(x => x.在库库龄吨[k]); return m; }, {});
  return { 口径: '近 4 周＝' + from + '～' + cut + '；毛利、采购价一律 FIFO（引擎同看板／经营报告），寄存账只认闻喜库填完的出库；库龄按数量先进先出；已批准未出货＝计划状态「已批准」的吨；未来单（日期晚于今天的出库单）单列，不算在库；吨 3 位、元 2 位',
    三家合计: { 已批准未出货吨: sum(x => x.已批准未出货吨), 未来单吨: sum(x => x.未来单吨), 在库库龄吨: ages }, 分家: per };
}

// ---- 读权限 ----
async function roleOk(deps, openid) {
  const rows = await deps.findUsers(openid);
  const u = (rows || []).find(x => x && x.status === 'active');
  if (!u || typeof u.role !== 'string' || READ_ROLES.indexOf(u.role) < 0) return false;
  if (u.loggedOut === true) return false;
  if (u.role !== 'admin' && u.phoneVerified !== true) return false;
  return true;
}

// deps：{ now, openid, readAll(coll)→数组, getDoc(coll,id), setDoc(coll,id,data), latest(coll,beforeDay)→文档|null, findUsers(openid) }
async function buildPrep(d, now, today) {
  // 问1176：专家观点、行情数据两个集合由 expertIngest 推入才建，没建（-502005 集合不存在）就当空；其他错误照旧抛，挂牌价、单据、计划读不到不写
  const opt = c => d.readAll(c).catch(e => { if (/502005|collection not exist|Table not exist/i.test(String((e && (e.errCode || e.message)) || e) + String((e && e.message) || ''))) return []; throw e; });
  const [views, prices, orders, plans, mdata] = await Promise.all([opt(VIEWS), d.readAll('prices'), d.readAll('orders'), d.readAll('plans'), opt(DATA)]);
  const pxs = PRC.expandPrices((prices || []).filter(x => x && !x.mirrorOf));
  return { today, 写作要求: WRITE_RULE, 结构化字段: STRUCT_RULE, 观点: viewsPart(views, now), 挂牌价: pricesPart(prices, today), 库存出货: stockPart(orders || [], pxs, today), 行情数据: dataPart(mdata, today), 经营与库龄: deepPart(orders || [], plans || [], pxs, today) };
}
// 问1131：热点新闻（Muse 经 expertIngest kind:"news" 推入 market_news）。read 额外带回最近 48 小时、按 pubAt 倒序、最多 8 条，只给六个字段；全员可看、不隔离（同问1064）。
const NEWS_HOURS = 48, NEWS_MAX = 8, POLICY_DAYS = 7, POLICY_MAX = 5;   // 问1133：热点 48 小时 ≤8 条；政策 7 天 ≤5 条
function newsPart(rows, now, cat) {
  cat = cat || '热点';
  const hours = cat === '政策' ? POLICY_DAYS * 24 : NEWS_HOURS, max = cat === '政策' ? POLICY_MAX : NEWS_MAX;
  const since = now - hours * 3600000;
  return (Array.isArray(rows) ? rows : []).filter(r => r && r.cat === cat && Number(r.pubAtMs) >= since && Number(r.pubAtMs) <= now + 600000)
    .sort((x, y) => (Number(y.pubAtMs) - Number(x.pubAtMs)) || (Number(y.createdAt || 0) - Number(x.createdAt || 0)))
    .slice(0, max)
    .map(r => Object.assign({ mill: r.mill, title: r.title, summary: r.summary, pubAt: r.pubAt, source: r.source, url: r.url }, r.docNo ? { docNo: r.docNo } : {}, /^https:\/\//.test(String(r.img || '')) ? { img: r.img } : {}));   // 问1253：img 有真图地址才带   // 问1139-02：政策文号 docNo 有就带出
}
async function newsOf(d, now, cat) {   // 读新闻失败（集合还没建、网络）不拖垮行情分析本身
  const hours = cat === '政策' ? POLICY_DAYS * 24 : NEWS_HOURS, max = cat === '政策' ? POLICY_MAX : NEWS_MAX;
  try { return d.news ? newsPart(await d.news(cat, now - hours * 3600000, max), now, cat) : []; } catch (e) { return []; }
}
async function handle(event, deps) {
  const ev = event || {}, d = deps || {}, now = typeof d.now === 'number' ? d.now : Date.now(), today = bjDay(now), act = String(ev.action || '');
  try {
    if (act === 'read') {
      if (d.openid && !(await roleOk(d, d.openid))) return no('没有权限', 'deny');
      const doc = await d.latest(COLL, CORE.ymdAdd(today, 1));
      const news = await newsOf(d, now, '热点'), policy = await newsOf(d, now, '政策');
      if (!doc) return ok({ today, brief: null, news, policy });
      return ok({ today, news, policy, day: doc.day, isToday: doc.day === today, brief: Object.assign({ day: doc.day, title: doc.title, body: doc.body, claims: doc.claims || [], conclusion: doc.conclusion || null, advice: doc.advice || null, basis: doc.basis, updatedAt: doc.updatedAt }, shapeOut(doc)) });
    }
    if (d.openid) return no('只供后台调用', 'deny');   // 小程序端（带 OPENID）除 read 外一律拒
    if (act === 'prep') {
      return ok(await buildPrep(d, now, today));
    }
    if (act === 'write') {
      const v0 = checkWrite(ev, today);
      if (!v0.ok) return v0;
      const prep = await buildPrep(d, now, today);
      const v = vetClaims(v0.doc, prep, ev.retry === true);   // 问1069：每条说法对着当天 prep 材料逐条核
      if (!v.ok) return v;
      const vs = vetStruct(v.doc, prep, ev.retry === true);   // 问1063～1066：layers／series 的数也对着 prep 核
      if (!vs.ok) return vs;
      v.doc = vs.doc; if (vs.droppedStruct) v.droppedStruct = vs.droppedStruct;
      const vr = vetLayerRefs(v.doc, ev.retry === true);   // 问1080：layers[].refs 只许指本次 claims 里有的 id
      if (!vr.ok) return vr;
      v.doc = vr.doc; if (vr.droppedRefs) v.droppedRefs = vr.droppedRefs;
      const by = d.by === 'cloud' ? 'cloud' : 'mac', old = await d.getDoc(COLL, v.doc.day);
      if (old && (old.by || 'mac') !== by && !(old.by === 'desk' && old.tier !== 'claude')) {   // 问1065：同档先到为准，后到的另一路不覆盖；问1241：档次 Claude ＞ Muse ＞ 程序句，briefDesk 05:00 写的低档稿（Muse／程序句）不挡后到的 Claude 稿，高档到了就替换
        console.log('marketBrief 跳过：' + v.doc.day + ' 已有 ' + (old.by || 'mac') + ' 写的一份，' + by + ' 后到不覆盖');
        return ok({ day: v.doc.day, skipped: true, keptBy: old.by || 'mac' });
      }
      await d.setDoc(COLL, v.doc.day, Object.assign({}, v.doc, { by, createdAt: old && old.createdAt ? old.createdAt : now, updatedAt: now }));
      return ok(Object.assign({ day: v.doc.day, overwrite: !!old, by }, v.dropped ? { dropped: v.dropped } : {}, v.droppedStruct ? { droppedStruct: v.droppedStruct } : {}, v.droppedRefs ? { droppedRefs: v.droppedRefs } : {}));
    }
    return no('不认识的 action');
  } catch (e) {
    if (e && e.colCreateFailed) return no(e.userMsg || e.message, 'colcreate');
    console.error('marketBrief 失败', act, String((e && e.message) || e).slice(0, 200));
    return no('服务出错，稍后再试', 'err');
  }
}

// ---- 问1065：HTTP 入口（只 prep、write）----
function keyOk(got, want) {
  if (!want || !got) return false;
  const a = crypto.createHash('sha256').update(String(got)).digest(), b = crypto.createHash('sha256').update(String(want)).digest();
  return crypto.timingSafeEqual(a, b);
}
const res = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
function headerOf(h, name) { h = h || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? h[k] : ''; }
const CODE = { deny: 403, bad: 400, jargon: 400, quotemany: 400, nosrc: 400, struct: 400, err: 500, colcreate: 500 };
async function handleHttp(event, deps) {
  const ev = event || {}, d = deps || {};
  if (!keyOk(headerOf(ev.headers, 'x-ingest-key'), d.key)) return res(401, { ok: false, error: '钥匙不对' });
  if (String(ev.httpMethod || 'POST').toUpperCase() !== 'POST') return res(405, { ok: false, error: '只收 POST' });
  let b = ev.body;
  if (typeof b === 'string') { try { b = JSON.parse(ev.isBase64Encoded ? Buffer.from(b, 'base64').toString('utf8') : b); } catch (e) { b = null; } }
  if (!b || typeof b !== 'object') return res(400, { ok: false, error: '请求体要是 JSON' });
  if (b.action !== 'prep' && b.action !== 'write') return res(403, { ok: false, error: 'HTTP 只开 prep、write', code: 'deny' });
  const r = await handle(Object.assign({}, b), Object.assign({}, d, { openid: '', by: 'cloud' }));
  return res(r.ok ? 200 : (CODE[r.code] || 400), r);
}
module.exports = { NEWS_HOURS, NEWS_MAX, POLICY_DAYS, POLICY_MAX, newsPart, normStruct, vetStruct, vetLayerRefs, shapeOut, vetClaims, checkClaim, refPool, buildPrep, JARGON, WRITE_RULE, COLL, READ_ROLES, LIM, keyOk, checkWrite, stockPart, viewsPart, pricesPart, dataPart, deepPart, handle, handleHttp };
