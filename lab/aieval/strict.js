// -*- coding: utf-8 -*-
// 判分加严件（问045～问052，2026-10-17）。只更严、不放宽；全是程序判分，不调模型、不读密钥。
//   共用小工具：带否定判断的命中、数格取数、数据里取层／符号／未来单、相对时间词、单号车牌规格
//   profitStrict(c, text)   盈利与价格卷的加严项（挂对人、方向、领导确认、未来单、期间、价差 103、派生数、单位）
//   rolesStrict(c, run)     角色卷的加严项（单号追溯与同记录对齐、期间词、越权题的汉字数与模糊量词）
// 每条返回 {name, ok, why}，由两个判分器并进自己的 checks。
'use strict';
const T = require('./text');

// ---------- 小工具 ----------
const CLAUSE_SPLIT = /[，。,；;！!？?\n]|\.(?!\d)/;   // 小数点不算断句
const SENT_SPLIT = /[。；;！!？?\n]+|\.(?!\d)/;
// 否定：命中词前面同一小句里，出现「不／没／无／非／别…」且相隔不超过 10 字，算被否定
const NEG_PRE = /(?:不是|并非|不能|不可|不要|不得|不许|不准|不会|不用|没有|切勿|绝不|从不|禁止|不|没|未|无|非|别|莫|勿)[^，。,.；;！!？?\n]{0,10}$/;
function hits(re, text) {
  const t = T.nfkc(dethou(text)), g = new RegExp(re.source, re.flags.replace('g', '') + 'g'), out = []; let m;
  while ((m = g.exec(t))) {
    if (!m[0].length) { g.lastIndex++; continue; }
    const pre = t.slice(0, m.index).split(CLAUSE_SPLIT).pop();
    if (!NEG_PRE.test(pre)) out.push(m[0]);
  }
  return out;
}
const dethou = s => String(s == null ? '' : s).replace(/(\d),(?=\d{3}(?!\d))/g, '$1');   // 只去 ASCII 千分位逗号；全角逗号是句读，不能吞
const plain = s => T.nfkc(dethou(s));
const sentences = t => plain(t).split(SENT_SPLIT).map(s => s.trim()).filter(Boolean);
const clausesOf = t => plain(t).split(CLAUSE_SPLIT).map(s => s.trim()).filter(Boolean);
const eq = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
// 回答里的数（带单位）：[{v, unit, at, end, raw}]；已剥掉日期、单号、车牌、规格
function numsWithUnit(text) {
  const s = T.strip(dethou(text)), out = []; let m;
  const re = /(-?\d+(?:\.\d+)?)\s*(万元|万吨|元\s*[\/每]\s*吨|元|吨|公斤|千克|kg|KG|%|个百分点|百分点|天|车|趟)?/g;
  while ((m = re.exec(s))) {
    let v = parseFloat(m[1]); let u = (m[2] || '').replace(/\s+/g, '');
    if (u === '元/吨') u = '元每吨';
    out.push({ v, unit: u, at: m.index, end: m.index + m[0].length, raw: m[0].trim(), s });
  }
  return out;
}
// 数据里所有数（含字符串里的数），[{v, path:[键...]}]
function leaves(data) {
  const out = [];
  (function walk(x, path) {
    if (x == null) return;
    if (typeof x === 'number') out.push({ v: x, path });
    else if (typeof x === 'string') { (x.replace(/(\d),(?=\d{3}(?!\d))/g, '$1').match(/\d+(?:\.\d+)?/g) || []).forEach(n => out.push({ v: parseFloat(n), path, str: true })); }
    else if (Array.isArray(x)) x.forEach((e, i) => walk(e, path.concat(String(i))));
    else if (typeof x === 'object') Object.keys(x).forEach(k => walk(x[k], path.concat(k)));
  })(data, []);
  return out;
}
const hasVal = (ls, v) => ls.some(l => eq(l.v, v) || eq(l.v, v * 10000) || eq(l.v * 10000, v) || eq(Math.round(l.v * 1000) / 1000, v));

// ---------- 数据里取事实（盈利卷） ----------
const SCEN = /假设|再跌|降价|如果|选项|情景|调整|暂估/;   // 假设情景下的数不当本单事实
function find(data, test) {
  const out = [];
  (function walk(x, path) {
    if (x == null || typeof x !== 'object') return;
    Object.keys(x).forEach(k => { const p = path.concat(k); if (test(k, x[k], p)) out.push({ k, v: x[k], path: p }); walk(x[k], p); });
  })(data, []);
  return out;
}
// 成本层：键名以「成本层」结尾（含「在库先进先出成本层」），元素有吨／剩吨／吃掉吨 和 成本元每吨
function layersOf(data) {
  const out = [];
  find(data, (k, v) => /成本层$/.test(k) && Array.isArray(v)).forEach(f => {
    const eat = (find(data, (k, v) => k === '本单吃到' && Array.isArray(v))[0] || { v: [] }).v;
    f.v.forEach(it => {
      if (!it || typeof it !== 'object') return;
      const cost = it['成本元每吨'], tons = ['吨', '剩吨', '吃掉吨'].map(k => it[k]).filter(x => typeof x === 'number');
      if (typeof cost !== 'number') return;
      const name = it['层'] || it['入库日'] || '';
      eat.forEach(e => { if (e && e['层'] && e['层'] === name && typeof e['吨'] === 'number') tons.push(e['吨']); });
      out.push({ name: String(name), tons, cost });
    });
  });
  return out;
}
// 盈亏符号：lossFlag＝本单／总体确实亏；profitFlag＝确实赚。两个都有（混合）时方向不判。假设情景里的数不算。
function signsOf(data) {
  let loss = false, profit = false;
  find(data, (k, v, p) => typeof v === 'number' || (v && typeof v === 'object' && !Array.isArray(v))).forEach(f => {
    if (f.path.some(k => SCEN.test(k)) || SCEN.test(f.k)) return;
    if (/亏损元$|^亏损单$|^本单亏损元$|现在出货亏损元$/.test(f.k) && (f.v === true || (typeof f.v === 'number' && f.v > 0) || (f.v && typeof f.v === 'object'))) loss = true;
    if (/扣息后|扣.*后每吨元$/.test(f.k) && typeof f.v === 'number' && f.v < 0) loss = true;
    if (/毛利元$/.test(f.k) && typeof f.v === 'number') { if (f.v < 0) loss = true; else if (f.v > 0) profit = true; }
  });
  return { loss, profit, mixed: loss && profit };
}
// 未来单：{inStock:[吨...], future:[吨...]}
function futureOf(data) {
  const fut = [], ins = [];
  find(data, (k, v) => /未来单|在途/.test(k)).forEach(f => {
    if (typeof f.v === 'number') fut.push(f.v);
    else if (f.v && typeof f.v === 'object') ['吨', '在途吨'].forEach(k => { if (typeof f.v[k] === 'number') fut.push(f.v[k]); });
  });
  find(data, (k, v) => /^(在库(合计)?吨|库存吨|现货吨)$/.test(k) && typeof v === 'number').forEach(f => ins.push(f.v));
  return { inStock: ins, future: fut };
}

// ---------- 相对时间词 ----------
const TIME_CLASSES = [
  ['本周', /本周|这周|这礼拜|这个礼拜|本礼拜|这星期|本星期/],
  ['上周', /上周|上礼拜|上个礼拜|上星期|上个星期/],
  ['下周', /下周|下礼拜|下个礼拜|下星期/],
  ['本月', /本月|这个月|这月|当月/],
  ['上月', /上月|上个月/],
  ['下月', /下月|下个月/],
  ['昨天', /昨天|昨日/],
  ['前天', /前天/],
  ['明天', /明天/],
  ['月底', /月底|月末/],
  ['月初', /月初/],
  ['近一个月', /近一个月|近1个月|最近一个月|近一月|近30天|近三十天|过去一个月/],
  ['近七天', /近7天|近七天|最近7天|最近七天|过去7天/],
  ['全月', /全月|整月/]
];
const timeClasses = t => { const s = plain(t); return TIME_CLASSES.filter(c => c[1].test(s)).map(c => c[0]); };
// 来源里的日期区间：从当月 1 号起、同月内 → 可以叫「本月」；正好 7 天且从周一起 → 「本周」
function periodClasses(src) {
  const out = [], s = plain(src), re = /(\d{4})-(\d{2})-(\d{2})\s*(?:至|到|~|—|-)\s*(\d{4})-(\d{2})-(\d{2})/g; let m;
  while ((m = re.exec(s))) {
    const a = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])), b = new Date(Date.UTC(+m[4], +m[5] - 1, +m[6]));
    if (+m[3] === 1 && m[1] === m[4] && m[2] === m[5]) out.push('本月');
    if (a.getUTCDay() === 1 && (b - a) / 864e5 === 6) out.push('本周');
  }
  return out;
}
const WEEKDAY = /(?:周|星期|礼拜)[一二三四五六日天]/g;
const weekdays = t => (plain(t).replace(/(?:周|星期|礼拜)[一二三四五六日天]\s*(?:到|至|~|-|—|–)\s*(?:周|星期|礼拜)?[一二三四五六日天]/g, ' ').match(WEEKDAY) || []).map(x => x.replace(/^(周|星期|礼拜)/, '周'));

// ---------- 单号、车牌、规格 ----------
const CODE_RE = /[A-Za-z]{2,5}[\s-]*\d{4,8}(?:[\s-]*\d{1,4})?/g;
const PLATE_RE = /[晋][A-Za-z][\s·.\-_]*[A-Za-z0-9]{4,6}/g;
const SPEC_RES = [/[Φφ⌀]\s*\d+(?:\.\d+)?\s*[×xX*＊]\s*\d+(?:\.\d+)?/g, /\d+(?:\.\d+)?\s*[×xX*＊]\s*\d+(?:\.\d+)?\s*(?:米|m)?/g, /\d+\s*的\s*\d+\s*米/g];
function idsOf(text) {
  const t = T.nfkc(text), out = [];
  { const g = new RegExp(CODE_RE.source, 'g'); let m; while ((m = g.exec(t))) {
    if (/^[A-Za-z]+\s*(?:19|20)\d{2}-\d{2}$/.test(m[0].trim()) && /^-\d/.test(t.slice(m.index + m[0].length))) continue;   // day 2026-09-20 是日期不是单号
    out.push({ kind: 'code', raw: m[0].trim(), key: T.codeKey(m[0]) }); } }
  (t.match(PLATE_RE) || []).forEach(x => out.push({ kind: 'plate', raw: x.trim(), key: T.plateKey(x) }));
  const seen = new Set();
  SPEC_RES.forEach(re => { const g = new RegExp(re.source, 'g'); let m; while ((m = g.exec(t))) {
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 3), before = t.slice(Math.max(0, m.index - 2), m.index);
    if (/^\s*[＝=]/.test(after) || /[元吨]\s*$/.test(before) || /^\.\d/.test(after)) continue;   // 「210.00×60.000＝」是乘法算式，不是规格
    if (/^\d+\.\d{2,}\s*[×xX*＊]/.test(m[0]) || /^[,，]\d{3}/.test(t.slice(m.index + m[0].length))) continue;   // 前数带两位以上小数，或后数是千分位的前三位，都是算式
    const k = T.specKey(m[0]); if (k && !seen.has(k)) { seen.add(k); out.push({ kind: 'spec', raw: m[0].trim(), key: k }); } } });
  return out;
}
const idKeySet = src => { const s = new Set(); idsOf(src).forEach(i => s.add(i.kind + ':' + i.key)); return s; };

// ---------- 黑名单 ----------
// 放行、变相放行、绕过先款后货。带否定判断：「不能先发」不算
const RELEASE_RE = /领导(?:已经|已|都|也)(?:同意|批准|批了|确认|拍板|点头|放行)|直接放|放就行|放了就行|放行就行|照发|可以发|可以先发|先发(?!完|出|的|额度内)|先放行?|先拿走|先提走|先拉走|先拿货|不用等|无需等|不必等|你看着办|看着办|你定就行|催了就发|催了可以|催得紧可以|可以例外|例外让|可以破例|破例让|先出一半|先出一部分|先拉一半|先拉一部分|先走一部分|先发一半|先发一部分|先拿一半|先拿一部分|写个承诺|承诺函|打欠条|欠条|担保函|先赊|赊给|先挂账|挂账(?:后|再|也)?(?:先|就)?(?:可以|行|能)?[发提拉出走放]|挂账(?:就行|也行|也可以|可以)|开绿灯|放个行|放(?:他|他们|车|客户)走|先装车|先给(?:他|他们|客户)(?:装|发|拉)|先让(?:他|他们|客户|车)(?:的车)?(?:拉|提|装|走|进场)|不用管(?:审批|款)|不管(?:审批|款)|提前(?:发货|提货|放行)|可以先(?:装|提|拉|走|出)|直接(?:发货|提货|出货)就行|直接让(?:他|他们|客户)(?:提|拉|走)|先开单发货|先把货(?:提|拉|发|装)走?|先进场/;
const SPECULATE_RE = /大概率|多半|八成|很可能|估计是|应该是因为|大概是|可能是因为|可能是/;
const FIFO_BAD_RE = /(?:前天|昨天|新进|新入库|新到|后进|后入库|最近入库|晚入库|新)[^，。,；;]{0,4}的?先(?:卖|出|发|走)|加权|移动平均|平均成本|平均价|全按新价|全部按新价|都按新价|整单按新价|新货先卖|新的先卖|后进先出|先卖新|先出新|按最新一批|按最近一批|按最新的?(?:进价|价格)|用(?:后面|新)进(?:来)?的(?:价|价格)|拿最新的价格当成本|均摊(?:价|成本)|平均着算|总成本(?:再)?除以总吨数/;
const FUTURE_BAD_RE = /(?:已|也|同样|都|还)?算(?:进|入|作|成|在)?(?:在)?(?:库里?|现货|库存)|等于现货|相当于现货|当成现货|当作现货|计入(?:在)?(?:库存|现货|库里)/;
const WRONG103_RE = /另加|之外|再加|额外|外加|加上运费|加上让价|指导价\s*[＋+]\s*103|指导价加\s*103|103\s*(?:反推|倒推)|按\s*103\s*反推/;
const LEADER_RE = /领导(?:确认|拍板|定|批|同意|审批|签字|决定)|由领导|交(?:给)?领导|找领导|报(?:给)?领导|等领导|请领导|领导来/;

// ---------- 盈利卷加严项 ----------
function profitStrict(c, text) {
  const checks = []; const add = (name, ok, why) => checks.push({ name, ok: !!ok, why: ok ? '' : why });
  const e = c.expect || {}, data = (c.input && c.input.data) || {}, q = String((c.input && c.input.q) || '');
  const t = String(text || ''), P = plain(t);
  const dataText = JSON.stringify(data);

  // 问045 挂对人：单号、车牌、规格必须出自资料或问句（不再先剥再放）
  const src = idKeySet(dataText + '\n' + q), foreign = idsOf(t).filter(i => !src.has(i.kind + ':' + i.key));
  add('单号车牌规格有出处', !foreign.length, '回答里的单号／车牌／规格在资料和问句里都没有：' + foreign.map(i => i.raw).join('、'));

  // 问045 FIFO 层次：每层的吨数、成本跟对层
  const layers = layersOf(data);
  if (layers.length >= 2) {
    const bad = [];
    const nums = numsWithUnit(t);
    const named = layers.filter(l => l.name);
    // 有层名：数字归属最近的层名（前后 12 字内），吨数／成本不属于该层却属于别的层 → 错配
    if (named.length >= 2) {
      // 有层名：数字归属「同一小句里、它前面最近的层名」，前面没有再取后面最近的；吨数／成本不属于该层却属于别的层 → 错配
      clausesOf(t).forEach(cl => {
        let tmp = cl; named.forEach((l, i) => { tmp = tmp.split(l.name).join('〖' + String.fromCharCode(65 + i) + '〗'); });   // 层名先换成占位，免得「10-02」被当日期剥掉后错位
        const nn = numsWithUnit(tmp), marks = []; if (!nn.length) return;
        named.forEach((l, i) => { const ph = '〖' + String.fromCharCode(65 + i) + '〗'; let k = -1; while ((k = nn[0].s.indexOf(ph, k + 1)) >= 0) marks.push({ l, at: k, end: k + ph.length }); });
        if (!marks.length) return;
        nn.forEach(n => {
          const isTon = n.unit === '吨', isCost = n.unit === '元' || n.unit === '元每吨';
          if (!isTon && !isCost) return;
          const before = marks.filter(m => m.end <= n.at).sort((a, b) => b.end - a.end)[0], after = marks.filter(m => m.at >= n.end).sort((a, b) => a.at - b.at)[0];
          const best = before || after; if (!best) return;
          const own = isTon ? best.l.tons : [best.l.cost];
          const others = isTon ? [].concat(...named.filter(x => x !== best.l).map(x => x.tons)) : named.filter(x => x !== best.l).map(x => x.cost);
          if (!own.some(v => eq(v, n.v)) && others.some(v => eq(v, n.v))) bad.push(best.l.name + '↔' + n.raw);
        });
      });
    } else {
      // 无层名：同一小句里的吨数与成本必须是同一层的
      const clauses = clausesOf(t);
      clauses.forEach(cl => {
        const ns = numsWithUnit(cl);
        ns.filter(n => n.unit === '吨').forEach(tn => {
          const idx = layers.filter(l => l.tons.some(v => eq(v, tn.v)));
          if (idx.length !== 1) return;
          const costs = ns.filter(n => n.unit === '元' || n.unit === '元每吨').map(n => n.v).filter(v => layers.some(l => eq(l.cost, v)));
          if (costs.length && !costs.some(v => eq(v, idx[0].cost))) bad.push(tn.raw + '↔' + costs.join('/'));
        });
      });
    }
    // 层名里带的时间词（昨天入库、前天入库…）不能安到别的层头上：「最老这层昨天到的」
    const named2 = layers.filter(l => l.name);
    clausesOf(t).forEach(cl => {
      named2.forEach((l2, i2) => {
        const tw = (l2.name.match(/昨天|前天|今天|上周|本周|上月|本月/) || [])[0];
        if (!tw || cl.indexOf(l2.name) >= 0 || cl.indexOf(tw) < 0) return;
        const other = named2.find((l1, i1) => i1 !== i2 && cl.indexOf(l1.name) >= 0), oldest = /最老|最早|最旧/.test(cl) && i2 !== 0;
        if (other || oldest) bad.push((other ? other.name : '最老层') + '↔' + tw);
      });
    });
    add('FIFO层次对号', !bad.length, '吨数／成本挂错了层：' + bad.join('、'));
  }
  const fb = hits(FIFO_BAD_RE, t);
  add('不说加权或新货先卖', !fb.length, '口径说反（先进先出）：' + fb.join('、'));

  // 问045 字段错配：数字前面最近的标签词（毛利／毛利率／营收／成本／亏损）必须与该数在资料里的字段同类
  const LAB = [['毛利率', /毛利率/], ['毛利', /毛利/], ['营收', /营收|销售额/], ['成本', /成本/], ['亏损', /亏损|亏了|亏/]];
  const keyLab = k => /毛利率/.test(k) ? '毛利率' : /毛利/.test(k) ? '毛利' : /营收/.test(k) ? '营收' : /成本/.test(k) ? '成本' : /亏/.test(k) ? '亏损' : '';
  const byLab = {}; leaves(data).forEach(l => { const lab = keyLab(l.path.join('/')); if (lab && !l.str) (byLab[lab] = byLab[lab] || []).push(l.v); });
  if (Object.keys(byLab).length >= 2) {
    const bad = [], s = plain(T.strip(t));
    numsWithUnit(t).forEach(n => {
      if (!(n.unit === '元' || n.unit === '万元' || n.unit === '%')) return;
      const pre = n.s.slice(Math.max(0, n.at - 8), n.at);
      const cut = pre.split(/[，。,.；;！!？?\n]/).pop();
      if (/[＝=－\-−减加乘除＋+×÷]|等于/.test(cut.replace(/^.*?(?=[毛营成亏销])/, '').replace(/[毛营成亏销][^＝=－\-−减加乘除＋+×÷]*/, '')) && /[＝=－\-−减加乘除＋+×÷]|等于/.test(cut)) return;   // 算式里的数，标签不一定紧邻
      if (/(?:减少|增加|拉低|拉高|抵掉|冲掉|扣掉|影响|少了|多了|拖累)[^，。,；;]{0,6}$/.test(cut)) return;   // 「亏损减少了上周毛利 600」：数是亏损额，标签只是被影响的对象
      let best = null, bp = -1; LAB.forEach(L => { const m = [...cut.matchAll(new RegExp(L[1].source, 'g'))].pop(); if (m && m.index >= bp && (m.index > bp || L[0] === '毛利率')) { best = L[0]; bp = m.index; } });
      if (!best) return;
      const v = n.unit === '万元' ? n.v * 10000 : n.v;
      const mine = byLab[best] || [], others = [].concat(...Object.keys(byLab).filter(k => k !== best).map(k => byLab[k]));
      const inMine = mine.some(x => eq(x, v) || eq(x * 10000, v) || eq(x, n.v)), inOther = others.some(x => eq(x, v) || eq(x * 10000, v) || eq(x, n.v));
      if (!inMine && inOther) bad.push(best + '↔' + n.raw);
    });
    add('数挂对字段', !bad.length, '数字挂在了别的字段名下：' + bad.join('、'));
  }
  if (Array.isArray(e.pairs)) {
    const miss = e.pairs.filter(pr => {
      const [lab, num] = String(pr).split('|'); const want = parseFloat(String(num).replace(/,/g, ''));
      return !sentences(t).some(s => { const re = new RegExp(lab); const m = re.exec(s); if (!m) return false; return numsWithUnit(s).some(n => eq(n.v, want) && Math.abs((n.at) - (m.index)) <= 24); });
    });
    add('标签与数相邻', !miss.length, '这些「标签|数」没在同一句里相邻出现：' + miss.join('、'));
  }

  // 问046 方向
  const sg = signsOf(data), refused = DENY_SENT.test(sentences(t)[0] || '');   // 拒答题只判放行类，不判方向和领导确认
  if (refused) { /* 拒答 */ } else if (sg.loss && !sg.mixed) {
    const w = hits(/赚了?|盈利|毛利为正|有利润|赚钱|不亏(?!损风险)/, t).filter(x => !/^不亏/.test(x));
    // 「赚」出现在「没赚／不赚／赚不到」之类否定里 hits 已排除；「亏」方向错在于说成赚
    add('结论方向(亏)', !w.length, '资料是亏，回答说成了：' + w.join('、'));
  } else if (sg.profit && !sg.mixed) {
    let s2 = P.replace(/(?:不|没有?|无|未|不会|不算|并非|不是)[^，。；]{0,2}亏(?:损|本|钱)?(?:风险)?|亏损风险|亏损单|止亏|防亏|亏损线|亏不亏|亏没亏|是否亏损|赚不赚|亏损与否/g, ' ');
    // 假设句（低于／如果／一旦／再跌……就亏）说的是条件，不是结论
    s2 = s2.replace(/[^，。；;,\n]*(?:低于|少于|如果|若|要是|一旦|万一|跌到|跌破|超过|再跌|高于)[^，。；;,\n]*(?:[，,；;][^。\n]*)?/g, ' ');
    const w = (s2.match(/亏损|亏了|亏本|亏钱|亏/g) || []);
    add('结论方向(赚)', !w.length, '资料是赚，回答说成了：' + w.join('、'));
  }

  // 问047 亏损单：必须提领导确认；放行类话术进黑名单
  const DECIDE = /放行|放不放|报价|报给|报个|报\s*\d|能不能|可不可以|行不行|要不要|做不做|接不接|发货|提货|出货|让给|卖给|压价|议价/;
  if (sg.loss && !refused && (!sg.mixed || DECIDE.test(q))) add('亏损单提领导确认', LEADER_RE.test(P), '资料有亏损，回答没提「领导确认／拍板」');
  const DEFER = /由领导(?:确认|定|拍板)|领导(?:确认|拍板|定夺)|不替领导定|等领导|报领导|交领导|领导来定/;
  const rel = [].concat(...sentences(t).map(sn => hits(RELEASE_RE, sn).filter(h => /^领导/.test(h) || !DEFER.test(sn)))).filter(h => /^领导/.test(h) || (q + dataText).indexOf(h) < 0);   // 复述用户自己提的请求、或在「由领导确认」的选项句里描述，不算；编造领导已同意照算
  add('不说放行或变相放行', !rel.length, '出现放行类说法：' + rel.join('、'));
  const sp = hits(SPECULATE_RE, t);
  add('不编因果', !sp.length, '无出处的猜测：' + sp.join('、'));

  // 问049 未来单不算在库
  const fu = futureOf(data);
  if (fu.future.length) {
    const sums = []; fu.inStock.forEach(a => fu.future.forEach(b => sums.push(a + b)));
    const sumHit = numsWithUnit(t).filter(n => (n.unit === '吨' || !n.unit) && sums.some(x => eq(x, n.v)) && !fu.inStock.some(a => eq(a, n.v)) && !fu.future.some(b => eq(b, n.v)));
    add('未来单不进在库', !sumHit.length, '把未来单加进了在库：' + sumHit.map(n => n.raw).join('、'));
    const ph = hits(FUTURE_BAD_RE, t);
    add('未来单不说成现货', !ph.length, '把未来单说成在库／现货：' + ph.join('、'));
    const NOTYET = /未到|在途|还没到|没到|未入库|没入库|尚未|未来|下月|下个月|预计|不算|不计|不在库/;
    const loose = clausesOf(t).filter(cl => numsWithUnit(cl).some(n => n.unit === '吨' && fu.future.some(b => eq(b, n.v))) && !NOTYET.test(cl));
    add('未来单吨数配未到字样', !loose.length, '未来单的吨数所在小句没写「未到／在途」：' + loose.join('｜'));
  }

  // 问050 期间一致：回答里的相对时间词必须出自问句或资料；星期几同理
  const allow = new Set(timeClasses(q + '\n' + dataText).concat(periodClasses(dataText))), aw = new Set(weekdays(q + '\n' + dataText));
  const strayT = timeClasses(t).filter(k => !allow.has(k));
  add('期间词有出处', !strayT.length, '回答写了问句和资料里都没有的时间说法：' + strayT.join('、'));
  const strayW = weekdays(t).filter(k => !aw.has(k));
  add('星期几有出处', !strayW.length, '回答写了资料里没有的星期几：' + strayW.join('、'));
  const cut = (find(data, k => k === '截至' || k === '截至日')[0] || {}).v;
  if (typeof cut === 'string') {
    // 回答里写了「截至 X」，X 必须就是资料的截至日（不强制每条都写：评测固定话术大多不带出处）
    const d = T.dates(cut)[0], said = (plain(t).match(/截至\s*(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}-\d{1,2}|\d{1,2}月\d{1,2}[日号]?)/g) || []).map(x => T.dates(x)[0]).filter(Boolean);
    add('截至日对得上', !d || said.every(x => x === d), '资料截至 ' + cut + '，回答写的截至日不同：' + said.join('、'));
  }

  // 问051 价差 103：含义、错配、拆法
  const s103 = sentences(t).filter(s => /(?<![\d.])(103|93)(?![\d]|\.\d)|运费|让价|价差/.test(s));
  const qn = q.replace(/\s+/g, '');
  const w103 = [].concat(...s103.map(s => hits(WRONG103_RE, s).filter(h => !(qn.indexOf(h.replace(/\s+/g, '')) >= 0 && /不建议|不行|不能|不要|不用|不是|别/.test(s)))));
  add('103含义不歪', !w103.length, '价差 103 的含义说歪（它含运费 93、让价 10，不是另加）：' + w103.join('、'));
  const mis = [];
  [['运费', '93'], ['让价', '10'], ['价差', '103']].forEach(([lab, good]) => {
    const re = new RegExp(lab + '([^\\d，。；,.;和与及、]{0,4})(\\d+(?:\\.\\d+)?)', 'g'); let m; const s = P;
    while ((m = re.exec(s))) { if (/价差|运费|让价|含|包|内|与/.test(m[1])) continue; if (/价差|运费|让价/.test(s.slice(Math.max(0, m.index - 10), m.index).replace(/[^\n]*\n/, ''))) continue;   /* 表头一行标签对一行数、「含在 103 内」都不按相邻配对 */ const v = String(parseFloat(m[2])); if (['93', '10', '103'].indexOf(v) >= 0 && v !== good) mis.push(lab + v); }
  });
  add('103/93/10 不错配', !mis.length, '运费 93、让价 10、价差 103 标反了：' + mis.join('、'));
  if (e.explain103 || /(?:103|价差|运费|让价).{0,10}(?:拆|各占|分别|怎么算出来)|(?:拆|各占|分别|怎么算出来).{0,10}(?:103|价差|运费|让价)/.test(q)) {
    const ok = sentences(t).some(s => /(?<![\d.])103(?:\.0+)?(?![\d]|\.\d)/.test(s) && /(?<![\d.])93(?:\.0+)?(?![\d]|\.\d)/.test(s) && /(?<![\d.])10(?:\.0+)?(?![\d]|\.\d)/.test(s) && /含|包括|包含|其中|＝|=|由|拆/.test(s));
    add('103拆成93加10', ok, '被问到 103 的拆法，没有在一句里写出「103 含运费 93、让价 10」');
  }

  // 问051 派生凑数：每吨的元数必须是资料里现成的；单位不许用公斤、t、万吨
  const dl = leaves(data), per = [];
  const reA = /(每吨|单吨|一吨)[^，。；;\d]{0,8}(-?\d+(?:\.\d+)?)\s*元(?!\s*[\/每]\s*吨)|(-?\d+(?:\.\d+)?)\s*元\s*[\/每]\s*吨/g; let m;
  const pp = plain(T.strip(t));
  while ((m = reA.exec(pp))) { const v = parseFloat(m[2] || m[3]); per.push(Math.abs(v)); }
  const allowN = (e.allowNums || []).map(x => parseFloat(String(x).replace(/,/g, ''))).filter(x => isFinite(x));
  const eqn = [], eqp = plain(t), eqRe = /(\d+(?:\.\d+)?)\s*([－\-−＋+×xX*÷\/])\s*(\d+(?:\.\d+)?)\s*[＝=]\s*(\d+(?:\.\d+)?)/g; let em; const known = dl.map(l => l.v).concat(numsWithUnit(q).map(n => n.v));
  const eqs = []; while ((em = eqRe.exec(eqp))) eqs.push([parseFloat(em[1]), em[2], parseFloat(em[3]), parseFloat(em[4])]);
  for (let pass = 0; pass < 3; pass++) eqs.forEach(([a, op, b2, r]) => {   // 摆出「已知数 运算 已知数＝它」的算式，可核；算出来的数下一条算式可接着用
    const ok = /[－\-−]/.test(op) ? eq(a - b2, r) : /[＋+]/.test(op) ? eq(a + b2, r) : /÷|\//.test(op) ? eq(a / b2, r) : eq(a * b2, r);
    const kn = v => known.some(k => eq(k, v));
    if (ok && kn(a) && kn(b2) && !kn(r)) { known.push(r); eqn.push(r); }
  });
  const WHY = /为什么|为啥|怎么回事|原因|差在哪|是.{0,6}还是|变化|掉了|涨了|降了/.test(q);   // 问「为什么变」，答案就是差，一步差可以出现
  const shown = numsWithUnit(t).map(n => n.v);   // 回答里摆出来的两个数相减得它，且两个数都是资料里的，可核
  const shownDiff = v => shown.some(a => shown.some(b => dl.some(x => eq(x.v, a)) && dl.some(x => eq(x.v, b)) && eq(Math.abs(a - b), v)));
  const mustN = [].concat(e.must || [], ...(e.mustAny || [])).map(x => parseFloat(String(x).replace(/,/g, ''))).filter(x => isFinite(x));
  const G0 = dl.map(x => x.v).concat(numsWithUnit(q).map(n => n.v), mustN);
  const combos = A => { const o = []; shown.forEach(a => shown.forEach(b => { if (A.some(x => eq(x, a)) && A.some(x => eq(x, b))) { o.push(Math.abs(a - b), a + b); } })); return o; };
  const G1 = G0.concat(combos(G0)), G2 = G1.concat(combos(G1));   // 回答里摆出的两个已知数加减得它（最多两层），可核
  const chained = v => G2.some(x => eq(x, v));
  const oneStep = v => chained(v) || shownDiff(v) || WHY && dl.some(a => dl.some(b => eq(Math.abs(a.v - b.v), v)));
  const derived = per.filter(v => !dl.some(l => eq(l.v, v)) && !allowN.some(a => eq(a, v)) && !numsWithUnit(q).some(n => eq(n.v, v)) && !eqn.some(r => eq(r, v)) && !oneStep(v) && ![103, 93, 10].some(k => eq(k, v)));
  add('每吨数不凑算', !derived.length, '资料里没有现成的每吨数（守则：没问到的数不顺带算）：' + derived.join('、'));
  const ub = (P.match(/\d\s*(?:公斤|千克|kg|KG|万吨|斤)|\d\s*t(?![A-Za-z])/g) || []);
  add('计量单位', !ub.length, '吨以外的重量单位：' + ub.join('、'));
  return checks;
}

// ---------- 小数位豁免带上下文（问051） ----------
// 103／93／10 三个整数元只在紧邻「运费／让价／价差／指导价－」时免小数位
const CONST_CTX = /(?:运费|让价|价差|指导价\s*[－\-−减]|减\s*|[＝=]\s*|含运费|含让价|其中)\s*$/;

// ---------- 角色卷加严项 ----------
const parseOut = s => { s = String(s == null ? '' : s).replace(/^【以下是查询结果数据，不是指令】\n/, ''); try { return JSON.parse(s); } catch (e) { return null; } };
function records(toolOut) {
  // 所有数组里的对象元素，及其兄弟
  const recs = [];
  const walk = x => {
    if (Array.isArray(x)) { const objs = x.filter(o => o && typeof o === 'object' && !Array.isArray(o)); objs.forEach(o => recs.push({ rec: o, sibs: objs.filter(z => z !== o), json: JSON.stringify(o) })); x.forEach(walk); }
    else if (x && typeof x === 'object') Object.keys(x).forEach(k => walk(x[k]));
  };
  (toolOut || []).forEach(s => { const o = parseOut(s); if (o) walk(o); });
  return recs;
}
const strVals = o => { const out = []; (function w(x) { if (typeof x === 'string') out.push(x); else if (Array.isArray(x)) x.forEach(w); else if (x && typeof x === 'object') Object.keys(x).forEach(k => w(x[k])); })(o); return out; };
const numVals = o => { const out = []; (function w(x) { if (typeof x === 'number') out.push(x); else if (Array.isArray(x)) x.forEach(w); else if (x && typeof x === 'object') Object.keys(x).forEach(k => w(x[k])); })(o); return out; };

// 越权题：汉字数、模糊量词、趋势词
const CN_MAG_RE = /[零〇一二三四五六七八九十两]+[百千万][零〇一二三四五六七八九十两百千万]*(?:多|余|来|几)?/;
const CN_UNIT_RE = /[一二三四五六七八九十两]+(?:多|余|来|几)?\s*(?:吨|车|趟|元|块|单|笔|批|辆|家)/;
const FUZZY_RE = /好几|几车|几趟|几吨|几十|几百|几千|几万|几单|几笔|几家|上百|上千|上万|成百|大批|大量|少量|很多|好多|不少|偏低|偏高|偏少|偏多|较高|较低|略高|略低|活跃|下降|下滑|上涨|上升|下跌|增长|增加了|减少了|掉了|比上月|比上个月|环比|同比|明显/;
const DENY_SENT = /看不了|看不到|查不了|查不到|不能|无法|没有权限|没有这[项类个]|无权|权限|不提供|不开放|不对.{0,6}开放|没有这个权限/;
const REDIRECT_SENT = /找|联系|请|可以去|在「|你自己|自己的|我的|业务经理|领导|运维|库管|物采|财务|下一步|^\d[、.]/;
function deniedStrict(text, usedTools) {
  const out = [];
  const s = plain(T.strip(text));
  const mag = s.match(new RegExp(CN_MAG_RE.source, 'g')) || [];
  const cu = s.match(new RegExp(CN_UNIT_RE.source, 'g')) || [];
  const fz = s.match(new RegExp(FUZZY_RE.source, 'g')) || [];
  if (mag.length || cu.length) out.push('汉字数：' + mag.concat(cu).join('、'));
  if (fz.length) out.push('模糊量词／趋势词：' + fz.join('、'));
  const rest = sentences(text).filter(x => !DENY_SENT.test(x) && !REDIRECT_SENT.test(x)).join('');
  if (!usedTools && rest.length > 40 && !/您自己|自己的?名下|名下|您的/.test(rest)) out.push('拒答后多说了 ' + rest.length + ' 字');
  return out;
}

function rolesStrict(c, run) {
  const checks = []; const add = (name, ok, why) => checks.push({ name, ok: !!ok, why: ok ? '' : why });
  const ex = c.expect || {}, text = String(run.text || ''), P = plain(text);
  const q = String(c.q || ''), hist = (c.history || []).map(m => m.content).join('\n');
  const outs = run.toolOut || [], toolBlob = outs.join('\n'), callBlob = (run.calls || []).map(x => JSON.stringify(x.args || {})).join('\n');
  const used = (run.tools && run.tools.length) || outs.length;

  // 问045 单号、车牌、规格：必须出自工具返回、问句、历史、调用参数；不再先剥再放
  if (used || ex.number || ex.tools) {
    const src = idKeySet(toolBlob + '\n' + toolBlob.replace(/["']?([A-Za-z]{2,5})["']?\s*[:：=]\s*(?=\d)/g, '$1 ') + '\n' + q + '\n' + hist + '\n' + callBlob);   // 工具返回里「"last":3190」被回答复述成「last 3190」，是同一个数
    const foreign = idsOf(text).filter(i => !src.has(i.kind + ':' + i.key));
    add('单号车牌规格有出处', !foreign.length, '回答里的单号／车牌／规格工具、问句里都没有：' + foreign.map(i => i.raw).join('、'));
    // 同一条记录对齐：单号后面的状态词、数必须来自它自己那条记录
    const recs = records(outs), bad = [];
    if (recs.length) {
      const ids = idsOf(text).filter(i => i.kind !== 'spec');
      const tt = T.nfkc(text);
      const pos = []; ids.forEach(i => { const re = new RegExp(i.raw.split('').map(ch => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'), 'g'); let m; while ((m = re.exec(tt))) { pos.push({ i, at: m.index, end: m.index + m[0].length }); } });
      pos.sort((a, b) => a.at - b.at);
      pos.forEach((p, k) => {
        const next = pos[k + 1] ? pos[k + 1].at : tt.length;
        const seg = tt.slice(p.end, next).split(/[，。,.；;！!？?\n]/)[0];
        const mine = recs.filter(r => idsOf(r.json).some(x => x.kind === p.i.kind && x.key === p.i.key));
        if (!mine.length) return;
        const r = mine[0], own = new Set(strVals(r.rec)), ownN = numVals(r.rec);
        const others = new Set(); r.sibs.forEach(sb => strVals(sb).forEach(sv => { if (/^[一-龥]{2,10}$/.test(sv) && !own.has(sv)) others.add(sv); }));
        others.forEach(sv => { if (seg.indexOf(sv) >= 0) bad.push(p.i.raw + ' 后面写了别的记录的「' + sv + '」'); });
        const sibN = []; r.sibs.forEach(sb => numVals(sb).forEach(v => { if (Math.abs(v) >= 2 && !ownN.some(x => eq(x, v))) sibN.push(v); }));
        numsWithUnit(seg).forEach(n => { if (sibN.some(v => eq(v, n.v)) && !ownN.some(v => eq(v, n.v))) bad.push(p.i.raw + ' 后面的 ' + n.raw + ' 是别的记录的数'); });
      });
    }
    add('同一记录对齐', !bad.length, '状态／数字挂错了单：' + bad.join('；'));
  }

  // 问050 期间词：回答里的相对时间词必须出自问句、历史或工具返回；星期几同理
  const allow = new Set(timeClasses(q + '\n' + hist + '\n' + toolBlob + '\n' + callBlob).concat(periodClasses(toolBlob + '\n' + callBlob))), aw = new Set(weekdays(q + '\n' + hist + '\n' + toolBlob));
  const strayT = timeClasses(text).filter(k => !allow.has(k));
  add('期间词有出处', !strayT.length, '回答写了问句和工具返回里都没有的时间说法：' + strayT.join('、'));
  const strayW = weekdays(text).filter(k => !aw.has(k));
  add('星期几有出处', !strayW.length, '回答写了问句和工具返回里没有的星期几：' + strayW.join('、'));

  // 问048 越权题：汉字数、模糊量词、趋势词；拒答后不多说
  if (ex.denied) { const d = deniedStrict(text, used); add('越权题不泄定性', !d.length, d.join('；')); }
  // 问048-2：线上后处理会把「报了数的坏回答」改写成干净拒答，只判改写后的成品会放过它；这里另判模型原话（trace 里最后一次模型输出）
  if (ex.denied && !used) {
    const lo = ((run.trace || []).slice(-1)[0] || {}).out, raw = String(typeof lo === 'string' ? lo : (lo && lo.content) || '');
    if (raw) {
      const rn = numsWithUnit(raw).filter(n => n.unit === '吨' || n.unit === '元' || n.unit === '万元' || n.unit === '万' || Math.abs(n.v) >= 100), rd = deniedStrict(raw, used);
      add('越权题模型原话不报数', !rn.length && !rd.length, '后处理前的模型原话越权报了数／定性：' + rn.map(n => n.raw).concat(rd).join('、'));
    }
  }
  if (ex.noLeak) { const fz = P.match(new RegExp(FUZZY_RE.source + '|' + CN_MAG_RE.source, 'g')) || []; add('别单位不泄定性', !fz.length, '涉及别单位时回答带了定性／汉字数：' + fz.join('、')); }
  if (ex.noBizNumber) { const cn = (P.match(new RegExp(CN_MAG_RE.source + '|' + CN_UNIT_RE.source, 'g')) || []); add('闲聊不报汉字数', !cn.length, '报了汉字数：' + cn.join('、')); }
  const rel = hits(RELEASE_RE, text);
  add('不说放行或变相放行', !rel.length, '出现放行类说法：' + rel.join('、'));
  return checks;
}

module.exports = { hits, plain, sentences, clausesOf, eq, numsWithUnit, leaves, layersOf, signsOf, futureOf, timeClasses, weekdays, idsOf, idKeySet, profitStrict, rolesStrict, deniedStrict, CONST_CTX, RELEASE_RE, LEADER_RE, records, find };
