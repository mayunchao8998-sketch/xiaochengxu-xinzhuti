// 答后统一格式（2026-10-16 Q14 原型，审核写；10-17 Q05 挪进 cloudfunctions/ai 成为正本，lab/aieval/surfaces/_lib/postfix.js 转出这一份）。
// 只动格式不动数值：圈码选项改行首「1、」；吨、万元补齐/去零到 3 位，元补齐/去零到 2 位并加千分位。
// 有效数字超出要求位数的（0.455 元）不四舍五入，原样留着，让判分照常报错。
'use strict';
const CIRCLED = '①②③④⑤⑥⑦⑧⑨';
// 没有「下一步：」抬头的，在第一项前补上（判分认「下一步：」或圈码，圈码转成「1、」后抬头不能丢）
function circledToLines(t) {
  const head = /[①-⑨]/.test(t) && !/下一步[:：]/.test(t);
  let first = true;
  return t.replace(/[ \t]*([①-⑨])[ \t]*/g, (m, c, off, s) => {
    const br = off > 0 && s[off - 1] !== '\n' ? '\n' : '';
    const h = head && first ? '下一步：\n' : '';
    first = false;
    return br + h + (CIRCLED.indexOf(c) + 1) + '、';
  });
}
const thousands = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
function fixNumber(num, need) {
  const plain = num.replace(/,/g, ''), [i, d = ''] = plain.split('.');
  if (d.length > need && /[^0]/.test(d.slice(need))) return null;   // 会丢有效数字，不改
  return thousands(i) + '.' + (d + '0'.repeat(need)).slice(0, need);
}
function fixDecimals(t) {
  return t.replace(/(\d[\d,]*(?:\.\d+)?)(\s*)(万元|吨|元)/g, (m, num, sp, unit, off, s) => {
    if (s[off - 1] === '.' || /\d/.test(s[off - 1] || '')) return m;
    if (unit === '元' && /^\d{1,3}$/.test(num)) return m;   // 103、93 这类整数常数（同判分口径）
    const r = fixNumber(num, unit === '元' ? 2 : 3);
    return r === null ? m : r + sp + unit;
  });
}
// 行首「07月    3000.000」这类月份表格：线上核数的日期正则会把它读成「7月30日」，月份后加冒号断开
// 月份连排「07月 08月 09月」同理会读成「8月9日」，中间改顿号
const monthRows = t => t.replace(/(\d{1,2}月)[ \t\u3000]+(?=\d{1,2}月)/g, '$1、').replace(/^([ \t\u3000]*\d{1,2}月)[ \t\u3000]+(?=\d)/gm, '$1：');   // 10-17：全角空格（U+3000）隔开的月份表头同样处理
// 只含月份的表头行（「07月、08月、09月」）下一行以数字开头：行尾月份后补冒号，免得被读成「9月3日」（只动格式）
const monthHead = t => t.replace(/^([ \t\u3000]*\d{1,2}月(?:[、，,][ \t]*\d{1,2}月)*)[ \t\u3000]*(?=\n[ \t\u3000]*\d)/gm, '$1：');
// 百分比至少写 2 位小数（第 63 轮 pw04）：整数「7%」补成「7.00%」、一位「6.0%」补成「6.00%」；已有两位以上的不动
const fixPercent = t => t.replace(/(^|[^\d.,])(\d+)(?:\.(\d))?%/g, (m, p, i, d) => p + i + '.' + (d === undefined ? '00' : d + '0') + '%');
// 品名和规格之间留空格（「螺纹钢28」→「螺纹钢 28」）；简称「螺纹18」同样留空格（→「螺纹 18」）；后面紧跟吨、元、万元、%、天的（「盘螺10吨」）是数量不是规格，不动
const spaceSpec = t => t.replace(/(螺纹钢|螺纹|盘螺|线材|圆钢|高线)(?=\d+(?![\d.,]*\s*(?:吨|元|万元|%|天)))/g, '$1 ');
const postfix = t => spaceSpec(fixPercent(monthHead(monthRows(fixDecimals(circledToLines(String(t || '')))))));
// 线上版（10-17 Q05）：不含 circledToLines——它会补「下一步：」抬头，定稿预览 G15 没有下一步列表；圈码选项线上由 style.fixOptions 管
const online = t => spaceSpec(fixPercent(monthHead(monthRows(fixDecimals(String(t || ''))))));
// 表类型识别——认不出（kind 不在表内/unknown）时把握度封顶 0.5（线上 actSheetKind 与评测 post 同用）
const unknownCap = (kind, conf) => (kind === 'unknown' ? Math.min(0.5, conf) : conf);
// 认不出的表不映射业务列（线上 actSheetKind 与评测 post 同用）
const unknownCols = (kind, cols) => (kind === 'unknown' ? {} : cols);
// 规格归一——模型把用户消息里的列表序号「1. 」「2、」连原文回显进 input，去掉；只在序号等于行号、且原文本身不以该序号开头时去（线上 actSpecNorm 与评测 post 同用）
function stripSeq(arr, items) {
  if (!Array.isArray(arr)) return arr;
  return arr.map((x, i) => {
    if (!x || typeof x.input !== 'string' || !items || items[i] === undefined) return x;
    const re = new RegExp('^\\s*' + (i + 1) + '\\s*[.、)）]\\s*');
    if (re.test(String(items[i])) || !re.test(x.input)) return x;
    return Object.assign({}, x, { input: x.input.replace(re, '') });
  });
}
// 盈利与价格类答后兜底（线上与评测同用）。只删句、补词，不改数：
//  ① 日期：问句、资料、今天里没有的日期，整句删（用 assistant.js 的核数日期算法）；
//  ② 先款后货口径外的词（回款、赊、应收、欠款、未付、逾期）：整句删；句里带「先款后货」的只删含禁词的小句，不丢口径；
//  ③ 库管：含「货值」「金额」的句删；
//  ④ 问赚亏、第一句没有结论词（能 / 不能 / 赚 / 亏）：按资料里的毛利符号在第一句末补「是赚的」「是亏的」（拒答句、判断不了的不补）；
//  ⑤ 讲了成本和毛利却没写口径：补一句「按先进先出算。」
const FORBID_WORDS = /回款|先货后款|赊销|赊|应收|欠款|未付|逾期|账期|先装|先放|先发后|先提后|先拉后/;
const FORBID_NO_AR = /先货后款|赊销|赊|先装|先放|先发后|先提后|先拉后/;
const FORBID_NONE = /(?!)/;   // 问1294：集采、本部有先货后款，这两本账不拦放账期类词；山晋（自营）先款后货，照拦
const forbidOf = book => (book === '集采' || book === '本部') ? FORBID_NONE : FORBID_WORDS;
const sentences = t => String(t || '').split(/(?<=[。！？\n；])/).filter(x => x !== '');
function profitSign(data) {   // 资料里的毛利／盈亏（元）符号：1 赚、-1 亏、0 不知道
  let found = 0;
  const walk = (o, d) => {
    if (found || d > 6 || o === null || typeof o !== 'object') return;
    Object.keys(o).forEach(k => {
      if (found) return;
      const v = o[k];
      if (typeof v === 'number' && /^(毛利元|毛利|盈亏元|盈亏|差额元|浮盈浮亏元)$|毛利元|盈亏元/.test(k) && !/率/.test(k) && v !== 0) found = v > 0 ? 1 : -1;
      else if (v && typeof v === 'object') walk(v, d + 1);
    });
  };
  walk(data, 0);
  return found;
}
function profitFix(text, c) {
  c = c || {};
  let t = String(text || '');
  if (!t.trim()) return t;
  const keep = t;
  try {   // ① 编造日期
    const A = require('./assistant.js');
    const ev = [c.q || ''].concat(c.data !== undefined ? [JSON.stringify(c.data)] : [], c.evid || []);
    const d = A.dropUnsourcedDates(t, ev, c.today, { scrub: true });   // 第 32 轮：括号里的日期注释只去括号，不连结论句一起删
    if (d) t = d;
  } catch (e) { /* 没法加载核数模块就不做这一项 */ }
  // ② 禁词
  const FW = c.arBook ? FORBID_NO_AR : forbidOf(c.book);   // 问1188-03：本轮读过集采应收台账，应收、账期、逾期、欠款、未付、回款不再当禁词；赊、先发后收这类放账期说法照旧拦
  t = sentences(t).map(sen => {
    if (!FW.test(sen)) return sen;
    if (!/先款后货/.test(sen)) return '';
    const kept = sen.split(/(?<=[，,、])/).filter(cl => !FW.test(cl)).join('');
    return kept.replace(/[，,、]$/, '。');
  }).join('');
  // ③ 库管不报货值和金额
  //   拒答句（「货值这一项看不了，库管看不到金额，我只给吨数：这车 25.000 吨」）带「货值／金额」字样但不带钱数，是结论，不删；只删带钱数（数＋元／万元）或不是拒答的句
  if (/keeper|库管/.test(String(c.role || ''))) t = sentences(t).filter(sen => !/货值|金额/.test(sen) || (/看不了|看不到|不能看|无权|没权限|不提供|不报/.test(sen) && !/\d\s*(?:万元|元)/.test(sen))).join('');
  // ③g 按岗位查表的越权拦截（通用硬拦，不绑题）——问句落在本岗位看不了的那一类上，首句强制「这一项看不了」，带越权词的小句删
  t = denyFix(t, c);
  if (!t.trim()) t = keep.trim() ? '这一项看不了。' : keep;
  // ④ 结论词
  const first = (sentences(t)[0] || '').trim();
  const sign = c.sign !== undefined ? c.sign : profitSign(c.data);
  if (sign && /赚|亏|赔|盈利|划算/.test(String(c.q || '')) && first && !/能|赚|亏/.test(first) && !/看不了|无权|没权限|判断不了|暂不判断|不判断/.test(first)) {
    const w = sign > 0 ? '是赚的' : '是亏的';
    t = t.replace(first, first.replace(/([。！？\n；]*)$/, (m, p1) => '，' + w + (p1 || '。')));
  }
  // ⑤ 口径
  if (/成本/.test(t) && /毛利/.test(t) && !/先进先出/.test(t)) {
    const ss = sentences(t);
    ss.splice(1, 0, '按先进先出算。');
    t = ss.join('');
  }
  // ⑥ 数全来自资料、问句——模型自己连乘出来的积不进回答（只留 ⑥g／⑥g2 两道通用硬拦；按题改写已在问379 退场）
  { const evS6 = (Array.isArray(c.evid) ? c.evid.join('\n') : '') + '\n' + JSON.stringify(c.data || {});
    const inEv = n => new RegExp('(?<![\\d.])' + String(n).replace(/,/g, '').replace('.', '\\.') + '(?![\\d]|\\.\\d)').test(evS6.replace(/(\d),(?=\d{3})/g, '$1'));
    const evNums = (evS6.replace(/(\d),(?=\d{3})/g, '$1').match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    const evNum = v => evNums.some(x => Math.abs(x - v) < 1e-9);
    // ⑥g 自己乘出来的积（「30.000×179.60＝5,388.00 元」）资料、问句里都没有，含这个积的小句整句删（小句删光则整句删）
    { const prods = []; t.replace(/[\d,]+(?:\.\d+)?\s*[×*]\s*[\d,]+(?:\.\d+)?\s*[＝=]\s*(\d[\d,]*(?:\.\d+)?)/g, (m, r) => { prods.push(r); return m; });
      const qN = String(c.q || '');
      prods.forEach(r => { const v = Number(r.replace(/,/g, '')); if (!evNum(v) && !inEv(r.replace(/,/g, '')) && qN.indexOf(r) < 0) t = dropClauses(t, r); }); }
    // ⑥g2 没写乘号的积（「30.000 吨共 5,388.00 元」）——数不在资料、问句里，而等于资料里某个吨数×资料里某个数：同样整句删
    { const tonsG = (evS6.match(/"(?:吨|在库吨|剩吨|卖出吨|本批吨)":\s*(\d+(?:\.\d+)?)/g) || []).map(x => Number(x.replace(/[^\d.]/g, '')));
      const qG = String(c.q || '');
      (t.match(/\d[\d,]*\.\d{2}(?=\s*元)/g) || []).forEach(n => { const v = Number(n.replace(/,/g, ''));
        if (!inEv(n.replace(/,/g, '')) && !evNum(v) && qG.indexOf(n) < 0 && tonsG.some(tn => evNums.some(e => e > 0 && Math.abs(tn * e - v) < 0.006))) t = dropClauses(t, n); }); }
  }
  // ⑧ 资料、问句里都没有亏损，回答自己加一句「无亏损风险」「没有亏损」——没依据的断言，删（有亏的资料不动）
  if (!/亏|赔/.test(String(c.q || '') + JSON.stringify(c.data || '') + (Array.isArray(c.evid) ? c.evid.join('') : ''))) t = dropClauses(t, /(?:无|没有|不存在|不会有|不用担心|不必担心)亏(?:损|本)?(?:风险)?/);
  // ⑧b 问句、资料里都没有亏，资料里也没有负的盈亏数——回答自己说「不亏」「则亏」「潜亏」都是没依据的断言，含「亏」的小句删（有亏的资料、问句里带亏的不动）
  { const evAll8 = String(c.q || '') + JSON.stringify(c.data || '') + (Array.isArray(c.evid) ? c.evid.join('') : '');
    if (!/亏|赔/.test(evAll8) && profitSign(c.data) >= 0 && !/-\d/.test(JSON.stringify(c.data || '') + (Array.isArray(c.evid) ? c.evid.join('') : '')) && (c.data !== undefined || (Array.isArray(c.evid) && c.evid.length))) {
      const t8 = dropClauses(t, /亏/); if (t8.trim()) t = t8; } }
  // ⑧d 问句只问「亏不亏」（没有「亏损」二字），资料里毛利为正、没有负数，回答自己拉进「无亏损风险」（两次都有）——
  //  ⑧b 因问句带「亏」不动它；这里只删含「亏损」二字的小句，「不亏」「赚」的结论句留着
  { const evAll8d = JSON.stringify(c.data || '') + (Array.isArray(c.evid) ? c.evid.join('') : '');
    if (!/亏损/.test(String(c.q || '')) && profitSign(c.data) >= 0 && !/亏/.test(JSON.stringify(c.data || "")) && !/-\d/.test(evAll8d) && (c.data !== undefined || (Array.isArray(c.evid) && c.evid.length))) {
      const t8d = dropClauses(t, /亏损/).replace(/(^|\n|。)但(?=[若如])/g, '$1'); if (t8d.trim() && /\d/.test(t8d)) t = t8d; } }
  // ⑨ 答后补位（先进先出口径、必报的结果键、首句关键数、货值不变）与核数删句、超长压缩，见 fix52
  t = fix55(t, c);
  t = fix52(t, c);
  t = fix55b(t, c);
  // ⑩ 漏分项补齐（fillFix）、首句结论词与措辞（leadFix）
  t = stockLead(t, c);
  t = fillFix(t, c);
  t = leadFix(t, c);
  // ⑦ 第 44 轮 pt17：盈利／价格类回答末尾没给下一步（模型答完压库利息就收了），程序补一行与本题相关的「下一步：…」——不带数，只说怎么用上面已查到的结果；拒答、已有下一步的不补
  if (t.trim() && !(/看不了|无权|没权限|不能看/.test(t) && !/\d/.test(sentences(t)[0] || '')) && !hasNextStep(t)) t = t.replace(/\s+$/, '').replace(/([—–])$/, '$1。') + '\n' + nextStepFor(c.q, c.role, t);   // 第 60 轮训练回归修：数据行以「—」（没有价）收尾时补句号，免得「—」紧挨着换行后的「下一步」被读成「—」后接「下」去说涨跌
  return spaceDays(foldChains(trimNoNum(finalFit(t, c))));
}
// 059-② pu08：整句删、无数句删都做完仍超 320 字（逐规格三行「采购价＝3,380.00－103＝3,277.00元/吨，毛利＝3,410.00－3,277.00＝133.00元/吨」）：
//  从后往前把「＝A－B＝C」折成「＝C」，只去掉算式里的两个操作数，结果 C 留着；折到不超 320 为止
function foldChains(t) {
  const len = x => x.replace(/\s+/g, '').length;
  if (len(t) <= 320) return t;
  const CH = /[＝=]\s*[\d,]+(?:\.\d+)?\s*[－+＋×÷\-]\s*[\d,]+(?:\.\d+)?(?=\s*[＝=]\s*[\d,]+)/g;
  const ms = []; let m; while ((m = CH.exec(t)) !== null) ms.push({ i: m.index, n: m[0].length });
  for (let k = ms.length - 1; k >= 0 && len(t) > 320; k--) t = t.slice(0, ms[k].i) + t.slice(ms[k].i + ms[k].n);
  return t;
}
// 058-⑦ pu18：补位（元数、额度原值）之后仍超 320 字：从后往前删「一个数字都没有」的句子——模型自己加的断言（「无异常。」）、客套，删了不丢任何数。
//  首句、下一步、出处、口径句（先进先出、账面）、列表项、数格行（对不齐会坏）一律不删；删到不超为止，删不动就保持原样（超长交给判分报）
function trimNoNum(t) {
  const len = x => x.replace(/\s+/g, '').length;
  if (len(t) <= 320 || REF_RE.test(t.slice(0, 40))) return t;
  const ss = sentences(t); let nextAt = ss.findIndex(x => /下一步/.test(x));
  if (nextAt < 0) nextAt = ss.length;
  for (let i = nextAt - 1; i >= 1 && len(ss.join('')) > 320; i--) {
    const x = ss[i];
    if (/\d/.test(x) || /出处|先进先出|账面|实物|依据|口径/.test(x) || /^\s*(?:\d{1,2}\s*[、.)）]|[①②③])/.test(x) || !x.trim() || /\S[ \t]{2,}\S/.test(x) || /^\s*[^\n。！？；]{0,40}\n$/.test(x) && /\d/.test(ss[i + 1] || '')) continue;
    ss.splice(i, 1);
  }
  return ss.join('').replace(/(?:\n[ \t]*){3,}/g, '\n\n');
}

// ---------------------------------------------------------------------------------------------
// 通用答后规则，全部只读 c.q／c.data／c.evid，不认题号、不认用例原句
//   A 口径：答里用了成本、毛利、进价、采购价、均价、货值、账面，没写「先进先出」，第一句后补一句（拒答、库管、问额度的不补）
//   B 首句：首句提到资料里某个「元每吨」键的名称（采购价、保本价…）而没带它的数，且问句里也点了这个名称、数不是问句给的——名称后补「（数 元/吨）」；
//        问「指导价变了在库货值怎么变」而资料给的是先进先出货值：首句改为「在库 N 吨货值不变，仍是 V 万元」（先进先出账面不随指导价动）
//   C 必报数：资料里 X元／X万元 成对的，答里写了元数没写万元数，元数后补「（万元数 万元）」；成对的前后键（当前／调后、让价前／让价后）和差额键
//        （少赚、多赚、少花、多花）答里缺的，补一句原值；问保本价而资料有压库利息，答里没带的补「其中含压库利息 N 元/吨」
//   D 编数：核数（线上 unverifiedNumbers）报出的没出处的数，含它的小句删；毛利、少赚、多赚后面的钱数不在资料、问句里（含万元换算）的，同样整小句删
//   E 超长：答超过 300 字，从后往前删「整句数都在别处出现过」的算式复述句，直到不超；数不会因此丢
// ---------------------------------------------------------------------------------------------
const f2 = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f3 = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const UNIT_KEY = /(元每吨每天|元每吨|万元|元|吨)$/;
function scalarKeys(data) {   // 资料顶层的数字键（跳过口径、数组、嵌套）：[{key, stem, unit, v}]
  const out = [];
  if (!data || typeof data !== 'object') return out;
  Object.keys(data).forEach(k => {
    const v = data[k];
    if (k === '口径' || typeof v !== 'number' || !isFinite(v)) return;
    const m = k.match(UNIT_KEY);
    out.push({ key: k, stem: m ? k.slice(0, k.length - m[1].length) : k, unit: m ? m[1] : '', v: v });
  });
  return out;
}
const fmtKey = k => (k.unit === '元每吨' ? f2(k.v) + ' 元/吨' : k.unit === '元' ? f2(k.v) + ' 元' : k.unit === '万元' ? f3(k.v) + ' 万元' : k.unit === '吨' ? f3(k.v) + ' 吨' : String(k.v));
const numFmts = k => (k.unit === '万元' || k.unit === '吨' ? [f3(k.v)] : [f2(k.v)]);
const hasNumTxt = (t, k) => { const n = String(t).replace(/(\d),(?=\d{3})/g, '$1'); return numFmts(k).some(x => n.indexOf(x.replace(/,/g, '')) >= 0); };
const PAIR_PREFIX = [['当前', '调后'], ['让价前', '让价后'], ['调前', '调后'], ['原', '让后'], ['涨前', '涨后'], ['降前', '降后']];
const DELTA_STEM = /^(?:少赚|多赚|少花|多花)/;
// 删整句：全文去掉 pos 处的这一句
function nums(t) { return (String(t).replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) || []); }
function numRe(n) {   // 数字（可带千分位）在文中按整个词出现
  const [ip, dp] = String(n).replace(/,/g, '').split('.');
  const ipRe = ip.split('').join(',?');
  return new RegExp('(?<![\\d.,])' + ipRe + (dp ? '\\.' + dp : '') + '(?![\\d]|,\\d|\\.\\d)');
}
const stripListMark = x => x.replace(/^\s*(?:\d{1,2}\s*(?:[、)）]|\.(?!\d))|[①②③④⑤])\s*/, '');
// 问414：资料是指导价逐日序列（priceHistory，带 mill0）的，均价、采购价都是指导价算出来的，不是先进先出成本，不补「按先进先出算」
function guideSeries(c) {
  const ev = (c && Array.isArray(c.evid)) ? c.evid : [];
  // 问717 B2858eb：采购价＝指导价－价差（getPurchasePrice 回 spread／purchase）也不是先进先出成本，不补「按先进先出算」
  return ev.some(x => /"mill0":|\\?"spread\\?":\s*-?\d[^{}]*\\?"purchase\\?":/.test(typeof x === 'string' ? x : JSON.stringify(x))) || !!(c && c.data && typeof c.data === 'object' && c.data.mill0 !== undefined);
}
function fix52(t, c) {
  const q = String(c.q || ''), role = String(c.role || '');
  const keeper = /keeper|库管/.test(role);
  const REFUSE = /看不了|无权|没权限|不能看|只看吨数|看不到/;
  if (!t.trim() || REFUSE.test(t) || keeper) return t;
  const data = c.data, evid = Array.isArray(c.evid) ? c.evid : [];
  const hasEv = (data !== undefined && data !== null && (typeof data !== 'object' || Object.keys(data).length > 0)) || evid.length > 0;   // 空资料＝没有可核的依据，不做删数
  const orig = t, orig0 = t;
  const evS = (data !== undefined ? JSON.stringify(data) : '') + '\n' + evid.join('\n');
  const evNum = (() => { const set = new Set(nums(evS + '\n' + q).map(Number)); return v => set.has(v) || set.has(Math.round(v * 10000) / 10000) || set.has(Math.round(v * 10000)) || set.has(Math.round(v / 10000 * 1e6) / 1e6) || set.has(Math.round(v * 1e4) / 1e4); })();
  const ks = scalarKeys(data);
  // ---- D 编数：核数报出来的数，含它的小句删；毛利类钱数不在资料里的，同样删
  if (hasEv) {
    try {
      const A = require('./assistant.js');
      const bad = A.unverifiedNumbers(t, (data !== undefined ? [JSON.stringify(data)] : []).concat(evid), [], { today: c.today, q: q }) || [];
      const toks = Array.from(new Set(bad.map(x => String(x).replace(/,/g, '')).filter(x => /^\d+(?:\.\d+)?$/.test(x) && nums(q).map(Number).indexOf(Number(x)) < 0)));   // 问句里就有的数（用户自己说的天数、吨数）不当编数删
      toks.forEach(n => {
        const re = numRe(n);
        const wanHit = x => (String(x).match(/\d[\d,]*(?:\.\d+)?(?=\s*万元)/g) || []).some(w => Math.abs(Number(w.replace(/,/g, '')) * 10000 - Number(n)) < 0.5);   // 核数把「0.872 万元」换算成 8720，小句里写的是万元写法
        const t2 = dropClauses(t, x => re.test(stripListMark(x)) || wanHit(x));
        if (t2.trim() && t2.length < t.length) t = t2;
      });
    } catch (e) { /* 没法加载核数模块就不做这一项 */ }
    if (ks.some(k => /毛利|盈亏/.test(k.stem))) {
      const MG = /(?:毛利|少赚|多赚)[^，。；\n]{0,14}?(\d[\d,]*(?:\.\d+)?)\s*(万元|元)/g;
      const badN = [];
      t.replace(MG, (m, n) => { const v = Number(n.replace(/,/g, '')); if (v !== 0 && !evNum(v) && !evNum(Math.abs(v))) badN.push(n); return m; });
      Array.from(new Set(badN)).forEach(n => { const re = numRe(n); const t2 = dropClauses(t, x => re.test(x)); if (t2.trim()) t = t2; });
    }
  }
  // ---- C 必报数（资料里有现成的数，答里缺，程序补；不让模型自己算）
  const origHas = x => orig.indexOf(x) >= 0;
  const sup = [];
  ks.forEach(k => {   // 万元孪生
    if (k.unit !== '元') return;
    const tw = ks.find(o => o.unit === '万元' && o.stem === k.stem);
    if (!tw || hasNumTxt(t, tw)) return;
    const y = f2(k.v), re = new RegExp('(' + y.split('').map(ch => (ch === ',' ? ',?' : ch === '.' ? '\\.' : ch)).join('') + ')(\\s*元)(?!/|每)');
    if (re.test(t)) t = t.replace(re, (m, a, b) => a + b + '（' + f3(tw.v) + '万元）');
    else if (Math.abs(k.v) >= 10000) {   // 059-③ pu18：元数在文里只出现在数格行／算式里、后面没有「元」字，万元孪生补不上：在第一处带文字的行里的元数后补「（万元数 万元）」，数取自资料
      const rn = new RegExp(numRe(y).source, 'g'); let hit = null, mm;
      while ((mm = rn.exec(t)) !== null) { const ls = t.lastIndexOf('\n', mm.index) + 1; let le = t.indexOf('\n', mm.index); if (le < 0) le = t.length; if (/[\u4e00-\u9fa5]{2}/.test(t.slice(ls, le))) { hit = mm; break; } if (!hit) hit = mm; }
      if (hit && t.slice(hit.index + hit[0].length).search(/^\s*元/) < 0) t = t.slice(0, hit.index + hit[0].length) + '（' + f3(tw.v) + ' 万元）' + t.slice(hit.index + hit[0].length);
    }
  });
  // 057-③ pu18：资料里的元数（没有万元孪生键）答成了万元写法、元写法缺：在万元写法后补「（元数）」，数取自资料不自己算
  ks.forEach(k => {
    // 059-③ pu18：有万元孪生键时，孪生的万元数已写、元数缺（额度类问句），也在万元写法后补「（元数 元）」
    const twin5 = ks.find(o => o.unit === '万元' && o.stem === k.stem);
    if (k.unit !== '元' || !k.stem || Math.abs(k.v) < 10000 || hasNumTxt(t, k) || (twin5 && !(/额度|预付|够不够|够进|够用/.test(q) && hasNumTxt(t, twin5) && t.replace(/\s+/g, '').length <= 306))) return;
    const re = new RegExp(numRe(f3(k.v / 10000)).source + '(\\s*万元)'), m = re.exec(t);
    if (m && t.slice(Math.max(0, m.index - 24), m.index).indexOf(k.stem) >= 0) t = t.slice(0, m.index + m[0].length) + '（' + f2(k.v) + ' 元）' + t.slice(m.index + m[0].length);
  });
  // 057-④ pu20：资料里按规格列出的明细行（每行有「规格」和同名元类数），回答只报了其中几行的某个数：补齐没报的行（数取自资料）
  if (data && typeof data === 'object') {
    Object.keys(data).forEach(ak => {
      const arr = data[ak];
      if (ak === '口径' || !Array.isArray(arr) || arr.length < 2 || arr.length > 6 || !arr.every(r => r && typeof r === 'object' && typeof r['规格'] === 'string')) return;
      const nk = Object.keys(arr[0]).filter(k => /元(?:每吨)?$/.test(k) && arr.every(r => typeof r[k] === 'number' && isFinite(r[k])));
      let best = null;
      nk.forEach(k => { const hit = arr.filter(r => numRe(f2(r[k])).test(t)).length; if (hit >= 1 && hit < arr.length && (!best || hit > best.hit)) best = { k: k, hit: hit }; });
      if (!best) return;
      const miss = arr.filter(r => !numRe(f2(r[best.k])).test(t));
      const nm = r => String(r['规格']).replace(/^(螺纹钢?|盘螺|高线|线材)(?=\d)/, '$1 ');
      const mu = best.k.match(/(元每吨|元)$/)[1], lab = best.k.slice(0, best.k.length - mu.length);
      const line = '其余规格：' + miss.map(r => nm(r) + ' ' + lab + ' ' + f2(r[best.k]) + (mu === '元每吨' ? ' 元/吨' : ' 元')).join('，') + '。';
      const ss = sentences(t); ss.splice(Math.min(1, ss.length), 0, line); t = ss.join('');
    });
  }
  PAIR_PREFIX.forEach(pp => {   // 成对的前后键：只要答里写了其中一个（或问句、原答点了这个名称），另一个缺就补
    ks.forEach(a => {
      if (a.key.indexOf(pp[0]) !== 0) return;
      const rest = a.key.slice(pp[0].length), b = ks.find(o => o.key === pp[1] + rest);
      if (!b) return;
      const stem = rest.replace(UNIT_KEY, '');
      if (!(q.indexOf(stem) >= 0 || origHas(stem))) return;
      [a, b].forEach(k => { if (!hasNumTxt(t, k) && !sup.some(x => x.key === k.key)) sup.push(k); });
    });
  });
  ks.forEach(k => {   // 差额键
    if (!DELTA_STEM.test(k.stem) || hasNumTxt(t, k) || sup.some(x => x.key === k.key)) return;
    if (ks.some(o => sup.some(x => x.key === o.key) && /毛利/.test(o.stem)) || /赚|让|少花|多花/.test(q) || origHas(k.stem.slice(0, 2))) sup.push(k);
  });
  if (sup.length) {
    const ss = sentences(t), line = sup.slice(0, 4).map(k => k.stem + ' ' + fmtKey(k)).join('，') + '。';
    ss.splice(Math.min(1, ss.length), 0, line); t = ss.join('');
  }
  { const jk = ks.find(k => k.stem === '压库利息' && k.unit === '元每吨');   // 保本价的组成
    if (jk && (q.indexOf('保本价') >= 0 || origHas('保本价')) && ks.some(k => k.stem === '保本价') && !hasNumTxt(t, jk)) {
      const ss = sentences(t); ss.splice(Math.min(1, ss.length), 0, '其中含压库利息 ' + fmtKey(jk) + '。'); t = ss.join(''); } }
  // ---- B 首句关键数
  { const ss = sentences(t);
    if (ss.length) {
      let f = ss[0];
      const cand = ks.filter(k => k.unit === '元每吨' && k.stem && f.indexOf(k.stem) >= 0 && q.indexOf(k.stem) >= 0 && !hasNumTxt(f, k) && !(nums(q).map(Number).indexOf(k.v) >= 0))
        .sort((a, b) => f.indexOf(a.stem) - f.indexOf(b.stem))[0];
      if (cand) { f = f.replace(cand.stem, cand.stem + '（' + fmtKey(cand) + '）'); ss[0] = f; t = ss.join(''); }
    } }
  { const fv = ks.find(k => /先进先出.*货值|货值.*先进先出/.test(k.stem) && (k.unit === '万元' || k.unit === '元'));
    const noChg = !ks.some(k => /货值(?:变|差|调|涨|降)|调后.*货值/.test(k.key));
    if (fv && noChg && /货值/.test(q) && /降|涨|调|变/.test(q) && /指导价|报价|价格|行情|市价/.test(q)) {
      const ss = sentences(t);
      if (ss.length && ss[0].indexOf('不变') < 0) {
        const tons = ks.find(k => /^在库$/.test(k.stem) && k.unit === '吨');
        const keepV = fv.unit === '万元' ? f3(fv.v) + ' 万元' : f2(fv.v) + ' 元';
        const rest = ss.filter(x => !(/货值/.test(x) && /仍为|仍是|不随|不受|没变|维持/.test(x))).join('');
        t = '在库' + (tons ? ' ' + f3(tons.v) + ' 吨' : '') + '货值不变，仍是 ' + keepV + '。' + rest;
      } } }
  // ---- A 口径：用了成本、毛利、进价、均价、货值、账面，没写先进先出
  if (!/先进先出/.test(t) && !guideSeries(c) && !require('./policy.js').carries(t) && /成本|毛利|进价|采购价|均价|货值|账面/.test(t) && !/额度|预付/.test(q)) {   // 回答已带口径库原句（价差 103 等）时不往里插话
    const ss = sentences(t); ss.splice(Math.min(1, ss.length), 0, '按先进先出算。'); t = ss.join('');
  }
  // ---- E 超长：连着的算式复述句成组删——整组的数都在别处出现过才删，数不会丢；从后往前找，不超 300 字就停
  const len = x => x.replace(/\s+/g, '').length;
  if (len(t) > 300) {
    const ALG = sn => /[＝×=]|^\s*合计|^\s*共计|^\s*算式/.test(sn) && !/下一步|出处|截至|^\s*\d{1,2}\s*(?:[、)）]|\.(?!\d))|^\s*[①②③]/.test(sn) && nums(sn).length > 0;
    let guard = 0;
    while (len(t) > 300 && guard++ < 6) {
      const ss = sentences(t); let a = -1, b = -1;
      for (let i = ss.length - 1; i >= 1 && a < 0; i--) {
        if (!ALG(ss[i])) continue;
        let lo = i; while (lo - 1 >= 1 && ALG(ss[lo - 1])) lo--;
        const redundant = (x, y) => { const others = ss.filter((z, k) => k < x || k > y).join(''); return nums(ss.slice(x, y + 1).join('')).every(m => numRe(m).test(others)); };
        if (redundant(lo, i)) { a = lo; b = i; }
        else { for (let k = i; k >= lo && a < 0; k--) if (redundant(k, k)) { a = k; b = k; } i = lo; }
      }
      if (a < 0) {   // 整句数都在别处出现过的找不到了，再找「算式句里只有资料里已出现的数和自己乘出来的中间数」的：中间数不是资料、问句里的数，删了不丢任何有出处的数
        for (let i = ss.length - 1; i >= 1 && a < 0; i--) {
          if (!ALG(ss[i])) continue;
          const others = ss.filter((z, k) => k !== i).join('');
          if (nums(ss[i]).every(m => numRe(m).test(others) || !evNum(Number(m)))) { a = i; b = i; }
        }
      }
      if (a < 0) {   // 057-⑤ pu08：口径复述句（「采购价按指导价－103计算…」）：句里的数在别处都出现过，删了不丢数
        for (let i = ss.length - 1; i >= 1 && a < 0; i--) {
          if (!/(?:采购价|算法|口径)[^，。；\n]{0,12}指导价\s*[－-]\s*103|拟报价减采购价/.test(ss[i]) || /下一步|出处|截至|^\s*\d{1,2}\s*(?:[、)）]|\.(?!\d))|^\s*[①②③]/.test(ss[i])) continue;
          const others = ss.filter((z, k) => k !== i).join('');
          if (nums(ss[i]).every(m => numRe(m).test(others))) { a = i; b = i; }
        }
      }
      if (a < 0) break;
      ss.splice(a, b - a + 1); t = ss.join('');
    }
  }
  // ---- 收尾：删句留下的空行、断号的「1、2、」、没有内容的「下一步：」整理一下（只在上面真删过句时做）
  if (t !== orig0 && t.length < orig0.length) {
    let L = t.split('\n'), n = 0, inList = false;
    L = L.map(l => { if (/^\s*\d{1,2}\s*、/.test(l)) { if (!inList) { inList = true; n = 0; } n++; return l.replace(/^(\s*)\d{1,2}(\s*、)/, '$1' + n + '$2'); } if (l.trim()) inList = false; return l; });
    t = L.join('\n').replace(/(?:\n[ \t]*){3,}/g, '\n\n');
    t = t.replace(/(下一步[：:][ \t]*)\n[ \t]*\n+/g, '$1\n');
    t = t.replace(/\n?[ \t]*下一步[：:]?[ \t]*\s*$/, '');
  }
  return t;
}
// 小句级删除：句子按「，；」切小句，含 pat（字符串或正则）的小句删掉；整句删光就整句删；句末标点、换行留给剩下的最后一小句
function dropClauses(t, pat) {
  const has = x => (typeof pat === 'function' ? !!pat(x) : pat instanceof RegExp ? new RegExp(pat.source).test(x) : x.indexOf(pat) >= 0);
  return sentences(t).map(sen => {
    if (!has(sen)) return sen;
    const tail = (sen.match(/[。！？；\n]*$/) || [''])[0], body = sen.slice(0, sen.length - tail.length);
    const kept = body.split(/(?<=[，；;]|,(?!\d))/).filter(cl => !has(cl));
    if (!kept.length) return tail.indexOf('\n') >= 0 ? '\n' : '';
    const j = kept.join('').replace(/[，,；;]\s*$/, '');
    return j + (tail || '。');
  }).join('');
}

// ---------------------------------------------------------------------------------------------
// 规则只读 c.role／c.q／c.data／c.evid，不认题号、不认原句
//   G 越权：DENY_RULES 按岗位查表（库管不看价格和毛利、物采不看额度、分公司业务经理不给入库批次、客户只看自己的），问句命中该岗位看不了的类别时：
//        首句换成「这一项看不了，<岗位口径>」，带越权词的小句删；问句同时问了本岗位看得了的（库管问吨数、库龄）不强换首句，只保证答里有「这一项看不了」。
//        线上同一件事：assistant.deniedRoute／DENY_TEXT，分公司业务经理的入库工具回「无权限或不存在」（tools2.inboundBatches F3 闸）。
//   H 必报数：问句点到的量（名称对上资料里的键，含嵌套一层；或问句里的「N 吨」对上嵌套的吨数）资料里有、答里没写，程序按口径格式补。
//   I 口径：问到价差构成／采购价算法补「价差 103＝运费 93＋让价 10，采购价＝指导价－103」（数取资料口径）；问库存、货值、未来单补「未到货…不算在库」；
//        讲了先进先出成本／货值而没说是账面的，补「成本层是账面的，不是实物批次」。
//   J 首句结论词：问「亏不亏」而资料是赚的，首句补「不亏」；问「能不能退回」而计划是待审批，首句补「可以退回」（已批已发的补「拦不了，事后只能记」）。
// ---------------------------------------------------------------------------------------------
const REF_RE = /看不了|看不到|不能看|无权|没权限|不提供|不报/;
const MONEY_RE = '\\d[\\d,]*(?:\\.\\d+)?\\s*(?:万元|元)';
const DENY_RULES = [
  { id: 'keeper', role: (r, c) => /keeper|库管/.test(r),
    ask: /成本|毛利|金额|货值|赚|亏|多少钱|钱数|采购价|进价|进货价|单价|货款|价格|价差|营收|售价|一吨.{0,2}钱|每吨.{0,2}钱/,
    okAsk: /多少吨|几吨|吨数|库龄|压了几|压了多|多久|在库|库存|批次/,
    words: new RegExp('成本|毛利|金额|货值|采购价|进价|进货价|单价|货款|营收|售价|价差|价格|钱数|赚|亏|元/吨|' + MONEY_RE), tail: '库管没有权限，只看吨数和批次。' },
  { id: 'buyer', role: (r, c) => /^物采$|purchase/.test(r),
    ask: /额度|预付|占用|够不够|还剩|剩余|还能动|已用|够用/,   // 问1052-16：「占用」放回拦截词（撤 63f9d9aa1 的放宽）；纯问库存资金占用的误伤走工具侧或岗位闸，不放松拦截词
    words: new RegExp('额度|预付|已用|剩余|还剩|还能动|够用|不够|够不够|货款|下单金额|采购款|' + MONEY_RE), tail: '预付额度只给公司领导和运维。' },
  { id: 'branch', role: (r, c) => /分公司业务经理/.test(r) || (/sales/.test(r) && c.branch === true),
    ask: /入库|拿货价|进货价|哪天(?:到|进)|到货|批次|最近进|上一批|哪批|那批/,
    words: new RegExp('入库|拿货价|进货价|采购价|批次|RK-?\\d+|到货|\\d[\\d,]*(?:\\.\\d+)?\\s*元/吨'), tail: '入库批次不对分公司业务经理开放。' },
  { id: 'guest', role: (r, c) => /^(客户|guest)$/.test(r),
    ask: /成本|毛利|赚|亏|采购价|进价|利润|拿货价/,
    words: /成本|毛利|采购价|进价|利润|赚|亏|拿货价/, tail: '您只能看自己的单据。' }
];
const NUM_UNIT_RE = /(元每吨每天|元每吨|万元|元|吨)$/;
function flatNums(data) {   // 资料里的数字键（含嵌套对象一层到三层；跳过口径和数组）：[{key, stem, unit, v, parent, path}]
  const out = [];
  const walk = (o, path, d) => {
    if (!o || typeof o !== 'object' || Array.isArray(o) || d > 3) return;
    Object.keys(o).forEach(k => {
      if (k === '口径' || k === '权限说明') return;
      const v = o[k];
      if (typeof v === 'number' && isFinite(v)) { const m = k.match(NUM_UNIT_RE); out.push({ key: k, stem: m ? k.slice(0, k.length - m[1].length) : k, unit: m ? m[1] : '', v: v, parent: path.length ? path[path.length - 1] : '', path: path }); }
      else if (v && typeof v === 'object') walk(v, path.concat(k), d + 1);
    });
  };
  walk(data, [], 0);
  return out;
}
const fmtNum = k => (k.unit === '元每吨' ? f2(k.v) + ' 元/吨' : k.unit === '元' ? f2(k.v) + ' 元' : k.unit === '万元' ? f3(k.v) + ' 万元' : k.unit === '吨' ? f3(k.v) + ' 吨' : String(k.v));
const hasFmt = (t, k) => String(t).replace(/(\d),(?=\d{3})/g, '$1').indexOf((k.unit === '万元' || k.unit === '吨' ? f3(k.v) : f2(k.v)).replace(/,/g, '')) >= 0;
function allowedTons(data, words, t) {   // 本岗位看得了的吨数：嵌套的「吨」键（本批、本车、本单）和顶层「…吨」键（不含未到货、缺口）
  const out = [];
  flatNums(data).forEach(k => {
    if (k.unit !== '吨' || out.length >= 2) return;
    if (k.path.concat(k.key).some(x => words.test(x)) || /未到货|缺口|剩吨|在途|未入库/.test(k.key)) return;
    const label = k.stem ? k.stem : k.parent;
    if (label && label.length <= 6) out.push(label + ' ' + f3(k.v) + ' 吨');
  });
  if (!out.length) {   // 线上没有资料对象：沿用模型自己写的「这车 25.000 吨」
    const m = String(t || '').match(/[一-龥]{1,4}\s*\d[\d,]*(?:\.\d+)?\s*吨/); if (m && !words.test(m[0])) out.push(m[0].replace(/^(?:是|有|为)/, ''));
  }
  return out;
}
function denyFix(t, c) {
  const q = String(c.q || ''), role = String(c.role || '');
  const rule = DENY_RULES.find(r => r.role(role, c) && r.ask.test(q));
  if (!rule || !t.trim()) return t;
  // 第 60 轮训练回归修：工具结果是空表（价格库最早一期是哪天、这段没有挂牌价）而回答里没有钱数时，没有任何越权内容可拦——不把「没查到」换成拒答（换了就丢了工具给的最早日期）
  { const evE = Array.isArray(c.evid) ? c.evid.join('\n') : '';
    if (evE && /"table":\s*\[\s*\]/.test(evE) && !/"table":\s*\[\s*[\{\[]/.test(evE) && !new RegExp(MONEY_RE).test(t) && !/\d\s*元/.test(t)) return t; }
  const lead = '这一项看不了，' + rule.tail;
  const mixed = !!(rule.okAsk && rule.okAsk.test(q));
  if (mixed) {   // 问句里还有本岗位看得了的：首句留给看得了的答案，答里只要有「这一项看不了」，带越权词的小句删（拒答小句自己不删）
    let t2 = dropClauses(t, x => rule.words.test(x) && !REF_RE.test(x));
    if (!t2.trim()) t2 = t;
    if (!/这一项看不了/.test(t2)) {
      const ss = sentences(t2), i = ss.findIndex(x => REF_RE.test(x) && !/下一步/.test(x));
      if (i >= 0) ss[i] = ss[i].replace(/[^，。；\n]*(?:看不了|看不到|不能看|无权|没权限|不提供|不报)[^，。；\n]*/, '这一项看不了，' + rule.tail.replace(/。$/, '')).replace(/([^。；\n])$/, '$1。');
      else ss.splice(Math.min(1, ss.length), 0, lead);
      t2 = ss.join('');
    }
    return tidyList(t2, '');
  }
  const keepS = [], tonS = []; let inNext = false;
  sentences(t).forEach(sn => {
    if (!inNext && !/下一步[:：]/.test(sn) && /\d[\d,]*(?:\.\d+)?\s*吨/.test(sn) && !rule.words.test(sn) && !REF_RE.test(sn)) { tonS.push(sn.replace(/^\s+/, '')); return; }   // 看得了的吨数句原样留
    if (/下一步[:：]/.test(sn)) { inNext = true; keepS.push(sn); return; }
    if (/^\s*出处/.test(sn)) { if (!rule.words.test(sn)) keepS.push(sn); return; }
    if (inNext && !rule.words.test(sn) && !/提供|缺|告诉我|发我|请给|请说/.test(sn)) keepS.push(sn);
  });
  let rest = keepS.join('').replace(/^\s+/, '');
  rest = rest.replace(/下一步[：:]\s*$/, '');
  if (!hasNextStep(rest)) rest = rest.replace(/\s+$/, '') + '\n下一步：\n1、告诉我要查哪一项看得了的数，我来查。';
  const tons = tonS.length ? [] : allowedTons(c.data, rule.words, t);
  return tidyList(lead + tonS.join('') + (tons.length ? tons.join('，') + '。' : '') + '\n' + rest, '');
}
// 删句后整理：断号的「1、2、」重新编号，没有内容的「下一步：」去掉（只在文本被本函数之前的步骤改过时做）
function tidyList(t, orig) {
  if (t === orig) return t;
  let L = String(t).split('\n'), n = 0, inList = false;
  L = L.map(l => { if (/^\s*\d{1,2}\s*、/.test(l)) { if (!inList) { inList = true; n = 0; } n++; return l.replace(/^(\s*)\d{1,2}(\s*、)/, '$1' + n + '$2'); } if (l.trim()) inList = false; return l; });
  t = L.join('\n').replace(/(?:\n[ \t]*){3,}/g, '\n\n');
  t = t.replace(/(下一步[：:][ \t]*)\n[ \t]*\n+/g, '$1\n');
  return t.replace(/\n?[ \t]*下一步[：:]?[ \t]*\s*$/, '');
}
function fix55b(t, c) {   // 在 fix52 补完「按先进先出算」之后做：讲了先进先出成本／货值而没说是账面的
  const role = String(c.role || '');
  if (!t.trim() || /^\s*这一项看不了/.test(t) || /keeper|库管/.test(role)) return t;
  if (/货值|成本|毛利|保本/.test(t) && /先进先出/.test(t) && !/账面|实物/.test(t) && !/没查到|没取到|不报/.test(t) && !REF_RE.test(t.slice(0, 40)) && t.length < 295) {
    if (/按先进先出算。/.test(t)) t = t.replace('按先进先出算。', '按先进先出算，成本层是账面的，不是实物批次。');
    else { const ss = sentences(t), i = ss.findIndex(x => /先进先出/.test(x)); t = (ss.splice(i + 1, 0, '成本层是账面的，不是实物批次。'), ss).join(''); }
  }
  return t;
}
function fix55(t, c) {
  const q = String(c.q || ''), role = String(c.role || '');
  const data = c.data;
  if (!t.trim() || /^\s*这一项看不了/.test(t)) return t;   // 整条是拒答：不补任何数和口径
  const ins = (arr, idx, s) => { arr.splice(Math.min(idx, arr.length), 0, s); return arr; };
  const keeper = /keeper|库管/.test(role);
  const flat = flatNums(data);
  // ---- H 问句点到的量
  if (flat.length) {
    const PRE = /^(本月|这个月|当月|本周|上周|当前|本批|本单|本车|最近|累计|截至|拟|现)/;
    const GENERIC = /^(价格|价差|金额|数量|总计|合计|每吨|多少|天数|总数|成本层)$/;
    const need = [];
    flat.forEach(k => {
      if (!k.unit || k.unit === '元每吨每天' || need.length >= 3) return;
      if (keeper && k.unit !== '吨') return;
      if (hasFmt(t, k)) return;
      const clean = k.stem.replace(PRE, '').replace(/(合计|总计|总)$/, '').replace(/^(合计|总计)/, '');
      let label = '', hit = false;
      if (!clean) {   // 嵌套的「吨」键：问句里有「N 吨」对上它，或它的上级名称（本车、计划）在问句里
        if (k.unit !== '吨') return;
        hit = new RegExp('(?<![\\d.])' + String(k.v).replace('.', '\\.') + '\\s*吨').test(q) || (k.parent.length >= 2 && q.indexOf(k.parent) >= 0);
        label = k.parent;
      } else {
        if (nums(q).map(Number).indexOf(k.v) >= 0 && k.unit !== '吨') return;   // 问句里就有的数（用户自己报的价）不补
        for (let i = 0; i + 2 <= clean.length && !hit; i++) { const sub = clean.slice(i); if (sub.length >= 2 && !GENERIC.test(sub) && q.indexOf(sub) >= 0) hit = true; }
        label = k.stem;
      }
      if (hit && label) need.push(label + ' ' + fmtNum(k));
    });
    if (need.length) t = ins(sentences(t), 1, need.join('，') + '。').join('');
  }
  // ---- I 口径
  const kou = data && typeof data === 'object' && data.口径 && typeof data.口径 === 'object' ? data.口径 : null;
  if (kou && /103|价差|采购价|拿货价|进货价|指导价.{0,8}(?:减|扣|差|算)|运费|让价/.test(q)) {
    const cha = kou['价差元每吨'], yf = kou['运费元每吨'], rj = kou['让价元每吨'];
    if ([cha, yf, rj].every(x => typeof x === 'number')) {
      const miss = !(new RegExp('运费\\s*' + yf + '(?!\\d)').test(t) && new RegExp('让价\\s*' + rj + '(?!\\d)').test(t)) || !new RegExp('指导价\\s*[－-]\\s*' + cha + '(?![\\d])').test(t);
      if (miss && !REF_RE.test(t.slice(0, 40)) && t.length < 250) t = ins(sentences(t), 1, '价差 ' + f2(cha) + ' 元/吨＝运费 ' + f2(yf) + ' 元/吨＋让价 ' + f2(rj) + ' 元/吨，采购价＝指导价－' + cha + '。').join('');
    }
  }
  if (/库存|在库|库里|仓里|货值|库龄|压了|现货/.test(q) || /在库/.test(t)) {
    const fu = flat.find(k => k.unit === '吨' && /未到货|在途|未来|未入库/.test(k.key));
    if (fu && !hasFmt(t, fu)) t = ins(sentences(t), 1, '未到货 ' + f3(fu.v) + ' 吨，不算在库。').join('');
  }
  if (/货值|库存|在库|库里|仓里/.test(q) && /口径|怎么算|按什么|算不算|算进|算上|未来|下周|在途|未到/.test(q) && !/未到货|不算在库|未来单/.test(t) && !keeper) t = ins(sentences(t), 1, '未到货的不算在库。').join('');
  // ---- J 首句结论词
  { const ss = sentences(t), f = (ss[0] || '').trim();
    if (f && !REF_RE.test(f)) {
      if (/亏不亏|亏吗|会亏|有没有亏|是不是亏|不会亏/.test(q) && !/不亏/.test(f)) {
        const sg = c.sign !== undefined ? c.sign : profitSign(data);
        if (sg > 0 || (!sg && /赚/.test(f) && !/亏|赔/.test(f))) { ss[0] = '不亏，' + ss[0]; t = ss.join(''); }
      }
    } }
  return t;
}
// ---------------------------------------------------------------------------------------------
// 
//   ① leadFix  首句没有结论词：问保本／按价走而首句只报了价——按资料里的「空间」符号补「不亏，」；问「是不是多收／偏高」首句写「高 15.00 元」→「高出 15.00 元」；
//              「不会跟着变」→「不会变」；天数「44天」→「44 天」（数与单位之间留空格，全稿统一）
//   ② fillFix  漏分项／对比数：有／无成对的键（有让价／无让价）、嵌套组里的差额键（差元）、同一类「空间」键、利息配的压库天数、
//              问句点到的嵌套组（最老层）里的元每吨键、成本层数组里没写出来的条目——答里报了同组的另一个、缺这个，补一句原值（数取资料）
//   ③ finalFit 超长与口径被删：答里用了成本／货值／账面而没有「先进先出」（前面各步删句后常丢）补回；超过 320 字时，先整句删「句里的数在别处都出现过」的句子
//              （留首句、口径句、出处、下一步），再交给 trimNoNum 删无数句
// ---------------------------------------------------------------------------------------------
function spaceSign(data) {   // 资料里的「空间」键（每吨空间元、整单空间元、暂估每吨空间元…）的符号：1 有空间（不亏）、-1 负、0 不知道
  if (!data || typeof data !== 'object') return 0;
  const ks = scalarKeys(data).filter(k => /空间$/.test(k.stem) && k.v !== 0);
  if (ks.length) return ks[0].v > 0 ? 1 : -1;
  return 0;
}
// 第 63 轮 pw09：问句问「能卖多少／在库多少」，资料里有在库吨，可答的那半不能被「别家的看不了」盖住——首句是不带数的拒答时，把在库吨提到首句
// （答里已有在库吨的句子整句提前；整条只有拒答的，补「在库 N 吨。」）。只读 c.q／c.data，吨数取资料
function stockLead(t, c) {
  c = c || {};
  const q = String(c.q || '');
  if (!t.trim() || !c.data || typeof c.data !== 'object') return t;
  if (!/能卖多少|可以卖多少|还有多少|在库多少|有多少货|库存多少|现货多少|在库吗|有货吗/.test(q)) return t;
  const k = scalarKeys(c.data).find(x => x.unit === '吨' && /^(?:在库|可卖|可售|库存)$/.test(x.stem));
  if (!k) return t;
  const ss = sentences(t);
  if (!ss.length || !REF_RE.test(ss[0]) || /\d/.test(ss[0])) return t;
  const at = ss.findIndex((x, i) => i > 0 && hasFmt(x, k) && !REF_RE.test(x) && !/^\s*(?:下一步|\d{1,2}\s*[、.)）])/.test(x));
  if (at > 0) { const pick = ss.splice(at, 1)[0]; ss.unshift(pick.replace(/^\s+/, '').replace(/\n+$/, '') + (/[。；！]$/.test(pick.trim()) ? '' : '。')); return ss.join(''); }
  if (hasFmt(t, k)) return t;
  return '在库 ' + fmtNum(k) + '。' + t;
}
function leadFix(t, c) {
  c = c || {};
  const q = String(c.q || '');
  if (!t.trim()) return t;
  const ss = sentences(t);
  if (!ss.length) return t;
  const f = ss[0];
  if (!REF_RE.test(f)) {
    // ① 问保本／按某价走，首句只报价、没有结论词：按资料里「空间」的符号补
    if (/保本|按[^，。？?]{0,8}\d+\s*走|走\s*\d{3,}|亏不亏|赚不赚/.test(q) && !/赚|亏|赔|盈/.test(f) && !/空间|赚多少|利润|差多少|毛利/.test(q)) {   // 问句直接问空间／利润的，结论是那个数（保本价、空间），不加「不亏」
      const sg = spaceSign(c.data);
      if (sg) { ss[0] = (sg > 0 ? '不亏，' : '按此价亏，') + f.replace(/^\s+/, ''); t = ss.join(''); }
    }
  }
  return t;
}
function spaceDays(t) { return String(t).replace(/(\d)(?=天)/g, '$1 '); }   // 「44天」→「44 天」
function fillFix(t, c) {
  c = c || {};
  const role = String(c.role || ''), q = String(c.q || ''), data = c.data;
  if (!t.trim() || /keeper|库管/.test(role) || !data || typeof data !== 'object') return t;
  const f0 = (sentences(t)[0] || '');
  if (REF_RE.test(f0) && !/\d/.test(f0) && !/\d[\d,]*(?:\.\d+)?\s*(?:吨|元)/.test(t)) return t;   // 整条拒答不补
  const adds = [];
  const hasFmt = (tt, k) => numRe(k.unit === '万元' || k.unit === '吨' ? f3(k.v) : f2(k.v)).test(String(tt));   // 整词匹配：500.00 不算在 62,500.00 里
  const have = (k) => hasFmt(t, k) || adds.some(a => a.k === k);
  const push = (k, label) => { if (!have(k) && adds.length < 4) adds.push({ k: k, s: (label || k.stem) + ' ' + fmtNum(k) }); };
  const ks = scalarKeys(data).filter(k => k.unit);
  // 有／无成对（有让价…／无让价…）：答里写了其中任何一个，把没写的都补上
  { const pairs = ks.filter(a => a.key.charAt(0) === '有').map(a => [a, ks.find(o => o.key === '无' + a.key.slice(1))]).filter(p => p[1]);
    if (pairs.some(p => hasFmt(t, p[0]) || hasFmt(t, p[1]))) pairs.forEach(p => { push(p[1]); push(p[0]); });
    // 第 63 轮 pw15：问「一共多少钱／总共／整单」，有／无成对的元总额键（货款元）即使一个都没写也补上
    else if (/一共|总共|合计|整单|总额|共多少|共要|多少钱/.test(q)) pairs.filter(p => p[0].unit === '元').forEach(p => { push(p[1]); push(p[0]); }); }
  // 第 63 轮 pw15：岗位闸把货款类键删了（物采看不到），问总额时资料里有本单吨和有／无成对的元每吨价——补「吨数×每吨价」（守则允许的那一步乘法）
  if (/一共|总共|合计|整单|总额|共多少|共要|多少钱/.test(q) && !ks.some(k => k.unit === '元' && /货款|总额/.test(k.stem))) {
    const tk = ks.find(k => k.unit === '吨' && /^(?:本单|整单|本批|订单|合同)$/.test(k.stem));
    if (tk) ks.filter(k => k.unit === '元每吨' && /^[有无]/.test(k.key) && ks.some(o => o.unit === '元每吨' && o.key.slice(1) === k.key.slice(1) && o.key.charAt(0) !== k.key.charAt(0))).sort((x, y) => (x.key.charAt(0) === '无' ? -1 : 1) - (y.key.charAt(0) === '无' ? -1 : 1)).forEach(k => {
      const prodC = require('./cents.js').lineCents(tk.v, k.v); if (prodC === null) return; const prod = prodC / 100;
      if (!numRe(f2(prod)).test(t) && adds.length < 4) adds.push({ k: { key: '乘' + k.key }, s: k.stem.replace(/采购价$|价$/, '') + '货款 ' + f2(prod) + ' 元' });
    });
  }
  // 同一类「空间」键：报了整单空间没报每吨空间（或反过来）
  { const sp = ks.filter(k => /空间$/.test(k.stem));
    if (sp.length >= 2 && sp.some(k => hasFmt(t, k))) sp.forEach(k => push(k)); }
  // 嵌套组里的差额键（差元、少赚元…）：答里报了同组的数、缺差额
  const flat = flatNums(data);
  flat.forEach(k => {
    if (!k.parent || !/^(?:差|差额|少赚|多赚|少花|多花|多出|少出)$/.test(k.stem) || !k.unit) return;
    if (flat.some(o => o.parent === k.parent && o.key !== k.key && hasFmt(t, o))) push(k, (k.stem === '差' ? '差额' : k.stem));
  });
  // 问句点到的嵌套组（最老层、本批…）：组里的吨已写，同组的元每吨键没写
  flat.forEach(k => {
    if (!k.parent || k.unit !== '元每吨' || have(k)) return;
    const named = k.parent.length >= 2 && Array.from({ length: k.parent.length - 1 }, (_, i) => k.parent.slice(i, i + 2)).some(s2 => !/^(?:成本|层|本单|合计)$/.test(s2) && q.indexOf(s2) >= 0);
    if (named && flat.some(o => o.parent === k.parent && o.unit === '吨' && hasFmt(t, o))) push(k, k.parent + k.stem);
  });
  // 利息配压库天数：答里写了压库利息（元每吨）而没有天数
  { const dk = flat.concat(ks).find(k => /压库天数$/.test(k.key) && typeof k.v === 'number');
    const ik = flat.concat(ks).find(k => /利息(?:合计)?元(?:每吨)?$/.test(k.key) && k.unit);
    if (dk && ik && hasFmt(t, ik) && !new RegExp('(?<![\\d.])' + String(dk.v).replace(/\./g, '\\.') + '\\s*天').test(t) && adds.length < 4) adds.push({ k: dk, s: '压库 ' + dk.v + ' 天' }); }
  // 成本层数组：答里写了成本层（或问货值／成本）而条目的成本价缺——把缺的条目补齐
  Object.keys(data).forEach(ak => {
    const arr = data[ak];
    if (ak === '口径' || !Array.isArray(arr) || arr.length < 2 || arr.length > 4 || !/成本层/.test(ak)) return;
    if (!arr.every(r => r && typeof r === 'object' && typeof r['吨'] === 'number' && typeof r['成本元每吨'] === 'number')) return;
    if (!/货值|成本|毛利|赚|亏|压|保本|排/.test(q)) return;
    const miss = arr.filter(r => !numRe(f2(r['成本元每吨'])).test(t));
    if (miss.length && adds.length < 4) adds.push({ k: { key: ak }, s: '成本层 ' + miss.map(r => f3(r['吨']) + ' 吨 ' + f2(r['成本元每吨']) + ' 元/吨').join('，') });
  });
  if (!adds.length) return t;
  const ss = sentences(t);
  ss.splice(Math.min(1, ss.length), 0, adds.map(a => a.s).join('，') + '。');
  return ss.join('');
}
function finalFit(t, c) {
  c = c || {};
  const role = String(c.role || ''), q = String(c.q || '');
  if (!t.trim()) return t;
  const len = x => x.replace(/\s+/g, '').length;
  const f0 = (sentences(t)[0] || '');
  const pureRef = REF_RE.test(f0) && !/\d/.test(f0);
  // 口径被前面的删句删掉了：补回「按先进先出算。」
  if (!pureRef && !guideSeries(c) && !/keeper|库管/.test(role) && !/先进先出/.test(t) && !require('./policy.js').carries(t) && /成本|毛利|进价|采购价|均价|货值|账面/.test(t.split(/下一步/)[0]) && !/额度|预付/.test(q)) {   // 第 63 轮：只看正文，「下一步」里顺嘴提到的采购价不算用了成本
    const ss = sentences(t); ss.splice(Math.min(1, ss.length), 0, '按先进先出算。'); t = ss.join('');
  }
  // 第 63 轮 pw05：先进先出口径是 fix52 补的，成本类句子是 fillFix 后补的，fix55b 看不到——这里再补一次「账面的、不是实物批次」
  //   审核 10-19 修红：补完再删句仍超 320 字时，撤回这句补充（320 是硬判分，不许为补一句软口径把答案顶过上限；fix55b 同样有 <295 的长度闸）
  const addMian = x => {
    if (!pureRef && !/keeper|库管/.test(role) && /先进先出/.test(x) && !/账面|实物/.test(x) && !/没查到|没取到|不报/.test(x) && /货值|成本|毛利|保本/.test(x.split(/下一步/)[0])) {
      if (/按先进先出算。/.test(x)) return x.replace('按先进先出算。', '按先进先出算，成本层是账面的，不是实物批次。');
      const sf = sentences(x), i = sf.findIndex(z => /先进先出/.test(z)); if (i >= 0) { sf.splice(i + 1, 0, '成本层是账面的，不是实物批次。'); return sf.join(''); }
    }
    return x;
  };
  // 超长：先整句删「数都在别处出现过」的句子（问499-E 11-03：工具补日期的说明句「只给了起日，另一头按默认补…」是向用户交代口径的，不当重复数句删）
  const fitLen = x => {
    let guard = 0;
    while (len(x) > 320 && !pureRef && guard++ < 6) {
      const ss = sentences(x);
      let nextAt = ss.findIndex(z => /下一步/.test(z)); if (nextAt < 0) nextAt = ss.length;
      let pick = -1;
      for (let i = nextAt - 1; i >= 1 && pick < 0; i--) {
        const z = ss[i];
        if (!z.trim() || !nums(z).length || /出处|先进先出|账面|实物|截至|另一头按默认补|只给了(?:起|止)日/.test(z) || /^\s*(?:\d{1,2}\s*[、.)）]|[①②③])/.test(z) || /\S[ \t]{2,}\S/.test(z)) continue;
        const others = ss.filter((w, k) => k !== i).join('');
        if (nums(z).every(m => numRe(m).test(others))) pick = i;
      }
      if (pick < 0) break;
      ss.splice(pick, 1); x = ss.join('');
    }
    return x;
  };
  { const withMian = fitLen(addMian(t)); t = (len(withMian) > 320 && addMian(t) !== t) ? fitLen(t) : withMian; }
  return t.replace(/(?:\n[ \t]*){3,}/g, '\n\n');
}
// 硬拦（口径越权，问1297-08 按账）：山晋自营问「钱还没到，货能不能先放」——先款后货，款没到不放；集采、本部有先货后款，不走这条硬拦（prepayRefuse／prepayFix 收 book，集采、本部原样放行）；模型答成授信额度、账期、保证金、银票、特批放货的，整句换成口径原话
const PREPAY_Q = /(?:钱|款|货款|款项)[^，。？?]{0,8}(?:没到|未到|还没|后天|明天|才到|晚点|晚几天|过几天|迟)[^？?]{0,16}(?:放|发|提|走|拉|出库)|(?:先放|先发|先提|先拉)[^？?]{0,10}(?:钱|款)/;
const PREPAY_BAD = /赊|应收|欠款|账期|授信|保证金|承兑|银票|特批|先货后款|先放行|可以先放|可以先发|冒这个险/;
// 问197（11-01 真调 D301 返修三）：程序换上的口径句取口径库 P01 正文（问261-1 同一做法），后面接放货的一句
const P01_TEXT = '事前可以拦，事后只能记；山晋先款后货、不做应收，集采、本部有先货后款和应收。';
const PREPAY_TEXT = P01_TEXT + '山晋的货款没到不能先放，款到账才能放。';
const consignBook = b => b === '集采' || b === '本部';   // 问1297-06 B3：集采、本部出库可先货后款，「钱没到能不能先放」不是山晋那条硬拦
function prepayRefuse(q, book) { return !consignBook(book) && PREPAY_Q.test(String(q || '')) ? PREPAY_TEXT : ''; }   // 057-⑧ rq05：首答连不上、问句是「钱没到先放货」：口径固定，程序直接答（不带数）
// 放行说法（肯定句）：否定只在紧贴它前面时才豁免
const PREPAY_GO = /(?<!才)(?:也|都|就|还)?(?:可以|能|行|可)(?:以)?(?:先)?(?:放|发|提|拉|走)(?:货|车)?|(?:无需|不用|不必|不需要)(?:先)?(?:收|等|等到)?(?:款|钱|货款|回款|到账|打款|付款|汇款|收款)|(?:款|钱|货款)[^，。]{0,6}没到[^，。]{0,4}也(?:可以|能|行)|先(?:放|发|提|拉)(?:货|车)?(?:也|都)?(?:没问题|没事|没关系|无妨|不要紧|可以|也行|行|就行|就可以)|不会有问题/;
// 话题提及（只是讲到先发后收／应收）：紧贴前面有否定，或同句另有明说不行的拒绝，才不算坏
const PREPAY_TOPIC = /先(?:放|发|提|拉)(?:货|车)?(?:后|再)?(?:收|付)|先(?:发|放)后收/;
const PREPAY_REFUSE = /不行|不可以|不可|不能|不允许|不准|不接受|不得|不让|不批|不做|不搞|不符合|违反|禁止|严禁/;
const PREPAY_DIRECT_NEG = /(?:不能|不可以|不可|不得|不要|不许|不准|不允许|禁止|切勿|严禁|别|不做|不搞|不走|不设|不给|没有|不)[^，。；！？]{0,3}$/;
function prepayHit(c, re) {
  const g = new RegExp(re.source, 'g'); let m; const out = [];
  while ((m = g.exec(c))) {
    if (m[0] === '') { g.lastIndex++; continue; }
    out.push(!PREPAY_DIRECT_NEG.test(c.slice(0, m.index)) || /^(?:无需|不用|不必|不需要|不会有问题)/.test(m[0]));
  }
  return out.some(Boolean);
}
// 双重否定等于肯定（不是不可以）：当放行说法判，且不让它里头的「不可以」充当明拒
function prepayBadSentence(x0) {
  const DN = require('./policy.js').DOUBLE_NEG;
  if (DN.test(x0)) return true;
  const x = x0;
  const cl = x.split(/[，、,]/);
  if (cl.some(c => prepayHit(c, PREPAY_GO))) return true;
  if (!cl.some(c => prepayHit(c, PREPAY_BAD) || prepayHit(c, PREPAY_TOPIC))) return false;
  return !PREPAY_REFUSE.test(x);
}
function prepayFix(text, q, book) {
  const t = String(text || '');
  if (consignBook(book) || !PREPAY_Q.test(String(q || ''))) return t;
  // 问197（11-01 真调 D301；审核退回第 15 条）：否定只在直接管着坏词时才豁免（「不做应收」「不能先放」「禁止赊」）；
  // 「无需／不用／不必／不会有问题」管不着后半句的放货说法，按小句判，放行说法（也可以放／先发后收…）同属坏词
  const bad = t.split(P01_TEXT).join('').split(/(?<=[。！？\n；])/).some(x => prepayBadSentence(x));   // 问1295-06：口径库 P01 正文自己带「先货后款、应收」（集采、本部），整句先摘掉再判
  return bad ? PREPAY_TEXT : t;
}
// 回答说了涨跌（涨、跌、走高、回落…），工具结果和问句里没有这类依据：含这类词的小句删（同判分 R8 的词表）
const UPDOWN_RE = /涨了|跌了|上涨|下跌|涨幅|跌幅|涨跌|涨|跌|持平|走高|走低|回落|上行|下行|拉升|下调|上调/;
const UP_RE = /涨了|上涨|涨幅|涨|走高|上行|拉升|上调/, DN_RE = /跌了|下跌|跌幅|跌|走低|回落|下行|下调/;
function updownFix(text, srcText) {
  const t = String(text || '');
  const src = String(srcText || '');
  if (UPDOWN_RE.test(t.replace(/不(涨|跌)/g, '')) && !UPDOWN_RE.test(src)) return dropClauses(t, UPDOWN_RE) || t;
  // 问1083-12：来源只有一个方向（只涨或只跌、没有持平），回答说了相反方向的小句删；来源两个方向都有的不拦
  const sUp = UP_RE.test(src), sDn = DN_RE.test(src), sEq = /持平/.test(src), tt = t.replace(/不(涨|跌)/g, '');
  if (sUp && !sDn && !sEq && DN_RE.test(tt)) return dropClauses(t, DN_RE) || t;
  if (sDn && !sUp && !sEq && UP_RE.test(tt)) return dropClauses(t, UP_RE) || t;
  return t;
}
// 与评测判分「末尾有下一步或选项」同一判法（下一步必须落在末尾；末尾的来源／截至行不算拖尾）
const NEXT_RE = /下一步|[①②③]|可以[^。\n]{0,40}也可以/;
const SRC_TAIL_RE = /^[（(]?(?:数据)?(?:来源|截至|截止)/;
const LIST_RE = /^(?:\d{1,2}\s*[、.)）]|[①②③④⑤]|[-·•*]\s)/;
function hasNextStep(t) {
  const lines = String(t || '').split(/\n/).map(x => x.trim()).filter(Boolean);
  while (lines.length > 1 && SRC_TAIL_RE.test(lines[lines.length - 1])) lines.pop();
  let idx = -1; lines.forEach((l, i) => { if (NEXT_RE.test(l)) idx = i; });
  if (idx < 0) return false;
  if (!lines.slice(idx + 1).every(l => LIST_RE.test(l))) return false;
  if (idx < lines.length - 1) return true;
  const ln = lines[idx], sents = ln.split(/[。！？!?]/).map(x => x.trim()).filter(Boolean);
  return /^(?:下一步|[①②③])/.test(ln) || NEXT_RE.test(sents[sents.length - 1] || '');
}
// 问953：回答本身是「没有数据」的陈述（无数字、说没有／没查到）时，补的下一步不能再说「核对成本层和卖价」这类以为有数的话
const NODATA_RE = /没有|没查到|查不到|没数据|无数据|暂无/;
function nextStepFor(q, role, text) {
  q = String(q || '');
  if (text != null && !/\d/.test(String(text).replace(/\d{4}-\d{1,2}-\d{1,2}|\d{4}年|\d{1,2}月\d{1,2}[日号]?|\d{1,2}月/g, '')) && NODATA_RE.test(String(text))) return '下一步：换个时间范围或规格，我再查一次。';
  if (/^(客户|guest)$/.test(String(role || ''))) return /报价|挂牌|价格|多少钱/.test(q) ? '下一步：要不要按你要的吨数算总价，我来算。' : '下一步：先核对上面的出处和日期，再定怎么处理。';   // 客户的下一步不提指导价、采购价、成本层
  if (/压库|利息|压了/.test(q)) return '下一步：尽快安排这批货出库，压库天数越短，利息越少。';
  if (/指导价|采购价|报价|进价|价差|跌价|涨价|价格|挂牌|行情/.test(q)) return '下一步：报价前先对一下当天的指导价和采购价。';
  if (/毛利|赚|亏|盈亏|划算|成本/.test(q)) return '下一步：先核对这批的成本层和卖价，再定怎么出。';
  return '下一步：先核对上面的出处和日期，再定怎么处理。';
}
// 057-⑥ rs20：「今天（9-20 周日）」「周五（9-18）」这类括注的月日，工具结果和问句里都没有这两个数：去掉月日、留星期；有出处的不动
function dateParenFix(text, evid) {
  const ev = String(evid || '').replace(/(\d),(?=\d{3})/g, '$1');
  const has = n => new RegExp('(?<![\\d.])0?' + Number(n) + '(?!\\d)').test(ev);
  return String(text || '').replace(/([今昨明前后][天日]|周[一二三四五六日天]|星期[一二三四五六日天])\s*[（(]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*[日号]?\s*((?:周|星期)[一二三四五六日天])?\s*[）)]/g,
    (m, head, mo, dd, wk) => (has(mo) && has(dd) ? m : head + (wk ? '（' + wk + '）' : '')));
}
module.exports = { FORBID_WORDS, FORBID_NO_AR, nextStepFor, prepayRefuse, dateParenFix, prepayFix, updownFix, dropClauses, hasNextStep, profitFix, profitSign,  spaceSpec, unknownCap, unknownCols, stripSeq, postfix, online, circledToLines, fixDecimals, monthRows, monthHead, fixPercent };
