// 问088 L273／L403～L405：外网行情自动抓取（参考行情）。
// 只作「参考行情」：写进 market_quotes，AI 工具 getMarketRef 读；绝不覆盖人工录入的指导价（prices 集合）、
//   不参与采购价（指导价－103）、不进看板毛利与库存货值、不改任何单据。人工录入照旧是唯一口径。
// 配置（本文件不写任何真实网站）：
//   环境变量 MARKET_QUOTE_URL   ＝ 抓取地址（固定在配置里，调用方传不进来）；默认空 → 整个功能不跑，返回「未配置」
//   环境变量 MARKET_QUOTE_HOSTS ＝ 域名白名单（逗号分隔，只许 ASCII，出现非 ASCII 或 punycode（xn--）整张白名单作废）
// 数据格式（抓回来的正文，纯文本，一行一个规格）：「规格,价格」，逗号／制表符分隔，价格单位元/吨；
//   任何一行对不上、没有一行有效、同一规格出现两次，都算非预期格式，整次不写库。
// 集合 market_quotes 字段：spec 规格、price 价格（元/吨）、source 来源（只存域名）、fetchedAt 获取时刻（毫秒）、
//   fetchedAtText 获取时刻（北京时间文字）、truncated 是否被截断；另有 batch 批号；问088 L427 加 title 页面标题（正文里可选一行「标题：…」，没有存空）、
//   prevPrice 上一版同规格的价（没有存 null）。页龄＝现在－fetchedAt，页面算，库里不存。_id 以 q_ 开头。
// 失败（超时、非 200、跳转出白名单、格式不对、解析为零行）一律不写库、记日志、不抛给前端。
'use strict';

const COLL = 'market_quotes';
const CFG = { URL_ENV: 'MARKET_QUOTE_URL', HOSTS_ENV: 'MARKET_QUOTE_HOSTS' };
const MAX_CHARS = 20000;          // L404：抓取内容字数上限，超了截断并标 truncated
const MAX_ROWS = 100;             // 行数上限，超了同样按截断算
const COOLDOWN_MS = 5 * 60 * 1000;   // L405：问「现在」重新抓的冷却，防刷；定时抓取同样遵守
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;
const PRICE_MIN = 500, PRICE_MAX = 20000;   // 元/吨，超出当非预期格式
// 能看指导价的岗位（与 assistant.js INTENTS.guidePrice.roles 一致，演练 d3170 对一遍）。客户、库管不给
const ROLES = ['boss', 'admin', 'purchase', 'sales'];

// ---------- L273 域名白名单（只用 ASCII） ----------
const ASCII_RE = /^[\x21-\x7e]+$/;
function labelsOk(h) {
  if (!ASCII_RE.test(h) || h.length > 253) return false;
  const ls = h.toLowerCase().split('.');
  if (ls.length < 2) return false;
  if (/^\d+(\.\d+){3}$/.test(h)) return false;   // IP 字面量不认
  return ls.every(l => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(l) && l.indexOf('xn--') !== 0);
}
// 返回 { ok, hosts }：整张白名单里出现任何非 ASCII／punycode／写法不对的项就 ok=false（整张作废，不是跳过那一项）
function parseHosts(raw) {
  const s = String(raw === undefined || raw === null ? '' : raw).trim();
  if (!s) return { ok: false, empty: true, hosts: [] };
  if (!ASCII_RE.test(s.replace(/[\s,;]+/g, ''))) return { ok: false, hosts: [] };
  const hosts = s.split(/[\s,;]+/).filter(Boolean).map(x => x.toLowerCase());
  if (!hosts.length || !hosts.every(labelsOk)) return { ok: false, hosts: [] };
  return { ok: true, hosts: hosts };
}
function hostAllowed(host, hosts) {
  const h = String(host || '');
  if (!labelsOk(h)) return false;
  const l = h.toLowerCase();
  return (hosts || []).some(w => l === w || l.slice(-(w.length + 1)) === '.' + w);
}
// 校验一个地址：原文必须全是 ASCII 可见字符、https、无账号口令、端口只许默认、主机名在白名单。返回 URL 对象或 null
function checkUrl(u, hosts) {
  const s = String(u || '');
  if (!ASCII_RE.test(s)) return null;
  let x;
  try { x = new URL(s); } catch (e) { return null; }
  if (x.protocol !== 'https:' || x.username || x.password || (x.port && x.port !== '443')) return null;
  if (!hostAllowed(x.hostname, hosts)) return null;
  return x;
}

// ---------- L403 配置：地址固定在环境变量，调用方不能传 ----------
// state：off＝未配置（整个功能不跑，不报错）；bad＝配置有误（白名单作废、地址不在白名单）；ok
function config(env) {
  const e = env || process.env;
  const url = String(e[CFG.URL_ENV] || '').trim();
  const hs = String(e[CFG.HOSTS_ENV] || '').trim();
  if (!url || !hs) return { state: 'off' };
  const h = parseHosts(hs);
  if (!h.ok) return { state: 'bad', why: '域名白名单不合规' };
  const x = checkUrl(url, h.hosts);
  if (!x) return { state: 'bad', why: '抓取地址不合规或不在白名单' };
  return { state: 'ok', url: x.href, hosts: h.hosts, source: x.hostname.toLowerCase() };
}

// ---------- 取回 ----------
function isPrivateIp(ip) {
  const s = String(ip || '').toLowerCase();
  if (s.indexOf(':') >= 0) return s === '::1' || s === '::' || /^f[cd]/.test(s) || /^fe[89ab]/.test(s) || /^::ffff:/.test(s) && isPrivateIp(s.slice(7));
  const p = s.split('.').map(Number);
  if (p.length !== 4 || p.some(n => !(n >= 0 && n <= 255))) return true;
  return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127);
}
// 真实请求（演练里换成桩）：一次一跳，不自动跟跳转；解析到内网地址的拒；正文读到 MAX_CHARS 就停并标截断
function httpGet(urlObj) {
  const https = require('https'), dns = require('dns');
  return new Promise((resolve, reject) => {
    let done = false;
    const fin = (f, v) => { if (!done) { done = true; f(v); } };
    const req = https.request({
      protocol: 'https:', hostname: urlObj.hostname, port: 443, path: urlObj.pathname + urlObj.search, method: 'GET',
      headers: { accept: 'text/plain, */*', 'user-agent': 'sjgm-market-ref/1' }, timeout: TIMEOUT_MS,
      lookup: (host, opts, cb) => dns.lookup(host, opts, (err, addr, fam) => {
        const list = Array.isArray(addr) ? addr.map(a => a.address) : [addr];
        if (!err && list.some(isPrivateIp)) return cb(new Error('解析到内网地址'));
        cb(err, addr, fam);
      })
    }, res => {
      const st = res.statusCode;
      if (st >= 300 && st < 400) { res.resume(); return fin(resolve, { status: st, location: String(res.headers.location || ''), body: '', cut: false }); }
      res.setEncoding('utf8');
      let body = '', cut = false;
      res.on('data', c => { if (cut) return; body += c; if (body.length > MAX_CHARS) { body = body.slice(0, MAX_CHARS); cut = true; req.destroy(); fin(resolve, { status: st, body: body, cut: true }); } });
      res.on('end', () => fin(resolve, { status: st, body: body, cut: cut }));
      res.on('error', err => fin(reject, err));
    });
    req.on('timeout', () => { req.destroy(); fin(reject, new Error('超时')); });
    req.on('error', err => fin(reject, err));
    req.end();
  });
}
let _get = httpGet;
function _setHttp(fn) { _get = fn || httpGet; }

// 取正文：每一跳（含跳转后的地址）都按白名单校验。成功 { ok:true, body, truncated }，失败 { ok:false, why }
async function fetchBody(cfg, get) {
  const g = get || _get;
  let u = checkUrl(cfg.url, cfg.hosts);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!u) return { ok: false, why: '地址不在白名单' };
    let r;
    try { r = await Promise.race([g(u), new Promise((_, rej) => setTimeout(() => rej(new Error('超时')), TIMEOUT_MS + 2000).unref())]); }
    catch (e) { return { ok: false, why: '请求失败：' + String((e && e.message) || e).slice(0, 60) }; }
    if (!r || typeof r.status !== 'number') return { ok: false, why: '响应不明' };
    if (r.status >= 300 && r.status < 400) {
      let nx = null;
      try { nx = new URL(String(r.location || ''), u); } catch (e) { nx = null; }
      u = nx ? checkUrl(nx.href, cfg.hosts) : null;   // 跳转后的地址同样按白名单校验
      if (!u) return { ok: false, why: '跳转到白名单之外' };
      continue;
    }
    if (r.status !== 200) return { ok: false, why: '状态码 ' + r.status };
    if (typeof r.body !== 'string') return { ok: false, why: '响应不是文本' };
    let body = r.body, cut = !!r.cut;
    if (body.length > MAX_CHARS) { body = body.slice(0, MAX_CHARS); cut = true; }   // L404 字数上限（桩或平台没替我们截时这里再截一次）
    return { ok: true, body: body, truncated: cut };
  }
  return { ok: false, why: '跳转次数超限' };
}

// ---------- 解析：非预期格式返回 null ----------
function parseQuotes(body, truncated) {
  let lines = String(body || '').replace(/^﻿/, '').split(/\r?\n/);
  if (truncated) lines = lines.slice(0, -1);   // 被截断时最后一行可能只有半截，丢掉
  const rows = [], seen = {};
  let over = false, title = '';
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i].trim();
    if (!ln) continue;
    const tm = /^标题[:：]\s*(.{1,60})$/.exec(ln);   // 问088 L427：可选的一行「标题：…」，页面标题原样存（只存纯文本，≤60 字，不渲染）
    if (tm && !title) { title = tm[1].replace(/[\u0000-\u001f\u007f<>]/g, '').trim(); continue; }
    const m = /^([^,\t，]{1,40})[,\t，]\s*(\d{3,5}(?:\.\d{1,2})?)$/.exec(ln);
    if (!m) return null;
    const spec = m[1].trim();
    const price = Number(m[2]);
    if (!spec || !(price >= PRICE_MIN && price <= PRICE_MAX) || seen[spec]) return null;
    seen[spec] = 1;
    if (rows.length >= MAX_ROWS) { over = true; continue; }
    rows.push({ spec: spec, price: Math.round(price * 100) / 100 });
  }
  if (!rows.length) return null;
  return { rows: rows, truncated: !!truncated || over, title: title };
}

function bjText(ms) { return new Date(ms + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' '); }
function idOf(spec) { return 'q_' + require('crypto').createHash('sha1').update(String(spec)).digest('hex').slice(0, 20); }

// ---------- 读缓存 ----------
async function readCache(db) {
  const r = await db.collection('market_quotes').limit(MAX_ROWS + 20).get();
  return ((r && r.data) || []).filter(x => x && String(x._id || '').indexOf('q_') === 0 && typeof x.spec === 'string' && Number(x.price) > 0)
    .sort((a, b) => String(a.spec).localeCompare(String(b.spec)));
}

// ---------- 抓取并入库（定时触发器和「现在」提问共用） ----------
let _lastTry = 0;   // 本实例最近一次开始抓的时刻（失败也算，防刷；只放内存，失败不写库）
function _reset() { _lastTry = 0; }
// opts：{ db, now, env, get }。返回 { ok, rows, fetchedAt, truncated } 或 { ok:false, why, off?, cooling? }
async function refresh(opts) {
  const o = opts || {};
  const now = typeof o.now === 'number' ? o.now : Date.now();
  try {
    const cfg = config(o.env);
    if (cfg.state === 'off') return { ok: false, off: true, why: '未配置' };
    if (cfg.state === 'bad') { console.error('[market] 配置有误，不抓：' + cfg.why); return { ok: false, bad: true, why: cfg.why }; }
    let newest = 0;
    const prev = {};   // 问088 L427：上一版各规格的价，写新价时存成 prevPrice（页面「较上期」）
    try { (await readCache(o.db)).forEach(x => { newest = Math.max(newest, Number(x.fetchedAt || 0)); prev[x.spec] = Number(x.price); }); } catch (e) { newest = 0; }
    if (now - Math.max(_lastTry, newest) < COOLDOWN_MS) return { ok: false, cooling: true, why: '冷却中' };
    _lastTry = now;
    const b = await fetchBody(cfg, o.get);
    if (!b.ok) { console.error('[market] 抓取失败（不写库）：' + b.why + '，来源 ' + cfg.source); return { ok: false, why: b.why }; }
    const p = parseQuotes(b.body, b.truncated);
    if (!p) { console.error('[market] 内容格式不符（不写库），来源 ' + cfg.source); return { ok: false, why: '格式不符' }; }
    const batch = 'b' + now;
    const out = p.rows.map(r => ({ _id: idOf(r.spec), spec: r.spec, price: r.price, source: cfg.source, title: p.title || '', prevPrice: prev[r.spec] > 0 ? prev[r.spec] : null, fetchedAt: now, fetchedAtText: bjText(now), truncated: p.truncated, batch: batch }));
    for (let i = 0; i < out.length; i++) {
      const d = Object.assign({}, out[i]); delete d._id;
      await o.db.collection('market_quotes').doc(out[i]._id).set({ data: d });
    }
    return { ok: true, rows: out, fetchedAt: now, truncated: p.truncated };
  } catch (e) {
    console.error('[market] 抓取异常（不写库）：' + String((e && e.message) || e).slice(0, 80));
    return { ok: false, why: '异常' };
  }
}

// ---------- AI 工具 getMarketRef ----------
function money2(n) { return (Math.round(Number(n) * 100) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
// args：{ spec?, fresh? }（fresh＝问「现在／当前／实时」）。deps：{ db, now, env, get, normSpec }
async function ask(me, args, deps) {
  const d = deps || {}, a = args || {};
  if (!me || ROLES.indexOf(me.role) < 0) return { text: '这一项看不了。', table: [], refused: true };
  const cfg = config(d.env);
  if (cfg.state === 'off') return { text: '参考行情未配置。', table: [], data: { unconfigured: true } };
  if (cfg.state === 'bad') return { text: '参考行情暂不可用。', table: [], data: { unavailable: true } };
  const fresh = a.fresh === true || a.fresh === 'true';
  let note = '';
  let rows = null;
  if (fresh) {
    const r = await refresh({ db: d.db, now: d.now, env: d.env, get: d.get });
    if (r.ok) { rows = r.rows; note = '已重新抓取。'; }
    else if (r.cooling) note = '刚抓取过，冷却中，用的是缓存。';
    else note = '重新抓取没成功，用的是缓存。';
  }
  if (!rows) {
    try { rows = await readCache(d.db); }
    catch (e) { console.error('[market] 读缓存失败', String((e && e.message) || e).slice(0, 80)); return { text: '参考行情暂时读不出，请稍后再问。', table: [], data: { unavailable: true } }; }
  }
  const ns = d.normSpec || (x => String(x || ''));
  const want = a.spec ? ns(a.spec) : '';
  if (want) rows = rows.filter(x => ns(x.spec) === want);
  if (!rows.length) return { text: (want ? '没有 ' + want + ' 的参考行情。' : '还没有抓到参考行情。') + note, table: [], data: { empty: true } };
  const at = rows.reduce((m, x) => Math.max(m, Number(x.fetchedAt || 0)), 0);
  const cut = rows.some(x => x.truncated === true);
  return {
    text: '参考行情（外网抓取，不是指导价），获取于 ' + bjText(at) + '。' + note + (cut ? '内容已截断，可能不全。' : ''),
    table: rows.slice(0, 20).map(x => ({ 规格: x.spec, '参考价（元/吨）': money2(x.price), 获取时刻: x.fetchedAtText || bjText(Number(x.fetchedAt || 0)), 已截断: x.truncated === true ? '是' : '否' })),
    more: rows.length > 20 ? { total: rows.length, shown: 20 } : undefined,
    data: { reference: true, fetchedAt: at, truncated: cut },
    c88: want ? { lvl: require('./cards88.js').marketLvl(rows, want) } : undefined   // 问088 L414：问到单个规格时带来源级别行（级别按来源域名登记，没登记按媒体转载）
  };
}

module.exports = { COLL, CFG, MAX_CHARS, MAX_ROWS, COOLDOWN_MS, ROLES, parseHosts, hostAllowed, checkUrl, config, isPrivateIp, fetchBody, parseQuotes, readCache, refresh, ask, money2, bjText, _setHttp, _reset };
