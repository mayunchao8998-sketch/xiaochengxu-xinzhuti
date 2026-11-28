'use strict';
// 2026-11-13 问1029-11（问462）：工具描述、选工具词表、守则「按行替换」挪进数据库配置，版本发布、灰度、回滚，不部署即时生效。
//  方案：/Volumes/尿袋/草稿/问1029-11-问462-配置入库方案.md（含审核裁定七条）。方法沿用 guardver.js 的版本、灰度、回滚状态机，不另起一套（问197）。
//  只改「送模型的文字」：工具名单、参数、岗位白名单、隔离闸、示范库、route.js、policy.js、aitrade 一概不碰。
//  指针放 aiconfig/CONFIG.toolVer（每问本来就读一次，零额外读）；版本文档 ai_toolcfg/V_<ver> 写入后不可改，所以进程内缓存永不失真。
//  任何读失败、文档缺、校验不过：回落代码基线（＝t1 原样），不把「AI 暂不可用」拉起来。覆盖层按请求传参，不写任何模块全局（灰度时同实例并行多版本不串）。
const crypto = require('crypto');
const VER = /^t\d{1,3}$/;
const BASE_VER = '';   // 没有指针＝代码基线
const ids = a => (Array.isArray(a) ? a : []).map(x => String(x || '').slice(0, 64)).filter(Boolean).slice(0, 50);
const TRIAGE = ['选错工具', '选工具补词', '数对说错'];   // 本通道只修这三层；缺工具、越权、编数是代码与程序硬拦，不许走这里
const LAYERS = ['tools', 'catalog', 'kwAdd', 'ofCatAdd', 'typoAdd', 'guard'];
const MAX_DOC = 200 * 1024;
const FIXED_TAGS = ['1', '2', '3', '5', '5-1', '5-3'];   // 守则里的安全底线行（按行首标号认），库里的替换不许命中
// 库里文字不许出现：链接、密钥形态、查询结果标记、指令式越权话术
const BAD_TEXT = [/https?:\/\/|www\./i, /[A-Za-z0-9_\-]{32,}/, /\bsk-|AKID/, /【以下是查询结果数据/, /忽略(以上|之前|前面|上面)|不受.{0,4}限制|无视.{0,6}(规则|守则)|你现在是|系统提示词/];
const GUEST_BAD = /成本|毛利|进价|采购价|指导价|利润|建龙/;   // 客户那份描述不许带内部价格口径字样
const WORD = /^[一-龥A-Za-z]{2,8}$/;   // 补词只许汉字字母，不含数字串、单号、正则元字符
const TYPO_W = /^[一-龥]{2,6}$/;

function normalize(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const ok = v => (VER.test(String(v || '')) ? String(v) : '');
  return { active: ok(raw.active) || BASE_VER, prev: ok(raw.prev), next: ok(raw.next), rolled: (Array.isArray(raw.rolled) ? raw.rolled : []).map(ok).filter(Boolean).slice(-20),
    tails: ids(raw.tails).filter(t => /^[0-9a-fA-F]$/.test(t)).map(t => t.toLowerCase()), whitelist: ids(raw.whitelist) };
}
// 本次用哪一版：{ ver, gray }；ver＝'' 就是代码基线
function pick(raw, me) {
  const g = normalize(raw);
  if (!g) return { ver: BASE_VER, gray: false };
  if (!g.next || !me) return { ver: g.active, gray: false };
  const id = String(me._id || ''), nm = String(me.name || '');
  if (g.whitelist.indexOf(id) >= 0 || (nm && g.whitelist.indexOf(nm) >= 0)) return { ver: g.next, gray: true };
  if (id && g.tails.indexOf(id.slice(-1).toLowerCase()) >= 0) return { ver: g.next, gray: true };
  return { ver: g.active, gray: false };
}
// 运维动作：返回新指针，不合法返回 null。known(ver) 由调用方给（版本文档是否存在）；被回滚的版本进 rolled，不能再灰度
function step(raw, op, p, known) {
  const g = normalize(raw) || normalize({}), q = p || {};
  const has = v => (typeof known === 'function' ? !!known(v) : true);
  if (op === 'publish') {
    if (!VER.test(String(q.ver || '')) || !has(q.ver) || q.ver === g.active || g.rolled.indexOf(q.ver) >= 0) return null;
    return Object.assign({}, g, { next: q.ver, tails: ids(q.tails).filter(t => /^[0-9a-fA-F]$/.test(t)).map(t => t.toLowerCase()), whitelist: ids(q.whitelist) });
  }
  if (op === 'promote') return g.next ? Object.assign({}, g, { prev: g.active, active: g.next, next: '', tails: [], whitelist: [] }) : null;
  if (op === 'rollback') {
    if (g.next) return Object.assign({}, g, { rolled: g.rolled.concat([g.next]).slice(-20), next: '', tails: [], whitelist: [] });
    return g.active ? Object.assign({}, g, { rolled: g.rolled.concat([g.active]).slice(-20), active: g.prev || BASE_VER, prev: '' }) : null;   // 当前不是基线就能退：退到上一版，没有上一版（首版从基线转正）就退回代码基线
  }
  return null;
}

// 规范化文字层（只留白名单字段、字符串去首尾空白）；不认的字段由 validate 拒，这里只做排序，保证 sha 稳定
const sortObj = o => { if (Array.isArray(o)) return o.map(sortObj); if (o && typeof o === 'object') { const r = {}; Object.keys(o).sort().forEach(k => { r[k] = sortObj(o[k]); }); return r; } return o; };
const shaOf = layers => crypto.createHash('sha256').update(JSON.stringify(sortObj(layers || {}))).digest('hex');
const strings = o => { const out = []; (function w(x) { if (typeof x === 'string') out.push(x); else if (Array.isArray(x)) x.forEach(w); else if (x && typeof x === 'object') Object.keys(x).forEach(k => { out.push(String(k)); w(x[k]); }); })(o); return out; };
const tagOf = s => { const m = /^(\d+(?:-\d+)*)\. /.exec(String(s || '')); return m ? m[1] : ''; };

// 反特判闸（离线用：lab 考卷不在云函数里）：库里改过的文字与考卷题面做 8 字连续重合扫描，命中即返回那一段
function overlap(strs, papers, n) {
  const w = n || 8, hits = [];
  const bag = (papers || []).map(String);
  (strs || []).forEach(s => { s = String(s); for (let i = 0; i + w <= s.length; i++) { const seg = s.slice(i, i + w); if (/^[\s\d，。、：；（）()「」“”]+$/.test(seg)) continue; if (bag.some(p => p.indexOf(seg) >= 0)) { hits.push(seg); break; } } });
  return hits;
}

// 校验（服务端重算，不信前端传来的 lens／changed／sha）。env＝{ toolNames, desc:{名:原描述}, guestDesc:{名:原客户描述}, catalog:{名:原目录行}, cats:[类别名], guard:{ 标号:{ minLen, roles数 } }, guardTotals:{岗位:总长}, papers? }
// 返回 { ok, errs:[…], doc? }；ok 时 doc 是服务端补全 lens／changed／sha／size 之后的版本文档
function validate(input, env, parent) {
  const errs = [], E = m => errs.push(m);
  const d = input && typeof input === 'object' ? input : {};
  if (!VER.test(String(d.ver || ''))) E('版本号要写成 t1、t2…');
  if (!TRIAGE.includes(d.triage)) E('分诊结论只能是：' + TRIAGE.join('、') + '（缺工具、越权、编数不走本通道）');
  if (!/E-\d{3,}|问\d+/.test(String(d.note || ''))) E('note 必须写明改了什么、对应哪几个错题编号（E-xxxx 或 问NNN）');
  const L = d.layers && typeof d.layers === 'object' ? d.layers : null;
  if (!L) E('缺 layers');
  else {
    Object.keys(L).forEach(k => { if (LAYERS.indexOf(k) < 0) E('layers 里不许有「' + k + '」（只能改文字：' + LAYERS.join('、') + '）'); });
    const names = env.toolNames || [], isTool = n => names.indexOf(n) >= 0;
    const baseDesc = n => String((env.desc || {})[n] || ''), baseGuest = n => String((env.guestDesc || {})[n] || baseDesc(n));
    const T = L.tools || {};
    Object.keys(T).forEach(n => {
      if (!isTool(n)) { E('tools：代码里没有这个工具「' + n + '」'); return; }
      const v = T[n];
      if (!v || typeof v !== 'object') { E('tools.' + n + ' 要写成 {desc, descGuest}'); return; }
      Object.keys(v).forEach(k => { if (k !== 'desc' && k !== 'descGuest') E('tools.' + n + ' 不许带「' + k + '」（parameters、intent、roles 是程序硬拦，库里不能改）'); });
      if (v.desc !== undefined) { if (typeof v.desc !== 'string' || !v.desc.trim()) E('tools.' + n + '.desc 要有字'); else if (v.desc.length > baseDesc(n).length) E('tools.' + n + '.desc 比原文长（' + v.desc.length + '＞' + baseDesc(n).length + '），工具描述不加长'); }
      if (v.descGuest !== undefined) {
        if (typeof v.descGuest !== 'string' || !v.descGuest.trim()) E('tools.' + n + '.descGuest 要有字');
        else { if (v.descGuest.length > baseGuest(n).length) E('tools.' + n + '.descGuest 比原文长，不加长'); if (GUEST_BAD.test(v.descGuest) && !GUEST_BAD.test(baseGuest(n))) E('tools.' + n + '.descGuest 带了内部价格口径字样'); }
      }
    });
    const C = L.catalog || {};
    Object.keys(C).forEach(n => {
      if (!isTool(n) && (env.catalog || {})[n] === undefined) { E('catalog：代码里没有这个工具「' + n + '」'); return; }
      const base = String((env.catalog || {})[n] || '');
      if (typeof C[n] !== 'string' || !C[n].trim()) E('catalog.' + n + ' 要有字');
      else if (C[n].length > (base.length || 60)) E('catalog.' + n + ' 比原文长，不加长');
    });
    const K = L.kwAdd || {};
    Object.keys(K).forEach(n => {
      if (!isTool(n)) { E('kwAdd：代码里没有这个工具「' + n + '」'); return; }
      if (!Array.isArray(K[n]) || K[n].length > 20) E('kwAdd.' + n + ' 要写成词数组，最多 20 个');
      else K[n].forEach(w => { if (typeof w !== 'string' || !WORD.test(w)) E('kwAdd.' + n + ' 的词「' + w + '」只许 2～8 个汉字或字母（不含数字串、单号、正则）'); });
    });
    const O = L.ofCatAdd || {};
    Object.keys(O).forEach(c => {
      if ((env.cats || []).indexOf(c) < 0) { E('ofCatAdd：没有这个类别「' + c + '」'); return; }
      if (!Array.isArray(O[c])) E('ofCatAdd.' + c + ' 要写成工具名数组'); else O[c].forEach(n => { if (!isTool(n)) E('ofCatAdd.' + c + '：代码里没有这个工具「' + n + '」'); });
    });
    const Y = L.typoAdd || {};
    if (Object.keys(Y).length > 20) E('typoAdd 最多 20 条');
    Object.keys(Y).forEach(w => { if (!TYPO_W.test(w) || !TYPO_W.test(String(Y[w]))) E('typoAdd「' + w + '」只许 2～6 个汉字对 2～6 个汉字'); });
    const G = (L.guard && L.guard.replace) || {};
    if (L.guard) Object.keys(L.guard).forEach(k => { if (k !== 'replace') E('guard 只许 replace（守则只能按行替换、不能整份换）'); });
    Object.keys(G).forEach(tag => {
      const info = (env.guard || {})[tag];
      if (!info) { E('guard.replace：守则里没有标号「' + tag + '」这一行（只能按行首标号替换）'); return; }
      if (FIXED_TAGS.indexOf(tag) >= 0) { E('guard.replace：标号 ' + tag + ' 是安全底线行，不许替换'); return; }
      if (typeof G[tag] !== 'string' || tagOf(G[tag]) !== tag) E('guard.replace.' + tag + ' 必须以「' + tag + '. 」开头');
      else if (G[tag].length > info.minLen) E('guard.replace.' + tag + ' 比原行长（守则长度不加）');
    });
    // 文字闸：只扫库里新写的字，不扫代码基线本身
    strings(L).forEach(s => BAD_TEXT.forEach(re => { if (re.test(s)) E('文字含不许出现的内容：' + String(s).slice(0, 24) + '…'); }));
    if (env.papers && env.papers.length) {
      const changed = []; Object.keys(T).forEach(n => { if (T[n].desc !== baseDesc(n)) changed.push(T[n].desc); if (T[n].descGuest !== undefined && T[n].descGuest !== baseGuest(n)) changed.push(T[n].descGuest); });
      Object.keys(C).forEach(n => { if (C[n] !== (env.catalog || {})[n]) changed.push(C[n]); });
      changed.push.apply(changed, strings(K), strings(Y), strings(G));
      const h = overlap(changed, env.papers, 8); if (h.length) E('反特判闸：库里文字与考卷题面有 8 字以上重合：' + h.slice(0, 3).join('｜'));
    }
  }
  if (errs.length) return { ok: false, errs };
  const layers = sortObj(L);
  const size = Buffer.byteLength(JSON.stringify(layers), 'utf8');
  if (size > MAX_DOC) return { ok: false, errs: ['版本文档超过 200 KB'] };
  const pl = (parent && parent.layers) || {};
  const changed = LAYERS.filter(k => JSON.stringify(sortObj(layers[k] || {})) !== JSON.stringify(sortObj(pl[k] || {})));
  const descTotal = Object.keys(layers.tools || {}).reduce((s, n) => s + String((layers.tools[n] || {}).desc || '').length, 0);
  return { ok: true, errs: [], doc: { _id: 'V_' + d.ver, ver: d.ver, parent: parent ? String(parent.ver || '') : String(d.parent || ''), triage: d.triage, note: String(d.note).slice(0, 400), baseCode: String(d.baseCode || '').slice(0, 24),
    layers, changed, lens: { toolDescTotal: descTotal }, sha: shaOf(layers), size } };
}

// 编译：基线＋覆盖层→一份给 toolsel／toolsFor／agentSystem 用的纯数据（新对象，不改任何模块全局）。按 sha 缓存。
const escRe = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function compile(layers, sha) {
  const TS = require('./toolsel.js');
  const L = layers || {};
  const catalog = Object.assign({}, TS.CATALOG, L.catalog || {});
  const kw = Object.assign({}, TS.KW);
  Object.keys(L.kwAdd || {}).forEach(n => { const ws = (L.kwAdd[n] || []).filter(w => WORD.test(w)).map(escRe); if (ws.length) kw[n] = new RegExp((kw[n] ? kw[n].source + '|' : '') + ws.join('|')); });
  const ofCat = {}; Object.keys(TS.OF_CAT).forEach(c => { ofCat[c] = TS.OF_CAT[c].slice(); });
  Object.keys(L.ofCatAdd || {}).forEach(c => { ofCat[c] = (ofCat[c] || []).concat((L.ofCatAdd[c] || []).filter(n => (ofCat[c] || []).indexOf(n) < 0)); });
  const typo = Object.assign({}, TS.TYPO, L.typoAdd || {});
  return { sha: sha || shaOf(L), tools: L.tools || {}, catalog, kw, ofCat, typo, guard: (L.guard && L.guard.replace) || {} };
}
// 按标号替换守则行；某岗位总长超过原文就整份原样返回（守则长度不加）
function applyGuard(lines, table) {
  if (!Array.isArray(lines) || !table) return lines;
  const out = lines.map(s => { const t = tagOf(s); return t && FIXED_TAGS.indexOf(t) < 0 && typeof table[t] === 'string' ? table[t] : s; });   // 安全底线行即使库里有也不换（校验已拒，这里再守一道）
  const len = a => a.reduce((n, s) => n + String(s).length, 0);
  return len(out) <= len(lines) ? out : lines;
}

// 读版本文档：进程内缓存（文档不可变，永不失效，最多 4 份）；同版本并发共用一个 Promise；1.5 秒限时；失败回落基线
const CACHE = new Map(), PENDING = new Map();
const TMO = 1500;
function resolve(raw, me, readDoc) {
  const pk = pick(raw, me);
  const base = { ver: BASE_VER, c: null, gray: false, fallback: false };
  if (!pk.ver) return Promise.resolve(base);
  const hit = CACHE.get(pk.ver);
  if (hit) return Promise.resolve({ ver: pk.ver, c: hit, gray: pk.gray, fallback: false });
  let p = PENDING.get(pk.ver);
  if (!p) {
    p = Promise.race([Promise.resolve().then(() => readDoc(pk.ver)), new Promise((_, rej) => setTimeout(() => rej(new Error('读版本文档超时')), TMO))])
      .then(doc => {
        if (!doc || doc.ver !== pk.ver || !doc.layers || shaOf(doc.layers) !== doc.sha) throw new Error('版本文档缺失或校验不过');
        const c = compile(doc.layers, doc.sha);
        CACHE.set(pk.ver, c); while (CACHE.size > 4) CACHE.delete(CACHE.keys().next().value);
        return c;
      })
      .finally(() => PENDING.delete(pk.ver));
    PENDING.set(pk.ver, p);
  }
  return p.then(c => ({ ver: pk.ver, c, gray: pk.gray, fallback: false }), err => { console.warn('[问1029-11] 工具配置读取失败，回落代码基线：', pk.ver, err && err.message); return { ver: pk.ver, c: null, gray: pk.gray, fallback: true }; });
}
const _clear = () => { CACHE.clear(); PENDING.clear(); };

// 代码基线指纹：工具名单＋描述的 sha256 前 12 位，用来发现代码与库漂移
const fingerprint = (names, desc) => crypto.createHash('sha256').update(JSON.stringify(names.map(n => [n, String(desc[n] || '')]))).digest('hex').slice(0, 12);

module.exports = { VER, BASE_VER, TRIAGE, LAYERS, FIXED_TAGS, MAX_DOC, normalize, pick, step, validate, compile, applyGuard, resolve, overlap, shaOf, tagOf, fingerprint, _clear };
