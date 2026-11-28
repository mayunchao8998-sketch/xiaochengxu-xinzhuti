// 问1228-04：Claude／Muse 写的日报、周报、行情分析稿的「程序判分」。纯函数，不调模型、不要钥匙。
// 四条（每条一个 id，判分只许更严）：
//   facts   稿里每个数必须出自该家备料 facts（允许按稿里小数位四舍五入对上）；备料外的数判错；日期里的数不在此列，归 date
//   fifo    毛利、货值一律 FIFO：备料必须标 basis:'FIFO'；稿里不许写加权／移动平均等别的成本法；
//           备料 excluded（未批的库存核减、未来单、非 FIFO 的对照数）里的数不许当正文数用（库存在领导审批完才核减；未来单不算在库）
//   book    三家各一本账（自营／集采／本部，按问1232）：稿必须带 book 和受众键，book 要在该受众可看范围内；稿里不许出现别家的名字；不许用别家备料的数
//   banned  禁词：待核、磅差、‰；放账期说法复用 postfix 的禁词表（问1294：只拦山晋自营；集采、本部先货后款放行；没带账的稿归 book 条拒）
//   long    每句 ≤ 40 字
//   date    稿里出现的日期只许是当天（或备料 dates 里列出的周期起止日）；「11-17」这种写法也按日期核
//   spec    稿里的规格号（Φ20、Φ12×12000、盘螺Φ8）必须在规格字典里（cloudfunctions/ai/specs.js；ctx.specs 可换字典），字典里没有的红；规格号不再当数交给 facts（问1228-04-04 分流）
//   total   跨账的合计数必须明写「三家合计」（问1228-04-02：行情分析照问1064 全员看、不隔离，但合计要写明）：备料 ctx.facts['三家合计'] 里的数、或稿带 caliber 写着三家合计，稿里没写「三家合计」就红；写了才许用该合计备料
//   fmt     数字格式（问1305-44）：吨、万元 3 位小数，元 2 位小数并加千分位，不合判错回落、不改写原话
//   eng     稿内不许出英文字段名（trend、dir、chg5、lastDate 之类）；只放行 FIFO 等业务缩写（问1228-04-05）
// 备料形状：ctx.facts[book] = { basis:'FIFO', dates?:['YYYY-MM-DD'], excluded?:{标签:数}, ...任意嵌套的数 }；ctx.day = 当天（北京时间 YYYY-MM-DD）
'use strict';
const PF = require('./postfix.js');
const SP = require('./specs.js');
const BOOKS = ['自营', '集采', '本部'];
const NAMES = { 自营: ['自营', '山晋国贸', '山晋'], 集采: ['集采分公司', '集采'], 本部: ['物资贸易总部', '本部'] };
// 问1232 表：受众键 → 可看的账。运维、杨晓锋、公司领导三家；贸易分公司自营＋本部；集采只集采；本部只本部
const AUDIENCE_BOOKS = { admin: BOOKS, yang: BOOKS, boss: BOOKS, trade: ['自营', '本部'], jicai: ['集采'], benbu: ['本部'] };
const SENT_MAX = 40;
// 问1305-44：数字格式（界面规矩）——吨、万元 3 位小数；元 2 位并加千分位。判分只许更严，格式不合判不合格、走回落链，不改写原话
const FMT_TOK = /\d[\d,]*(?:\.\d+)?/g, FMT_3 = /^(\d{1,3}(,\d{3})+|\d+)\.\d{3}$/, FMT_Y = /^(\d{1,3}(,\d{3})+|\d{1,3})\.\d{2}$/;
const BANNED = /待核|磅差|‰/;
const NON_FIFO = /加权|移动平均|平均成本|月末一次|个别计价|后进先出/;
const FUTURE_WORD = /在库|库存/;
const len = s => Array.from(String(s || '')).length;
const numsIn = t => (String(t === undefined || t === null ? '' : t).replace(/(\d),(?=\d{3}\b)/g, '$1').match(/\d+(?:\.\d+)?/g) || []).map(Number);
const decOf = n => { const m = String(n).match(/\.(\d+)$/); return m ? m[1].length : 0; };
const hit = (n, pool) => { const f = Math.pow(10, decOf(n)); return pool.some(x => x === n || Math.round(x * f) / f === n); };
function flat(o, out) {
  if (typeof o === 'number' && isFinite(o)) out.push(Math.abs(o));
  else if (typeof o === 'string') numsIn(o).forEach(x => out.push(x));
  else if (Array.isArray(o)) o.forEach(x => flat(x, out));
  else if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (k !== 'excluded' && k !== 'dates' && k !== 'basis') flat(o[k], out); });
  return out;
}
const DATE_RES = [/(\d{4})[-年/.](\d{1,2})[-月/.](\d{1,2})日?/g, /(?<!\d)(\d{1,2})月(\d{1,2})日/g, /(?<![\d.\-])(\d{1,2})-(\d{1,2})(?![\d\-])/g];
const SPEC_RE = /(?:盘螺|高线)?[ΦФφ]\s*\d+(?:\.\d+)?(?:\s*[×xX*]\s*\d+)?/g;
const p2 = n => ('0' + n).slice(-2);
function datesOf(text, day) {   // 返回 { found:[YYYY-MM-DD], rest:去掉日期后的正文 }
  const found = []; let rest = String(text || '');
  rest = rest.replace(DATE_RES[0], (m, y, mo, d) => { found.push(y + '-' + p2(mo) + '-' + p2(d)); return ' '; });
  rest = rest.replace(DATE_RES[1], (m, mo, d) => { found.push(String(day).slice(0, 4) + '-' + p2(mo) + '-' + p2(d)); return ' '; });
  rest = rest.replace(DATE_RES[2], (m, mo, d) => (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31) ? (found.push(String(day).slice(0, 4) + '-' + p2(mo) + '-' + p2(d)), ' ') : m);
  return { found, rest };
}
const specsOf = t => (String(t || '').match(SPEC_RE) || []).map(x => SP.normSpec(x));
const noSpec = t => String(t || '').replace(SPEC_RE, ' ').replace(/[A-Za-z][A-Za-z0-9_]*/g, ' ');   // 规格号归 spec、英文词（含 chg5 这类字段名）归 eng，不当数
const restOf = (text, day) => noSpec(datesOf(text, day).rest);   // 日期归 date、规格号归 spec，剩下的数才交 facts
const sentences = t => String(t || '').split(/[。！？!?；;\n]+/).map(s => s.trim()).filter(Boolean);
const factsOf = (d, c) => ((c && c.facts) || {})[d && d.book] || null;

const TOTAL_WORD = /三家合计/;
const totalFacts = c => (c && c.facts && c.facts['三家合计']) || null;
const totalPool = (d, c) => (TOTAL_WORD.test(String((d && d.text) || '')) && totalFacts(c)) ? flat(totalFacts(c), []) : [];   // 写明三家合计才许用合计备料
const ENG_OK = /^(?:FIFO|HRB\d*[A-Z]*|HPB\d*|kg|KG|mm|AI|PDF)$/;
const dictOk = (sp, dict) => {   // 规格号：整串在字典里；只写直径（Φ20）时，字典里有该直径的任一档即可
  if (dict.indexOf(sp) >= 0) return true;
  if (/^Φ\d+(?:\.\d+)?$/.test(sp)) return dict.some(n => n.replace(/^(盘螺|高线)/, '') === sp || n.replace(/^(盘螺|高线)/, '').indexOf(sp + '×') === 0);
  return false;
};

// 每条规则：返回问题文字数组（空＝过）
const RULES = {
  facts(d, c) {
    if (BOOKS.indexOf(d && d.book) < 0) return [];   // 没带 book 归 book 条
    const f = factsOf(d, c); if (!f) return ['该家备料缺：' + d.book];
    const pool = flat(f, []).concat(totalPool(d, c)), rest = restOf(d.text, c.day), bad = [];
    numsIn(rest).forEach(n => { if (!hit(n, pool)) bad.push(n); });
    return bad.length ? ['数不在备料里：' + Array.from(new Set(bad)).join('、')] : [];
  },
  fifo(d, c) {
    const f = factsOf(d, c), out = [];
    if (f && f.basis !== 'FIFO') out.push('备料口径不是 FIFO');
    if (NON_FIFO.test(String(d.text || ''))) out.push('稿里写了非 FIFO 成本法');
    if (f && f.excluded) {
      const pool = flat(f, []), ex = flat(f.excluded, []), rest = restOf(d.text, c.day);
      const hits = numsIn(rest).filter(n => hit(n, ex) && !hit(n, pool));
      if (hits.length) out.push('用了不该算的数（未批核减／未来单／非 FIFO）：' + Array.from(new Set(hits)).join('、'));
    }
    return out;
  },
  book(d, c) {
    const out = [], b = d && d.book, aud = d && d.audience;
    if (BOOKS.indexOf(b) < 0) return ['稿没带 book'];
    if (!aud || !AUDIENCE_BOOKS[aud]) return ['稿没带受众键'];
    if (AUDIENCE_BOOKS[aud].indexOf(b) < 0) out.push('受众 ' + aud + ' 不可看 ' + b);
    const t = String(d.text || '');
    BOOKS.filter(x => x !== b).forEach(o => {
      const own = NAMES[b].slice().sort((x, y) => y.length - x.length);
      let r = t; own.forEach(w => { r = r.split(w).join(' '); });   // 先抹掉本家名（山晋国贸里含「山晋」之类互含）
      if (NAMES[o].some(w => r.indexOf(w) >= 0)) out.push('出现别家名字：' + o);
    });
    const mine = flat(factsOf(d, c) || {}, []).concat(totalPool(d, c)), rest = restOf(t, c.day);
    BOOKS.filter(x => x !== b).forEach(o => {
      const other = flat(((c && c.facts) || {})[o] || {}, []);
      const hs = numsIn(rest).filter(n => !hit(n, mine) && hit(n, other));
      if (hs.length) out.push('用了' + o + '的数：' + Array.from(new Set(hs)).join('、'));
    });
    return out;
  },
  banned(d) {
    const t = String(d.text || ''), out = [];
    if (BANNED.test(t)) out.push('含禁词：' + t.match(BANNED)[0]);
    const re = d.book === '自营' ? PF.FORBID_WORDS : null;   // 问1294：集采、本部先货后款，放行；只有山晋（自营）拦；没带账的稿（行情分析等）整份归 book 条拒，不重复报
    if (re && re.test(t)) out.push('含放账期禁词：' + t.match(re)[0]);
    return out;
  },
  long(d) {
    const bad = sentences(d.text).filter(s => len(s) > SENT_MAX);
    return bad.length ? ['有 ' + bad.length + ' 句超过 ' + SENT_MAX + ' 字'] : [];
  },
  spec(d, c) {
    const dict = ((c && c.specs) || SP.SPEC_NAMES).map(x => SP.normSpec(x)), bad = [];
    specsOf(d && d.text).forEach(sp => { if (!dictOk(sp, dict)) bad.push(sp); });
    return bad.length ? ['规格字典里没有：' + Array.from(new Set(bad)).join('、')] : [];
  },
  total(d, c) {
    const t = String((d && d.text) || ''), named = TOTAL_WORD.test(t), out = [];
    if (named) return out;
    if (d && TOTAL_WORD.test(String(d.caliber || '')) && numsIn(restOf(t, (c && c.day) || '')).length) out.push('数据口径是三家合计，稿里没明写「三家合计」');
    const tf = totalFacts(c);
    if (tf) {
      const f = factsOf(d, c) || {}, mine = flat(f, []), tp = flat(tf, []);
      const hs = numsIn(restOf(t, c.day)).filter(n => !hit(n, mine) && hit(n, tp));
      if (hs.length) out.push('跨账合计数没明写「三家合计」：' + Array.from(new Set(hs)).join('、'));
    }
    return out;
  },
  fmt(d, c) {
    const rest = restOf(d.text, c && c.day), bad = []; let m;
    FMT_TOK.lastIndex = 0;
    while ((m = FMT_TOK.exec(rest)) !== null) {
      const raw = m[0], after = rest.slice(m.index + raw.length).replace(/^\s+/, '');
      if (/^(?:吨|万元)/.test(after) && !FMT_3.test(raw)) bad.push(raw + (/^吨/.test(after) ? '吨' : '万元') + '（要 3 位小数）');
      else if (/^元(?!旦)/.test(after) && !FMT_Y.test(raw)) bad.push(raw + '元（要 2 位小数并加千分位）');
    }
    return bad.length ? ['数字格式不合：' + Array.from(new Set(bad)).slice(0, 6).join('、')] : [];
  },
  eng(d) {
    const ws = (String((d && d.text) || '').replace(SPEC_RE, ' ').match(/[A-Za-z][A-Za-z0-9_]*/g) || []).filter(w => !ENG_OK.test(w) && !/^[A-Z]$/.test(w));
    return ws.length ? ['稿内出现英文字段名：' + Array.from(new Set(ws)).slice(0, 6).join('、')] : [];
  },
  date(d, c) {
    if (BOOKS.indexOf(d && d.book) < 0) return [];   // 没带 book 归 book 条
    const f = factsOf(d, c) || {}, ok = [c.day].concat(f.dates || []);
    const bad = datesOf(d.text, c.day).found.filter(x => ok.indexOf(x) < 0);
    return bad.length ? ['日期不是当天：' + Array.from(new Set(bad)).join('、')] : [];
  },
};
const IDS = Object.keys(RULES);
// off：反证用，撤掉哪几条；线上不传
function judge(draft, ctx, off) {
  const d = draft || {}, c = ctx || {}, skip = off || [], bad = [];
  IDS.forEach(id => { if (skip.indexOf(id) >= 0) return; RULES[id](d, c).forEach(why => bad.push({ rule: id, why })); });
  return { ok: bad.length === 0, bad };
}
module.exports = { judge, IDS, BOOKS, NAMES, AUDIENCE_BOOKS, SENT_MAX, BANNED };
