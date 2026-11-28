// 问981：Muse 推送专家观点的接收与校验（纯函数＋注入依赖）。问1155：不再用混元提炼，summary／org／direction／publishedAt 全由 Muse 研判后随请求给。
// 链路：钥匙比对 → 字段（八项必填）→ 去重 → 限流 → 程序七条校验 → 上架 expert_views／退回 expert_rejected。
// 钥匙只从环境变量 EXPERT_INGEST_KEY 读（由用户在控制台设置），本文件不含任何钥匙值。云函数不主动访问任何第三方站点。
'use strict';
const crypto = require('crypto');
const EC = require('./ensurecol.js');   // 问1019：集合还没建时首次写库前自动建（照 api/ensurecol.js 的写法，本文件夹放一份）
const VIEWS = 'expert_views', REJECTED = 'expert_rejected', COUNTER = 'expert_ingest_cnt';
const DAY_MAX = 30, TEXT_CUT = 20000, SUMMARY_MAX = 40, EXCERPT = 500, TTL_MS = 7 * 24 * 3600 * 1000;
const DIRS = ['涨', '跌', '持平', '不明'];
const sha1 = s => crypto.createHash('sha1').update(String(s)).digest('hex');
const p2 = n => ('0' + n).slice(-2);
const dayOf = ms => { const d = new Date(ms + 8 * 3600000); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()); };
const clean = (s, n) => String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const len = s => Array.from(String(s || '')).length;

// 钥匙：定长摘要后常量时间比较；环境变量没设一律不认
function keyOk(got, want) {
  if (!want || !got) return false;
  const a = crypto.createHash('sha256').update(String(got)).digest(), b = crypto.createHash('sha256').update(String(want)).digest();
  return crypto.timingSafeEqual(a, b);
}
// url 去掉参数（? 与 # 之后）、统一小写主机、去末尾斜杠后取哈希
function normUrl(u) {
  const s = String(u || '').trim().replace(/[?#].*$/, '');
  const m = s.match(/^(https?:\/\/)([^/]+)(.*)$/i);
  if (!m) return s;
  return (m[1] + m[2]).toLowerCase() + m[3].replace(/\/+$/, '');
}
const urlHash = u => sha1(normUrl(u)).slice(0, 24);
// 照问979：mp.weixin.qq.com 是公众号，其余网页
const kindOf = u => /^https:\/\/mp\.weixin\.qq\.com(\/|$)/i.test(String(u || '').trim()) ? '公众号' : '网页';

// 发布时间：ISO（含时区）或 YYYY-MM-DD（按北京时间当天 0 点）；认不出回 0
function parseWhen(v) {
  const s = String(v === undefined || v === null ? '' : v).trim();
  if (!s) return 0;
  let m = s.match(/^(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]) - 8 * 3600000;
  if (/^20\d{2}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s)) {
    const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(s);
    const t = Date.parse(hasZone ? s.replace(' ', 'T') : s.replace(' ', 'T') + '+08:00');
    return isFinite(t) ? t : 0;
  }
  return 0;
}

// 摘要里出现的数字（含小数、千分位、百分号前的数）必须能在正文里找到原样
function numbersOf(s) { return String(s || '').match(/\d[\d,]*(?:\.\d+)?/g) || []; }

// 问1072／问1075-06／08：org 必须是机构名，不能是作者人名。通用判法，不按具体人名写特判。
// 三档：org（含多字机构词尾／已知机构简称／与站点名互含／5 字以上长名）→ 原样保留；
//       person（2～3 个汉字、首字是常见姓、又不是已知机构）→ 确认是人名，按站点自家栏目署名退回站点名；
//       unsure（4 字汉字名、英文人名式等判不准）→ 保留原 org 并标「待核」，不拿站点名顶替成与署名不符。
// 词尾只收多字词（单字「院所局委部厅会社台报刊站团厂网」不算机构词尾：赵会、高台之类人名不放行）。
const ORG_TAIL = /(公司|集团|研究院|研究所|研究中心|研究部|研究室|中心|协会|学会|商会|银行|证券|期货|基金|信息|咨询|传媒|媒体|交易所|大学|学院|事务所|办公室|总部|分部|公会|联合会|钢铁网|资讯网|信息网)$/;
// 已知机构简称表：钢厂、资讯站、券商期货研究所；中文子串匹配，英文按单词边界（免得 Windy Smith 命中 Wind）
const ORG_KNOWN_CN = /(中钢协|钢联|兰格|西本|钢之家|钢银|找钢|建龙|宝武|鞍钢|首钢|河钢|沙钢|我的钢铁|国泰君安|中信建投|中信期货|中信证券|五矿经易|五矿期货|永安期货|华泰期货|华泰证券|海通期货|海通证券|招商证券|银河期货|银河证券|广发期货|广发证券|申万期货|申万宏源|东证期货|国信期货|国信证券|方正中期|光大期货|光大证券|兴业期货|兴业证券|格林大华|新湖期货|南华期货|瑞达期货|平安期货|平安证券|长江期货|长江证券|东吴期货|东吴证券|倍特期货|混沌天成|大地期货|冠通期货|铜冠金源|宏源期货|金瑞期货|一德期货|中粮期货|国海良时|建信期货|浙商期货|国联期货|财达期货|山金期货|上海钢联|钢联数据|冶金工业|钢铁协会|发改委|统计局|海关总署|央行|华泰|海通|广发|申万|东证|国信|光大|兴业|中信|五矿|银河|平安|长江|东吴|南华|永安|新湖|瑞达|招商)/;
const ORG_KNOWN_EN = /\b(Mysteel|SMM|Wind|Bloomberg|Reuters|Platts|Argus|CRU|WSA|LME|SHFE|Fastmarkets)\b/i;
const knownOrg = s => ORG_KNOWN_CN.test(s) || ORG_KNOWN_EN.test(s);
// 常见姓（单姓＋复姓首字）；只在 2～3 个汉字时用来「确认」人名
const SURNAMES = '王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾萧田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤常温康施文牛樊葛邢安齐易乔伍庞颜倪庄聂章鲁岳翟殷詹申欧耿关兰焦俞左柳甘祝包宁尚符舒阮柯纪梅童凌毕单季裴霍涂成苗谷盛曲翁冉骆蓝路游辛靳管柴蒙鲍华喻祁蒲房滕屈饶解牟艾尤阳时穆农司卓古吉缪简车项连芦麦褚娄窦戚岑景党宫费卜冷晏席卫米柏宗瞿桂全佟应臧闵苟邬边卞姬师和仇栾隋甄商刁';
const isChn = s => /^[\u4e00-\u9fa5·]+$/.test(s);
function orgKind(org, siteName) {
  const o = String(org || '').trim(), site = String(siteName || '').trim();
  if (!o) return 'empty';
  if (ORG_TAIL.test(o) || knownOrg(o)) return 'org';
  if (site && (site.indexOf(o) >= 0 || o.indexOf(site) >= 0) && !(isChn(o) && o.length <= 4 && SURNAMES.indexOf(o[0]) >= 0)) return 'org';
  if (isChn(o) && o.length >= 2 && o.length <= 3 && SURNAMES.indexOf(o[0]) >= 0) return 'person';   // 确认人名
  if (isChn(o) && o.length === 4) return 'unsure';                      // 4 字汉字：可能是机构简称也可能是复姓人名，判不准
  if (/^[A-Za-z][A-Za-z.'-]*(\s+[A-Za-z][A-Za-z.'-]*){1,2}$/.test(o) && !/(Inc|Ltd|Corp|Co|Group|Bank|Research|Institute|Securities|Capital|Steel|Association)\b/i.test(o)) return 'unsure';   // 英文人名式
  if (isChn(o) && o.length <= 3) return 'unsure';                       // 2～3 字、首字不是常见姓：判不准
  return 'org';                                                         // 5 字以上长名等：照问1072 放行
}
const orgOk = (org, siteName) => orgKind(org, siteName) !== 'person' && orgKind(org, siteName) !== 'empty';
// 校验：返回 { ok, row } 或 { ok:false, rule, reason }。六条：1 四项有值 2 ≤40 字 3 七天内且不晚于收到 4 日期以 Muse 为准、冲突退回 5 数字原样 6 kind 按 url
function check(r, got, now) {
  const museMs = parseWhen(r.publishedAt);
  if (r.publishedAt && !museMs) return { ok: false, rule: 4, reason: 'Muse 给的发布时间格式认不出' };
  const pubAt = museMs;
  const summary = clean(got && got.summary, 400), org = clean(got && got.org, 60), source = clean(got && got.source, 60) || r.siteName;
  const miss = [];
  if (!summary) miss.push('summary'); if (!org) miss.push('org'); if (!source) miss.push('source'); if (!pubAt) miss.push('publishedAt');
  if (miss.length) return { ok: false, rule: 1, reason: '四项缺：' + miss.join('、') };
  let orgFinal = org, orgCheck = '';
  const kind = orgKind(org, r.siteName);
  if (kind === 'person') {   // 问1072：确认是作者人名 → 按站点自家栏目署名退回站点名；站点名也不是机构名就拒收
    const sk = orgKind(r.siteName, '');   // 站点名自检不走「与站点名互含」
    if (sk === 'org') orgFinal = String(r.siteName).trim();
    else return { ok: false, rule: 7, reason: 'org「' + org + '」不是机构名（像作者人名），站点名「' + r.siteName + '」也认不出机构' };
  } else if (kind === 'unsure') orgCheck = '待核';   // 问1075-06／08：判不准保留原 org、标待核，不拿站点名顶替成与署名不符
  if (len(summary) > SUMMARY_MAX) return { ok: false, rule: 2, reason: '摘要 ' + len(summary) + ' 字，超过 ' + SUMMARY_MAX + ' 字（不截断，退回）' };
  if (pubAt > now) return { ok: false, rule: 3, reason: '发布时间晚于收到时间' };
  if (now - pubAt >= TTL_MS) return { ok: false, rule: 3, reason: '发布时间已超过 7 天' };
  const bad = numbersOf(summary).filter(n => r.text.indexOf(n) < 0);
  if (bad.length) return { ok: false, rule: 5, reason: '摘要里的数字在正文找不到原样：' + bad.join('、') };
  const direction = DIRS.indexOf(got && got.direction) >= 0 ? got.direction : '不明';
  return { ok: true, row: Object.assign({ summary, org: orgFinal, source, publishedAt: pubAt, direction, kind: kindOf(r.url) }, orgCheck ? { orgCheck } : {}) };
}

const res = (code, body) => ({ statusCode: code, headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
function headerOf(h, name) { h = h || {}; const k = Object.keys(h).find(x => x.toLowerCase() === name); return k ? h[k] : ''; }
async function bump(db, day) {   // 当日计数 +1；返回加之前的数
  const c = db.collection(COUNTER);
  let n = 0;
  try { n = Number(((await c.doc(day).get()).data || {}).n) || 0; } catch (e) { n = 0; }
  await EC.withCol(db, COUNTER, function () { return c.doc(day).set({ data: { n: n + 1, day } }); });
  return n;
}
// 问1066：Muse 推送行情数据点（kind:"data"）。不走混元、不提炼，字段校验后原样入 market_data；同 metric+region+spec+asOf 算重复。
const DATA = 'market_data';
const METRICS = ['rb_futures_close', 'rb_futures_oi', 'ore_62', 'coke', 'coking_coal', 'scrap', 'mysteel_social_stock', 'mysteel_mill_stock', 'apparent_demand', 'output', 'bf_rate', 'eaf_rate', 'spot_price', 'mill_adjust', 'deal_volume', 'policy'];
const realDay = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); if (!m) return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]; };
async function handleData(b, d, now) {
  const bad = msg => res(400, { ok: false, error: msg });
  const metric = String(b.metric || '');
  if (METRICS.indexOf(metric) < 0) return bad('metric 不在允许清单');
  const region = clean(b.region, 20), spec = clean(b.spec, 40), unit = clean(b.unit, 20), source = clean(b.source, 60), asOf = String(b.asOf || '').trim();
  if (!realDay(asOf)) return bad('asOf 要是 YYYY-MM-DD 的真实日期');
  if (!source) return bad('缺字段：source');
  const link = String(b.url || '').trim();
  if (!/^https:\/\/[^\s/]+/i.test(link) || /[\s<>"']/.test(link) || link.length > 500) return bad('url 要是 https 链接');
  let value;
  if (metric === 'policy') {
    value = clean(b.value, 2000);
    if (!value) return bad('policy 的 value 要写原文要点');
  } else {
    if (typeof b.value !== 'number' || !isFinite(b.value)) return bad('value 要是数字');
    if (!unit) return bad('缺字段：unit');
    value = b.value;
  }
  const id = sha1([metric, region, spec, asOf].join('|')).slice(0, 24), db = d.db;
  let hit = false;
  try { hit = !!(await db.collection(DATA).doc(id).get()).data; } catch (e) { hit = false; }
  if (hit) return res(200, { ok: true, duplicate: true });
  await EC.withCol(db, DATA, function () { return db.collection(DATA).doc(id).set({ data: { metric, region, spec, value, unit, asOf, source, url: link, createdAt: now } }); });
  return res(200, { ok: true, kind: 'data' });
}
// 问1131：Muse 推送山西钢厂热点新闻（kind:"news"）。不走混元、不提炼，字段校验后原样入 market_news；同 url＋title 算重复。
// 字段：mill／title／summary（≤80 字）／publishedAt／source／url 全必填，缺一条回 400 带原因；publishedAt 同 data 的 asOf，认 YYYY-MM-DD 或带时区 ISO。
const NEWS = 'market_news', NEWS_SUMMARY_MAX = 80, POLICY_SUMMARY_MAX = 120, NEWS_CATS = ['热点', '政策'];   // 问1133：cat 必填，热点（山西钢厂新闻）要点 ≤80 字，政策（国家部委文件，mill＝发文单位）要点 ≤120 字
async function handleNews(b, d, now) {
  const bad = msg => res(400, { ok: false, error: msg });
  const cat = String(b.cat === undefined || b.cat === null ? '' : b.cat).trim();
  if (!cat) return bad('缺字段：cat');
  if (NEWS_CATS.indexOf(cat) < 0) return bad('cat 只能是「热点」或「政策」');
  const mill = clean(b.mill, cat === '政策' ? 40 : 20), title = clean(b.title, 200), summary = clean(b.summary, 400), source = clean(b.source, 60), pubAtRaw = clean(b.publishedAt, 40);   // 问1141：对外字段名统一叫 publishedAt（同观点路由），库里和简报仍存 pubAt
  const docNo = clean(b.docNo, 60);   // 问1139-02：政策文号，选填；有就存、没有不报错
  const miss = [['mill', mill], ['title', title], ['summary', summary], ['publishedAt', pubAtRaw], ['source', source], ['url', String(b.url || '').trim()]].filter(x => !x[1]).map(x => x[0]);
  if (miss.length) return bad('缺字段：' + miss.join('、'));
  const link = String(b.url || '').trim();
  if (!/^https:\/\/[^\s/]+/i.test(link) || /[\s<>"']/.test(link) || link.length > 500) return bad('url 要是 https 链接');
  const imgRaw = String(b.img === undefined || b.img === null ? '' : b.img).trim();   // 问1253：配图选填，只收来源页给的真图 https 地址；没有就不存（页面不出图区、不放占位图）
  if (imgRaw && (!/^https:\/\/[^\s/]+/i.test(imgRaw) || /[\s<>"']/.test(imgRaw) || imgRaw.length > 500)) return bad('img 要是 https 图片链接（没有就不要传）');
  const sMax = cat === '政策' ? POLICY_SUMMARY_MAX : NEWS_SUMMARY_MAX;
  if (len(summary) > sMax) return bad('summary ' + len(summary) + ' 字，超过 ' + sMax + ' 字（不截断，请照原文意思改短重推）');
  const pubAtMs = parseWhen(pubAtRaw);
  if (!pubAtMs) return bad('publishedAt 要是 YYYY-MM-DD 或带时区的 ISO 时间');
  if (pubAtMs > now + 600000) return bad('publishedAt 晚于收到时间');
  const id = sha1(normUrl(link) + '|' + title).slice(0, 24), db = d.db;
  let hit = false;
  try { hit = !!(await db.collection(NEWS).doc(id).get()).data; } catch (e) { hit = false; }
  if (hit) return res(200, { ok: true, duplicate: true });
  await EC.withCol(db, NEWS, function () { return db.collection(NEWS).doc(id).set({ data: Object.assign({ cat, mill, title, summary, pubAt: pubAtRaw, pubAtMs, source, url: link, createdAt: now }, docNo ? { docNo } : {}, imgRaw ? { img: imgRaw } : {}) }); });
  return res(200, { ok: true, kind: 'news', cat });
}
// event：云开发 HTTP 访问服务的入参 { httpMethod, headers, body, isBase64Encoded }；deps：{ db, key, now }（问1155：不再有 hy）
// 问1241：Muse 备份稿。kind:"packs" 取当天备数包（按 aud 取，只读）；kind:"draft" 交一份稿（slot＋doc），先过 gate.check 同一道核再入 brief_draft。
// 沿用本入口的钥匙，不新增钥匙；带 testDate 只读写 test_ 开头的测试集合。判分、入库逻辑在 gate.js／intake.js（和 briefDesk 里逐字相同）。
async function handleBrief(b, d, now) {
  const bad = msg => res(400, { ok: false, error: msg }), G = require('./gate.js'), BI = require('./intake.js');
  const test = b.testDate !== undefined && b.testDate !== null && b.testDate !== '';
  if (test && !realDay(b.testDate)) return bad('testDate 要是 YYYY-MM-DD');
  const day = test ? String(b.testDate) : dayOf(now), dd = BI.fromDb(d.db, EC.withCol);
  if (b.kind === 'packs') {
    if (!G.AUDS[b.aud]) return bad('要写明 aud（all3／trade／cs／hq）');
    const rows = (await dd.list(BI.coll('brief_pack', test), day)).filter(p => p.aud === b.aud && (!b.type || p.type === b.type));
    return res(200, { ok: true, day, items: rows.map(BI.packView) });
  }
  const slot = String(b.slot || '');
  if (!/^[a-z]+_[a-z0-9]+$/.test(slot)) return bad('slot 不对');
  const r = await BI.accept(dd, { test, now, day, slot, writer: 'muse', doc: b.doc });
  return res(200, Object.assign({ ok: true, kind: 'draft' }, r));
}
async function handleInner(event, deps) {
  const d = deps || {}, now = typeof d.now === 'number' ? d.now : Date.now();
  const ev = event || {};
  // 问1154：网关访问日志会原文记请求头，钥匙改放请求体 ingestKey（网关不记请求体）；旧的请求头写法仍认（老调用方过渡），新调用方一律走请求体
  let b = ev.body;
  if (typeof b === 'string') { try { b = JSON.parse(ev.isBase64Encoded ? Buffer.from(b, 'base64').toString('utf8') : b); } catch (e) { b = null; } }
  const gotKey = headerOf(ev.headers, 'x-ingest-key') || (b && typeof b === 'object' ? String(b.ingestKey || '') : '');
  if (!keyOk(gotKey, d.key)) return res(401, { ok: false, error: '钥匙不对' });
  if (String(ev.httpMethod || 'POST').toUpperCase() !== 'POST') return res(405, { ok: false, error: '只收 POST' });
  if (!b || typeof b !== 'object') return res(400, { ok: false, error: '请求体要是 JSON' });
  if (b.ingestKey !== undefined) { b = Object.assign({}, b); delete b.ingestKey; }   // 钥匙不进后面任何落库、回显
  if (b.kind === 'health') return res(200, await require('./health.js').check(d.db, now));   // 问1302-03：只读自检，不记数、不写库
  if (b.kind === 'data') return handleData(b, d, now);
  if (b.kind === 'packs' || b.kind === 'draft') return handleBrief(b, d, now);   // 问1241：凌晨写稿的 Muse 备份稿，另走一支，观点、数据、新闻链路一字未动
  if (b.kind === 'news') return handleNews(b, d, now);   // 问1131：热点新闻另走一支，观点链路一字未动   // 问1066：行情数据点另走一支，下面观点链路一字未动
  const url = String(b.url || '').trim();
  if (!/^https:\/\/[^\s/]+/i.test(url) || /[\s<>"']/.test(url) || url.length > 500) return res(400, { ok: false, error: 'url 要是 https 链接' });
  const r = { url, siteName: clean(b.siteName, 40), title: clean(b.title, 200), text: String(b.text || '').slice(0, TEXT_CUT), publishedAt: clean(b.publishedAt, 40), author: clean(b.author, 40), summary: clean(b.summary, 400), org: clean(b.org, 60), direction: clean(b.direction, 10), source: clean(b.source, 60) };
  const miss = ['siteName', 'title', 'text', 'summary', 'org', 'publishedAt'].filter(k => !String(r[k]).trim());
  if (miss.length) return res(400, { ok: false, error: '缺字段：' + miss.join('、') });
  if (DIRS.indexOf(r.direction) < 0) return res(400, { ok: false, error: r.direction ? 'direction 只收 涨／跌／持平／不明' : '缺字段：direction' });   // 问1155／问1156：direction 必填且只收四个值
  const id = urlHash(url), db = d.db;
  for (const coll of [VIEWS, REJECTED]) {
    let hit = false;
    try {
      const got0 = (await db.collection(coll).doc(id).get()).data;
      hit = !!got0;
      // 问985：被拒记录只挡当天（北京时间），次日同一 url 可改后重推；在架的永远算重复
      if (hit && coll === REJECTED && dayOf(Number(got0.createdAt) || 0) !== dayOf(now)) hit = false;
    } catch (e) { hit = false; }
    if (hit) return res(200, { ok: true, duplicate: true });
  }
  const before = await bump(db, dayOf(now));
  if (before >= DAY_MAX) return res(429, { ok: false, error: '今天已收满 ' + DAY_MAX + ' 条' });
  const got = { summary: r.summary, org: r.org, source: r.source || r.siteName, publishedAt: r.publishedAt, direction: r.direction };   // 问1155：Muse 自己研判好的，原样交 check()，不过混元
  const base = { url, urlHash: id, kind: kindOf(url), siteName: r.siteName, title: r.title, createdAt: now, by: 'Muse' };
  const v = check(r, got, now);
  if (!v.ok) {
    await EC.withCol(db, REJECTED, function () { return db.collection(REJECTED).doc(id).set({ data: Object.assign({}, base, { rule: v.rule, reason: v.reason, got: { summary: clean(got.summary, 200), org: clean(got.org, 60), publishedAt: clean(got.publishedAt, 40) }, excerpt: r.text.slice(0, 200) }) }); });   // 问1155：必填字段缺了在前面就 400 并写明缺哪项，rule 1 退回不再会从请求走到
    return res(200, { ok: true, rejected: true, rule: v.rule, reason: v.reason });
  }
  await EC.withCol(db, VIEWS, function () { return db.collection(VIEWS).doc(id).set({ data: Object.assign({}, base, v.row, { status: '在架', offBy: '', offAt: 0, excerpt: r.text.slice(0, EXCERPT) }) }); });
  return res(200, { ok: true, status: '在架' });
}
// 问1019：建集合失败回 500 并写明原因，不当成功
async function handle(event, deps) {
  try { return await handleInner(event, deps); }
  catch (e) { if (e && e.colCreateFailed) return res(500, { ok: false, error: e.userMsg || e.message }); throw e; }
}
module.exports = { DATA, NEWS, NEWS_CATS, NEWS_SUMMARY_MAX, POLICY_SUMMARY_MAX, METRICS, orgOk, orgKind, VIEWS, REJECTED, COUNTER, DAY_MAX, TEXT_CUT, SUMMARY_MAX, TTL_MS, keyOk, normUrl, urlHash, kindOf, parseWhen, numbersOf, check, handle };
