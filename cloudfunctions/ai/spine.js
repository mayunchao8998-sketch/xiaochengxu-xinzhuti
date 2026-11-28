// -*- coding: utf-8 -*-
// 问620／问717 阶段二第2项：固定流程主干——先一次短模型调用「看懂问题」，程序按路并行取数，模型只写 1～2 句判断。
// 为什么：捷径（正则认问法）绕过模型理解、断上文，一变说法就不中、又加一条正则（恶性循环）。主干改成「模型只管看懂，取数、权限、数字全归程序」。
// 分工：
//   模型（看懂）只输出 {路, 对象, 时间, 口径, 缺什么} 五个短字段，不带工具、不写回答；
//   程序（plan）把「路」映射到固定取数（Promise.all 并行，仍走 index.js 的预取通道＝runTool：工具白名单、岗位权限、三家隔离、钱字段闸一律不绕过），
//     规格、单号、日期都由程序从原问句里抽或算，模型给的对象／时间词只拿来核对，对不上就回落；
//   模型（成文）只拿到取数结果，写 1～2 句判断，数只许来自取数结果（沿用核数闸 finalgate／fabgate，本模块不改）。
// 回落：开关没开、看懂失败（超时、报错、不是 JSON、字段不合法）、路是「其他」、缺东西、问句带范围词／人名／成本词／导出词／对比研判词、
//   任一取数没有可用结果——一律返回 null，由调用方走原来的预取判断（preroute.pick）和原两轮流程，不报错、不留脏记录。
// 开关：环境变量 AI_SPINE=1 才启用，缺省＝关＝完全旧行为（云函数新旧版本兼容已部署前端：本模块不改任何入参出参）。
// 本模块纯函数＋一次 llm.chat，不读库；只收六路（调价历史〔问726 第一优先〕、库存、价格、销量、经营、待审、单据状态），其余交旧路径。
// 调价历史另有「直出入口」directPriceHistory：点快捷入口时规格、时间段由前端选定，不经看懂问题的模型调用。
'use strict';

const PR = require('./preroute.js');

const ROUTES = ['调价历史', '库存', '价格', '销量', '经营', '待审', '单据状态', '其他'];
const BUDGET_MS = 5000;        // 看懂问题最多等 5 秒，超了回落
const MIN_LEFT_MS = 8000;      // 总预算剩不到 8 秒就不开这一调用（还要留成文）。问1020-02：问1013 把 FAST 总预算封到 12 秒后原 12 秒门槛永远过不去，主干开了也跑不起来
const FIELD_MAX = 40;
const TAIL = '\n（回答只写 1～2 句判断，先给结论；数字只能用上面查到的，没有的不要编。）';

const SYSTEM = '【看懂问题】只做一件事：读懂用户最后这句话（可结合上文），输出一行 JSON，不要解释，不要回答问题。'
  + '字段：路（调价历史＝一段时间的调价、涨跌、走势；价格＝今天的价；库存、销量、经营、待审、单据状态、其他，八选一，拿不准写其他）；对象（问的规格或事物，没有就空）；'
  + '时间（原话里的时间词，没有就空）；口径（原话里带的口径词，如进价、含运费，没有就空）；缺什么（要答还缺的必要信息，不缺就空）。'
  + '只抄原话里有的词，不推断，不编。';

const enabled = () => process.env.AI_SPINE === '1';

const clip = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

// 给「看懂」的输入：当前问句＋最近几句上文（每句截短）
function userOf(q, history) {
  const h = (Array.isArray(history) ? history : []).slice(-4).map(m => (m && m.role === 'user' ? '用户：' : '助手：') + clip(m && m.content, 60)).filter(x => x.length > 4);
  return (h.length ? '上文：\n' + h.join('\n') + '\n' : '') + '当前问句：' + clip(q, 120);
}

// 严格解析：必须是对象、路在七选一、五个字段都是不超过 40 字的字符串（缺省按空），否则 null
function parse(text) {
  let j = null;
  try { j = require('./llm.js').pickJson(text); } catch (e) { j = null; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const route = j['路'], f = k => (j[k] == null ? '' : j[k]);
  if (typeof route !== 'string' || ROUTES.indexOf(route.trim()) < 0) return null;
  const obj = f('对象'), tm = f('时间'), cal = f('口径'), miss = f('缺什么');
  if ([obj, tm, cal, miss].some(x => typeof x !== 'string' || x.length > FIELD_MAX)) return null;
  return { route: route.trim(), obj: obj.trim(), time: tm.trim(), caliber: cal.trim(), missing: miss.trim() };
}

// 一次「看懂」调用：成功返回 { und, call }，任何失败返回 { fail: 原因 }。超 5 秒、预算不足都算失败。
async function understand(llm, q, history, deadline) {
  const left = deadline ? deadline - Date.now() : Infinity;
  if (left < MIN_LEFT_MS) return { fail: '预算不足' };
  let timer = null;
  try {
    const r = await Promise.race([
      llm.chat({ system: SYSTEM, user: userOf(q, history), maxTokens: 120, temperature: 0, deadline: Math.min(deadline || Infinity, Date.now() + BUDGET_MS) }),
      new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('SPINE_TIMEOUT')), BUDGET_MS); })
    ]);
    const und = parse(r && r.text);
    const call = { source: 'spine', provider: r && r.provider, model: r && r.model, ms: r && r.ms, tokens: r && r.usage ? (r.usage.total_tokens || 0) : 0, prompt: clip(userOf(q, history), 400), output: clip(r && r.text, 300) };
    return und ? { und, call } : { fail: '字段不合法', call };
  } catch (e) {
    return { fail: /SPINE_TIMEOUT/.test(String(e && e.message)) ? '超时' : '调用失败' };
  } finally { if (timer) clearTimeout(timer); }
}

const stripSpec = s => String(s || '').replace(/[Φφ]?\s*\d{2}\s*[×xX*乘]\s*\d{4,5}(?!\d)/, '');
const EXPORT_RE = /导出|导成|表格|下载|[Ee]xcel|发我文件/;
// 指代句：以「那／换成／再看／还有」起头，或以「呢」收尾，且很短（时间段另由 periodOf 认）
const REF_RE = /^(那|换成|换到|再看|再查|还有|改成)|呢$/;
const PRICE_HIST = /昨天|前天|上周|上个?月|最近|走势|涨跌|变动|调价|历史|哪天/;

// ---- 调价历史：时间段由程序解析（模型只给词，不给日期） ----
const core = require('./core.js');
const PH_MAX_DAYS = 366;
const PERIOD_KEYS = ['今天', '昨天', '近7天', '近30天', '近90天', '近半年', '本周', '上周', '本月', '上月', '今年'];
const UNPARSED_TIME = /去年|前年|季度|上上|年初|\d{4}年|前天|上半年|下半年|这几天|前几天|前阵子|这段时间|近期|最近一段/;
const CN = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const numOf = x => (/^\d+$/.test(x) ? Number(x) : CN[x] || 0);
const validYmd = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
const pad = n => (n < 10 ? '0' : '') + n;
function defaultPeriod(today) { return { rg: [core.ymdAdd(today, -29), today], label: '近 30 天（没说时间，按默认口径）' }; }
// 返回 { rg:[起,止], label }；认不出且问句里有时间词返回 false；没有时间词返回 null
function periodOf(text, today, A) {
  const s = String(text || '').replace(/\s/g, '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today || ''))) return false;
  const mk = (a, b, label) => (a <= b && (new Date(b) - new Date(a)) / 86400000 + 1 <= PH_MAX_DAYS ? { rg: [a, b], label: label + '（' + a + ' 至 ' + b + '）' } : false);
  const Y = Number(today.slice(0, 4));
  let m = s.match(/(\d{1,2})月(\d{1,2})[日号]?(?:到|至|—|-|~|－)(?:(\d{1,2})月)?(\d{1,2})[日号]?/);
  if (m) {
    const m1 = Number(m[1]), d1 = Number(m[2]), m2 = m[3] ? Number(m[3]) : m1, d2 = Number(m[4]);
    let y1 = Y; if (!validYmd(y1, m1, d1)) return false;
    if (y1 + '-' + pad(m1) + '-' + pad(d1) > today) y1 -= 1;
    let y2 = y1; if (m2 < m1) y2 += 1; if (!validYmd(y2, m2, d2)) return false;
    let e = y2 + '-' + pad(m2) + '-' + pad(d2); if (e > today) e = today;
    return mk(y1 + '-' + pad(m1) + '-' + pad(d1), e, '你说的区间');
  }
  if (/今天|今日|今儿/.test(s) && !/昨/.test(s)) return mk(today, today, '今天');
  if (/昨天|昨日/.test(s)) { const y = core.ymdAdd(today, -1); return mk(y, y, '昨天'); }
  m = s.match(/(?:近|最近|过去)(\d{1,3})天/);
  if (m && Number(m[1]) >= 1) return mk(core.ymdAdd(today, -(Number(m[1]) - 1)), today, '近 ' + Number(m[1]) + ' 天');
  m = s.match(/(?:近|最近|过去)([一二两三四五六\d])个?月/);
  if (m && numOf(m[1]) > 1) return mk(core.ymdAdd(today, -(numOf(m[1]) * 30 - 1)), today, '近 ' + numOf(m[1]) + ' 个月');
  if (/近半年|最近半年|过去半年/.test(s)) return mk(core.ymdAdd(today, -179), today, '近半年');
  if (/今年(以来|至今)?/.test(s)) return mk(Y + '-01-01', today, '今年以来');
  const rg = A && typeof A.rangeOf === 'function' ? A.rangeOf(s, today) : null;
  if (rg) { const w = /本月|这个月|这月|当月/.test(s) ? '本月' : /上个?月|上月/.test(s) ? '上月' : /上周|上个星期|上星期|上礼拜/.test(s) ? '上周' : /本周|这周|这一周|这个星期|本星期|这礼拜|这个礼拜/.test(s) ? '本周' : /近一个月|最近一个月|近30天|最近30天|近三十天|最近三十天|过去一个月/.test(s) ? '近 30 天' : '近 7 天'; return mk(rg[0], rg[1], w); }
  return UNPARSED_TIME.test(s) ? false : null;
}
const phTail = label => '\n（第一句先写明口径：按' + label + '。只写一句判断，数字只能用上面表里和文字里的；没有数据就照实说没有。）';
function phPlan(spec, per, defaulted) {
  return { id: 'spine-priceHistory', calls: [{ tool: 'getPriceHistory', args: { spec, from: per.rg[0], to: per.rg[1] } }], tail: phTail(per.label), period: per.label, defaulted: !!defaulted };
}
// 直出入口（问726）：点快捷入口时规格、时间段键由前端选定，程序直接组取数计划，不经「看懂问题」的模型调用。
// o：{ role, allowed, today, asst, spec, period }；period 取 PERIOD_KEYS 之一，不给＝近 30 天默认口径。不合法／岗位没有该工具返回 null。
function directPriceHistory(o) {
  o = o || {};
  if (!enabled() || o.role === 'guest' || !Array.isArray(o.allowed) || o.allowed.indexOf('getPriceHistory') < 0 || !o.asst || typeof o.asst.specOf !== 'function') return null;
  const spec = o.asst.specOf(String(o.spec || ''));
  if (!spec) return null;
  if (o.period == null || o.period === '') return phPlan(spec, defaultPeriod(o.today), true);
  if (PERIOD_KEYS.indexOf(o.period) < 0) return null;
  const per = periodOf(o.period === '近半年' ? '近半年' : o.period, o.today, o.asst);
  return per ? phPlan(spec, per, false) : null;
}

// 路 → 固定取数。返回 { id, calls, tail } 或 null（回落）。
// o：{ role, allowed, today, asst, staff }。规格、单号、日期一律从原问句 q 由程序抽，模型给的对象／时间只用来核对。
function plan(und, q, o) {
  o = o || {};
  if (!und || und.route === '其他' || und.missing) return null;
  if (o.role === 'guest' || !Array.isArray(o.allowed)) return null;
  const s = String(q == null ? '' : q).trim();
  if (!s || s.length > 60 || PR.DEEP.test(und.route === '调价历史' ? s.replace(/趋势|走势/g, '') : s) || EXPORT_RE.test(s) || (o.asst && o.asst.EXPORT_RE && o.asst.EXPORT_RE.test(s))) return null;
  const A = o.asst, can = t => o.allowed.indexOf(t) >= 0;
  if (!A || typeof A.specOf !== 'function') return null;
  let spec = A.specOf(s);
  // 问1020-02：指代（「那上周呢」「换成上个月」）只换时间段——规格从上一句用户原话由程序抽（不信模型转述），日期仍由程序 periodOf 换算；
  //   只收调价历史一路、问句本身没有规格且是短的指代句、问句里有程序认得出的时间段才继承，别的一律不继承（回落）。
  if (!spec && und.route === '调价历史' && REF_RE.test(s.replace(/[\s，,。？?！!]/g, '')) && periodOf(s, o.today, A)) {
    const hs = (Array.isArray(o.history) ? o.history : []).filter(m => m && m.role === 'user' && typeof m.content === 'string');
    const last = hs.length ? hs[hs.length - 1].content : '';
    const hsp = last ? A.specOf(clip(last, 120)) : '';
    if (hsp) { spec = hsp; }
  }
  // 模型说的对象是个规格，必须和问句里程序抽到的是同一个；对象有内容、问句里却抽不到规格（说的是品类、人、客户）→ 回落
  if (und.obj) { const so = A.specOf(und.obj); if (!spec || (so && so !== spec)) return null; }
  // 范围词（仓库、单位）：本主干不带 warehouse／unit 参数，回落给原流程
  if (PR.SCOPE_RE.test(s.replace(PR.SCOPE_STRIP, ''))) return null;
  // 问句里带人名（认名层的事）：回落
  if (PR.NAMED_RE.test(stripSpec(s).replace(/[\s，,。？?！!]/g, ''))) return null;
  const needStaff = und.route === '销量' || und.route === '经营' || und.route === '待审';
  if (needStaff) {
    if (!Array.isArray(o.staff) || !o.staff.length) return null;   // 名册没读到＝认不出名字，同预取口径
    try { if (require('./staffq.js').fromQuestion(o.staff, s)) return null; } catch (e) { return null; }
  }
  const today = o.today;
  const rangeFrom = () => {
    const rg = typeof A.rangeOf === 'function' ? (A.rangeOf(s, today) || (und.time ? A.rangeOf(und.time, today) : null)) : null;
    if (rg) return rg;
    if (/今天|今日|今儿/.test(s) || /^今[天日]$/.test(und.time)) return [today, today];
    return null;
  };
  if (und.route === '调价历史') {
    if (!spec) return null;   // 调价历史按规格查，问句里没有规格（品类、泛问）交原流程反问
    if (!can('getPriceHistory')) return null;   // 岗位没有这个工具：回落（越权硬拦在工具侧仍在）
    if (PR.PRICE_COST.test(s.replace(/批次|哪批|上一批/g, '')) && /进价|入库价|采购价|成本/.test(s)) return null;   // 进价走势另有口径，不在这一路
    const p1 = periodOf(s, today, A), p2 = und.time ? periodOf(und.time, today, A) : null;
    const per = p1 === false || p2 === false ? false : (p1 || p2);
    if (per === false) return null;                       // 问句里有程序认不出的时间词（去年、季度…）：不替用户默认
    if (!per && und.time) return null;                    // 模型说有时间词、程序解析不出：回落
    return phPlan(spec, per || defaultPeriod(today), !per);
  }
  if (und.route === '库存') {
    if (!can('getStock')) return null;
    if (und.time || und.caliber) return null;   // 带日期结存、口径的问法交原流程（getStock 的 date 由模型带）
    return { id: 'spine-stock', calls: [{ tool: 'getStock', args: spec ? { spec } : {} }], tail: TAIL };
  }
  if (und.route === '价格') {
    if (!can('getPrices') || !spec) return null;
    if (PR.PRICE_COST.test(s) || PR.PRICE_COST.test(und.caliber) || PRICE_HIST.test(s)) return null;
    if (und.time && !/^(今天|今日|现在|当前|目前)$/.test(und.time)) return null;
    if (/\d/.test(stripSpec(s))) return null;   // 带别的数字（报价、吨数）是算价类
    return { id: 'spine-price', calls: [{ tool: 'getPrices', args: { spec } }], tail: TAIL };
  }
  if (und.route === '销量') {
    if (!can('getSales')) return null;
    const rg = rangeFrom(); if (!rg) return null;
    return { id: 'spine-sales', calls: [{ tool: 'getSales', args: { from: rg[0], to: rg[1] } }], tail: TAIL };
  }
  if (und.route === '经营') {
    if (!can('getBizSummary')) return null;
    const rg = rangeFrom(); if (!rg) return null;
    const calls = [{ tool: 'getBizSummary', args: { start: rg[0], end: rg[1] } }];
    if (can('getSales')) calls.push({ tool: 'getSales', args: { from: rg[0], to: rg[1], format: 'brief' } });
    return { id: 'spine-biz', calls, tail: TAIL };
  }
  if (und.route === '待审') {
    if (!can('getApprovals')) return null;
    if (PR.APPR_PRICE.test(s)) return null;
    return { id: 'spine-approvals', calls: [{ tool: 'getApprovals', args: {} }], tail: TAIL };
  }
  if (und.route === '单据状态') {
    if (!can('getDocStatus')) return null;
    const dm = PR.DOCNO_RE.exec(s);
    if (!dm) return null;   // 单号只认问句里真有的，模型不许编
    return { id: 'spine-docNo', calls: [{ tool: 'getDocStatus', args: { docNo: dm[0] } }], tail: TAIL };
  }
  return null;
}

// 总入口：开了才跑。返回 { plan, call } 或 { fail, call }；调用方把 call 记进 ctx.calls、plan 当预取计划用。
async function run(o) {
  if (!enabled()) return null;
  const u = await understand(o.llm, o.q, o.history, o.deadline);
  if (!u.und) return { fail: u.fail, call: u.call };
  let p = null;
  try { p = plan(u.und, o.q, o); } catch (e) { p = null; }
  return p ? { plan: p, und: u.und, call: u.call } : { fail: '回落：' + u.und.route + (u.und.missing ? '缺' + u.und.missing : ''), und: u.und, call: u.call };
}

module.exports = { PERIOD_KEYS, periodOf, directPriceHistory, ROUTES, SYSTEM, TAIL, BUDGET_MS, MIN_LEFT_MS, enabled, userOf, parse, understand, plan, run };
