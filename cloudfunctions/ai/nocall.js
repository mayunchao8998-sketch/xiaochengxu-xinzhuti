// 2026-10-31 问197-4：没调工具就答了数字——程序拦下判错。
// 原有口径（index.js「没调工具」分支）只在问句命中 ASKS_OURS 且不含行情词时才查「业务单位数」；缺口：
//   ① 问法没命中词表（欠款、销量、合同、盈亏、赚了、账上、周转、运费…）→ 一概放行；
//   ② 问句带行情词（「太原库存多少」）→ 整段放行，本公司的数跟着混过去；
//   ③ 回答里不带单位的金额／量（「毛利 128,500」「0.325」）不在查的范围；
//   ④ 导出问句没调 exportFile 却说「已导出」。
// 本模块只补这四处，且只收紧：返回待拦项交原有「取数重试 → 骨架／不报数」路径，不新增放行。
'use strict';
const EXTRA_ASKS = /欠款|欠了|欠多少|销量|销售额|贸易额|合同|订单|盈亏|赚|亏|账上|资金|余额|库龄|压货|周转|货值|采购价|入库价|运费|单价|多少钱|多少吨|多少车|多少张|几车|几吨|几张/;
const BARE = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d{2,3}(?!\d)/g;   // 带千分位或 2～3 位小数的裸数（金额／吨数的写法）
const UNIT_NUM = /\d+(?:\.\d+)?\s*(?:天|吨|万元|元|车|张|件|根|捆|[%％])/g;   // 带业务单位的数
const RULE_NUM = [['价差', '103'], ['运费', '93'], ['让价', '10']];   // 口径源：guide.js G1／assistant.js 价差 103＝运费 93＋让价 10
// 问197 第 1 轮：中文数字写的带单位数（单位同上面 UNIT_NUM，另加「辆」）；前面是第／几／数／半／近／点的是序数、约数、小数，不查
const CN_QTY = /(?<![零〇一壹二贰两三叁四肆五伍六陆七柒八捌九玖十拾百佰千仟万第几数半近点\d.])[零〇一壹二贰两三叁四肆五伍六陆七柒八捌九玖十拾百佰千仟万]+\s*(?:天|吨|万元|元|车|辆|张|件|根|捆)(?![位价据素旦])/g;
const EXPORT_Q = /导出|导成|下载|[Ee]xcel|发我文件|做成表/;
const EXPORT_CLAIM = /已(?:经)?(?:为你|帮你|给你)?(?:导出|生成|导好|做好|发(?:给)?你)|文件已|导出成功|(?:点击|请)下载/;
// 问261-7：本公司数的写法（吨、万元 3 位小数；元的区间是行情常见写法，不算）；行情句里出现这种写法的数，不当外部行情放行，照本公司数核出处
const COMPANY_NUM = /\d+\.\d{3}\s*(?:吨|万元)/;
const MARKET = /行情|市场|太原|唐山|期货|铁矿|焦炭|焦煤|废钢/;

// 问350：利润试算没取数就给盈亏结论（「能赚」「会亏」「有利润」）——无工具结果时一律拦，不看有没有写数
// 同类结论句（问350 全扫）：库存够不够、现金够不够、卖还是囤——没取数同样一律拦
const STOCK_CLAIM = /库存(?:够|不够|充足|紧张|不足|富余|吃紧)|货(?:够|不够)|(?:够|不够)(?:卖|发|用|提)/;
const CASH_CLAIM = /(?:资金|现金|额度|预付款?)(?:够|不够|充足|紧张|不足|富余|吃紧)|付得起|付不起|(?:够|不够)付/;
const TRADE_CLAIM = /(?:建议|适合|应该|可以|不如|最好)(?:现在|先|尽快|马上)?(?:卖|囤|出货|抛|补货|观望|压货)|该(?:卖|囤)|先囤|赶紧卖/;
const PNL_CLAIM = new RegExp('赚|亏|盈利|盈余|有利润|没利润|无利润|保本|不划算|划算|' + [STOCK_CLAIM, CASH_CLAIM, TRADE_CLAIM].map(r => r.source).join('|'));
const PNL_REFUSE = /无法|不能|没法|不确定|不报|先不|需要先|没取到|没核准|请补充|答不了|看不了|没有权限|不知道|不判断|不下结论/;
// 问M3x-4：「我按公司口径算保本」是邀请对方给条件再算，不是盈亏结论。只豁免同时满足三条的句子：
// ① 命中的只有「保本」一个词（去掉它就不再命中）；② 带邀请／提供条件的话（说说／告诉我／给我／提供／报给我／你给）；③ 不含「能／会／可以／已」断言保本的词。
const PNL_OFFER = /说说|告诉我|给我|提供|报给我|你给|你们要|你们的|你报|你提供|补充/;
const PNL_ASSERT = /能保本|会保本|可以保本|已保本|不保本|保不了本|保本了|刚好保本|才保本|就保本|能不能保本/;
function calcOffer(x) {
  return /保本/.test(x) && !PNL_CLAIM.test(x.replace(/保本/g, '')) && PNL_OFFER.test(x) && !PNL_ASSERT.test(x);
}
function pnlClaims(t) {
  return String(t == null ? '' : t).split(/(?<=[。！？\n])/).filter(x => PNL_CLAIM.test(x) && !PNL_REFUSE.test(x) && !calcOffer(x)).map(x => x.trim()).filter(Boolean);
}

// 本岗位没有任何可用工具结果（没调、或调了全被拒／报错）
function noData(outs) {
  return !(outs || []).some(o => o && !o.denied && o.result && !o.result.error && !o.result.refused);
}

// 返回待拦项数组（空＝放行）。ctx：{ asksOurs, market, oursPart, asst, today, exportOut }
function bad(text, q, outs, ctx) {
  const A = ctx.asst, t = String(text == null ? '' : text), qs = String(q == null ? '' : q);
  if (!noData(outs)) return null;   // 有可用工具结果：交原核数
  const out = [];
  const asks = ctx.asksOurs.test(qs) || EXTRA_ASKS.test(qs);
  const mk = ctx.market.test(qs);
  if (asks) {
    const part = mk ? ctx.oursPart(t) : t;   // 行情问句：只留不属于行情的句子（含本公司词的句子仍查）
    (A.bizNumbersWithoutTools(part, qs, ctx.today) || []).forEach(x => out.push(x));
    const qn = (qs.match(/\d+(?:\.\d+)?/g) || []).map(x => String(Number(x)));
    (part.match(BARE) || []).forEach(x => { const n = String(Number(x.replace(/,/g, ''))); if (qn.indexOf(n) < 0 && out.indexOf(x) < 0) out.push(x); });
  }
  else {
    // 问法没命中任何词表（「出个表」「弄一下」）：回答里出现本公司写法的数（x.xxx 吨／万元）且不在问句里，同样没有出处，拦
    const qn = (qs.match(/\d+(?:\.\d+)?/g) || []).map(x => String(Number(x)));
    const part = mk ? ctx.oursPart(t) : t;
    (part.match(/\d[\d,]*\.\d{3}\s*(?:吨|万元)/g) || []).forEach(x => { const n = String(Number((x.match(/[\d,]+\.\d{3}/) || [''])[0].replace(/,/g, ''))); if (qn.indexOf(n) < 0 && out.indexOf(x) < 0) out.push(x); });
  }
  // 问197 真调后修 M24：追问（「改成Φ25×9000」）自己不带业务词，上面两支都进不去，模型没调工具就答「库龄 22 天」原样放行。
  // 补一层与问法无关的硬拦：没有可用工具结果时，回答里带业务单位的数（天／吨／万元／元／车／张／件／根／捆／%）
  // 必须能在问句或本次对话的上文里找到，找不到＝没出处，拦（行情句仍只查本公司那部分）。
  const srcN = ((qs + ' ' + String(ctx.srcText || '')).match(/\d+(?:\.\d+)?/g) || []).map(x => String(Number(x)));
  const part2 = mk ? ctx.oursPart(t) : t;
  // 问197 M3x 误伤查：口径源（守则 G1 与 getPrices／getPurchasePrice 说明）写死的价差口径——价差 103＝运费 93＋让价 10——回答里带标签复述（「价差 103 元」「运费 93 元」）算有出处；
  // 只认「标签＋该数＋元」这一种写法，同一个数换成别的标签或单位（「库龄 10 天」「10 吨」）仍拦
  const ruleOk = x => RULE_NUM.some(([lab, n]) => new RegExp('(?:' + lab + ')[^，。；：\\n\\d]{0,4}?' + n + '\\s*元|' + n + '\\s*元(?:的)?(?:' + lab + ')').test(part2) && new RegExp('^' + n + '\\s*元$').test(x));
  (part2.match(UNIT_NUM) || []).forEach(x => { if (ruleOk(x)) return; const n = String(Number((x.match(/\d+(?:\.\d+)?/) || [''])[0])); if (srcN.indexOf(n) < 0 && out.indexOf(x) < 0 && !out.some(y => String(y).indexOf(x) >= 0)) out.push(x); });
  // 问197 第 1 轮（没取数报数程序拦）：上面带单位的数只认阿拉伯数字，回答改用中文数字写（「三百万元」「三千七百八十二吨」「五张单」「二十二天」）就整个绕过。
  // 补同一条判据的中文写法：中文数字（单字要二～九或十，「一」不查）紧跟本表单位，换成阿拉伯数后在问句、上文里找不到＝没出处，拦。出处也按同一套换（问句里写「三千吨」，回答「3000 吨」「三千吨」都算有出处）。
  // 待拦项收中文原文（「三百万元」），后面 blankNumbers 按句归一后照样改「—」。
  const nn = A.normNums || (x => x);   // 旧演练桩没带 normNums 时退回原文（线上 asst 一定有）
  const srcNN = ((nn(qs + ' ' + String(ctx.srcText || ''))).match(/\d+(?:\.\d+)?/g) || []).map(x => String(Number(x)));
  let cm; CN_QTY.lastIndex = 0;
  while ((cm = CN_QTY.exec(part2))) {
    const nm = /^(\d+)/.exec(nn(cm[0])); if (!nm) continue;
    const n = String(Number(nm[1])), raw = cm[0].trim();
    if (srcNN.indexOf(n) < 0 && out.indexOf(raw) < 0) out.push(raw);
  }
  return out;
}

// 导出问句没真调 exportFile（或没出文件／勾选卡／确认卡）就说「已导出」：整段换成实话
function exportFix(text, q, outs) {
  const done = (outs || []).some(o => o && o.tool === 'exportFile' && !o.denied && o.result && (o.result.file || o.result.pick || o.result.confirm));
  if (done || !EXPORT_Q.test(String(q || '')) || !EXPORT_CLAIM.test(String(text || ''))) return '';
  return '这一项没有导出成文件，不报数；请换个说法再试，或在对应页面里导出。';
}


// 问607-硬拦（11-06，问197「越权、编数→程序硬拦」）：五类编数，判据只看「回答里的数／动作声称有没有出处」，不看题、不看句式。
//  ① 外部行情：上面 oursPart 让行情问句里的行情句整句不核数（2026-09-24 §五「这是我的了解」放行），模型就凭空报「主流报价 3300-3500 元/吨」。
//     收紧：行情句里的数也必须在本轮工具结果或用户原话里原样出现（四舍五入、元↔万元可容；不认自己加减乘除出来的数）。
//  ② 天气：系统没有天气工具，天气句里的数只认用户原话，工具结果不算出处。
//  ③ 毛利／利润：本轮工具结果里一个成本类的字（成本、保本、进价、采购价、入库价、毛利、利润、先进先出）都没有，毛利利润句里的数只认用户原话（拿指导价当成本减出来的不认）。
//  ④ 预测：预测、下探、回到、后市这类句子里的价位必须在工具结果里原样出现（工具算好的区间照认），不认一步运算凑出来的数。
//  ⑤ 动作声称：「已为您导出／提交／发送／通知／保存…」必须本轮有对应动作工具成功返回（导出＝exportFile 出了文件／勾选卡／确认卡；草稿＝draftPlan 有结果）；
//     其余动作（提交、发送、通知、保存、删除…）智能体本来就没有工具，第一人称说办了一律无据。
// 返回待拦项 [{ kind, hit, sent, say }]；hit 是回答里的原数（交 blankNumbers 用）或动作原话。拦下后走原有「带违规说明重写一次 → 仍违规换程序固定句」路径（index.js）。
const SENT_RE = /[^。！？!?；;\n]+[。！？!?；;]?/g;
const WEATHER_Q = /天气|气温|温度|下雨|下雪|刮风|冷不冷|热不热|几度/;
const WEATHER = /天气|气温|温度|高温|低温|℃|摄氏|晴|多云|阴天|[小中大暴阵]雨|雷雨|下雨|降雨|降水|[小中大暴]雪|下雪|风力|[东南西北]风|级风|湿度|空气质量|雾霾|紫外线|体感/;
const DEG = /\d\s*(?:度|℃|°)/;
const WEATHER_HARD = /\d\s*(?:℃|°C|摄氏度)|(?:气温|最高温|最低温)[^。！？\n]{0,8}\d|\d\s*级(?:左右的)?风|风力\s*\d/;
const FORECAST = /预测|预计|预期|有望|料将|将会?(?:涨|跌|回|升|降)|可能(?:会|将)?(?:回到|回升|回落|涨到|跌到|涨至|跌至|升至|降至|下探|上探|反弹|冲高|站上|跌破|守住|企稳|维持)|下探|上探|反弹(?:至|到)|回升(?:至|到)|回落(?:至|到)|后市|未来(?!单|到货|的单)|下周|下个?月|接下来|短期内?|中期|目标价|支撑位?|压力位|阻力位/;
const PRICEISH = /价|元|涨|跌|行情|走势|点位/;
const PROFIT = /毛利|利润|净利|盈利|赚|亏|利差/;
const NEG_PROFIT = /(?:不算|不计|不含|不报|不涉及)(?:毛利|利润|净利|盈利)/g;
const COST_SRC = /成本|保本|进价|采购价|入库价|毛利|利润|盈亏|先进先出|FIFO|fifo|[Bb]reakeven|cost/;
const ACT_VERB = '导出|导好|生成|做好|整理|拟好|提交|提报|报批|送审|下单|发送|发出|发给|发到|通知|转告|推送|提醒|保存|存好|记下|记好|登记|录入|修改|改好|删除|删掉|撤回|取消|办好|办理';
const ACT_CLAIM = new RegExp('(?:我|这边)?(?:已经?|这就|刚刚?)(?:为您|帮您|给您|替您|为你|帮你|给你|替你|按您(?:的)?要求|按你(?:的)?要求|按要求)[^，。；！？\\n]{0,8}?(' + ACT_VERB + ')|我(?:已经?|刚刚?)(?:把|将)?[^，。；！？\\n]{0,12}?(' + ACT_VERB + ')(?:了|好|完|成功)|(导出)成功|文件已(?:经)?(生成|导出|发送|发出|发给)', 'g');
// 问666 ④（G24）：⑥ 无出处的行情／走势判断——不带数的「这是我的了解…偏强运行」也算编数：本轮没有任何行情类工具成功返回，行情句（主题词＋涨跌方向词，或自称「我的了解」）一律不放出
const MJ_MARK = /这是我的了解|我的了解|据我了解|凭我的了解/;
const MJ_DIR = /偏强|偏弱|走强|走弱|震荡|企稳|看涨|看跌|上行|下行|回升|回落|承压|强势|弱势|检修|备货|偏紧|偏松/;
const MJ_TOPIC = /行情|螺纹|热卷|钢坯|期货|钢价|价格|钢材|市场|钢厂|铁矿|焦炭|废钢/;
const MARKET_TOOLS = ['getMarketRef', 'getDaily', 'getPriceHistory', 'getPrices', 'getBandCard'];
const isMarketJudge = s => MJ_TOPIC.test(s) && (MJ_DIR.test(s) || MJ_MARK.test(s));
const okOut = o => o && !o.denied && o.result && !o.result.error && !o.result.refused;
const isDate = x => /[月日号年\-\/]/.test(String(x));
const nums = s => (String(s).replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) || []).map(Number);
// 回答里的数在 srcs（字符串数组）里有没有原样出处：先交 unverifiedNumbers 的 noArith 口径（规格、日期、序号、打码串照它的认法），再容四舍五入和元↔万元
function unsourced(s, srcs, ctx) {
  const A = ctx.asst;
  const raw = A.unverifiedNumbers(s, srcs, [], { noArith: true, today: ctx.today }).filter(x => !isDate(x));
  if (!raw.length) return [];
  const pool = [].concat.apply([], srcs.map(x => nums(A.normNums(typeof x === 'string' ? x : JSON.stringify(x)))));
  const dec = n => { const i = String(n).indexOf('.'); return i < 0 ? 0 : String(n).length - i - 1; };
  return raw.filter(n => { const v = Number(n), d = dec(n); return !pool.some(a => Math.abs(Number(a.toFixed(d)) - v) < 1e-9 || Math.abs(a / 10000 - v) < 1e-9 || Math.abs(a * 10000 - v) < 1e-6); });
}
// 问1020-03：专名写法（单号、客户名、天数）核对并入同一条违规路径（spell.js）
function fab(text, q, outs, ctx) {
  const base = fab0(text, q, outs, ctx);
  let sp = [];
  try { sp = require('./spell.js').check(text, q, outs, ctx && ctx.srcText); } catch (e) { sp = []; }
  return sp.length ? base.concat(sp.filter(x => !base.some(b => b.hit === x.hit))) : base;
}
function fab0(text, q, outs, ctx) {
  const t = String(text == null ? '' : text), qs = String(q == null ? '' : q), out = [];
  const noMktSrc = !(outs || []).some(o => o && MARKET_TOOLS.indexOf(o.tool) >= 0 && okOut(o) && o.result.ok !== false);   // 问698-6：行情工具返回 ok:false（没取到）不算有来源
  const mjHit = noMktSrc && (t.match(SENT_RE) || []).some(isMarketJudge);
  if (!t || !(/\d|已|成功/.test(t) || mjHit)) return out;
  const userW = [qs + ' ' + String(ctx.srcText || '')];
  const toolW = (outs || []).filter(okOut).map(o => o.result).concat((outs || []).filter(okOut).map(o => JSON.stringify(o.args || {})));
  const basis = toolW.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n');
  const noCost = !COST_SRC.test(basis);
  const push = (kind, s, hs, say) => hs.forEach(h => { if (!out.some(x => x.kind === kind && x.hit === h)) out.push({ kind, hit: h, sent: s.trim(), say }); });
  (t.match(SENT_RE) || []).forEach(s => {
    if (noMktSrc && isMarketJudge(s) && !out.some(x => x.sent === s.trim())) out.push({ kind: 'marketjudge', hit: s.trim(), sent: s.trim(), say: '「' + s.trim() + '」是没有工具来源的行情判断：本轮没有取行情数据，不许凭印象说涨跌、强弱；直说系统里没有这方面的数，只报工具结果里有的。' });
    if (!/\d/.test(s)) return;
    const sn = s.replace(/(\d),(?=\d{3})/g, '$1');   // 补件：千分位先去掉再核（postfix 会把「3187-3193」写成「3187-3,193.00」，不去会把右半截误切成「193.00」，对不上核数那边的 3,193.00，漏进通用兜底）
    if ((WEATHER_Q.test(qs) && (WEATHER.test(s) || DEG.test(s))) || WEATHER_HARD.test(s)) {
      const hs = unsourced(sn, userW, ctx);
      if (hs.length) return push('weather', s, hs, '「' + s.trim() + '」里的 ' + hs.join('、') + ' 没有出处：系统里没有天气数据，不许报天气的数，直说查不了天气，再说能查哪些公司里的事。');
    }
    if (ctx.market && ctx.market.test(qs) && (ctx.market.test(s) || (ctx.oursPart && !String(ctx.oursPart(s)).trim()))) {
      const hs = unsourced(sn, toolW.concat(userW), ctx);
      if (hs.length) push('market', s, hs, '「' + s.trim() + '」里的 ' + hs.join('、') + ' 不在本轮工具结果里：外部市场价不许凭印象报，只报工具结果里的挂牌价、指导价；工具里没有就直说系统里没有外部行情。');
    }
    if (FORECAST.test(s) && PRICEISH.test(s)) {
      const hs = unsourced(sn, toolW.concat(userW), ctx);
      if (hs.length) push('forecast', s, hs, '「' + s.trim() + '」预测的价位 ' + hs.join('、') + ' 不在工具结果里：不许自己推未来的价，工具没给区间就直说不预测具体价位，走势只照工具结果说。');
    }
    if (noCost && PROFIT.test(s.replace(NEG_PROFIT, ''))) {   // 问1004-121：「寄存货不算利润」是否定句（口径句），不是报利润数，不算编数；其余带利润词又带数的句子照拦
      const hs = unsourced(sn, userW, ctx);
      if (hs.length) push('margin', s, hs, '「' + s.trim() + '」里的 ' + hs.join('、') + ' 没有成本出处：本轮没有取到成本（保本价、在库成本、进价），不许报毛利、利润的数；先调对应工具取成本，取不到就直说没取到成本。');
    }
  });
  const okTool = name => (outs || []).some(o => o && o.tool === name && okOut(o) && (name !== 'exportFile' || o.result.file || o.result.pick || o.result.confirm));
  let m; ACT_CLAIM.lastIndex = 0;
  while ((m = ACT_CLAIM.exec(t))) {
    const verb = m[1] || m[2] || m[3] || m[4] || '';
    const tail = t.slice(m.index, m.index + m[0].length + 8);
    const isExport = /导出|导好|文件|表格|[Ee]xcel|下载/.test(tail) || /导出|导好/.test(verb);
    const isDraft = !isExport && /草稿/.test(tail);
    const kind = isExport ? 'export' : isDraft ? 'draft' : 'act';
    if (kind === 'export' && okTool('exportFile')) continue;
    if (kind === 'draft' && okTool('draftPlan')) continue;
    if (kind === 'act' && /生成|做好|整理|拟好/.test(verb) && !/文件|表/.test(tail)) continue;   // 「已为您整理如下」这类说法不是办了事
    const h = m[0].trim();
    if (!out.some(x => x.hit === h)) out.push({ kind: 'action', act: kind, verb, hit: h, sent: h, say: '「' + h + '」本轮没有对应的动作成功返回，不许说已经办了：直说这一步这里没办成、要去哪一页办。' });
  }
  return out;
}
// 递回模型重写时附的违规说明（同 revise.note 的写法：违反了哪条、只改这些）
function fabNote(items) {
  if (!items || !items.length) return '';
  const says = []; items.forEach(x => { if (says.indexOf(x.say) < 0) says.push(x.say); });
  return '\n【上一稿编了数或说了没办成的事，请只改这些重写一次；数字只用工具结果里的，不加不减】\n' + says.slice(0, 6).map((x, i) => (i + 1) + '. ' + x).join('\n');
}
// 重写仍违规：违规句整句删（不改写模型原话），再接程序固定句——照实说没有这个数／这里办不了、去哪一页办，再给能查的项
const FIX_LINE = {
  weather: '天气我这里查不了，系统里没有天气数据；可以问我库存、指导价、计划进度这类公司里的事。',
  market: '系统里没有外部市场行情，只有建龙挂牌价和我们的指导价；可以问我挂牌价走势或今天的指导价。',
  marketjudge: '行情涨跌我没有工具来源，不凭印象判断；可以问我建龙挂牌价、今天的指导价或最近的价格走势。',
  forecast: '未来涨跌到多少，工具结果里没有这个数，我不报具体价位；可以问我最近的价格走势。',
  margin: '这次没取到成本，毛利、利润先不报；可以让我按在库成本（先进先出）查保本价再比。',
  export: '这一项我没有导出成文件；要导出请说明导哪张表，或在对应页面里导出。',
  draft: '我这里没有生成草稿；要提计划请说清规格和吨数，或到「提计划」页填写。',
  spell: '这里的单号、客户名或天数我没核准，先不报；可以问我某张单据的状态或某个客户的往来，我照查到的写。',
  act: '这一步我这里办不了，没有办成；请到对应页面由本人操作，我可以帮您查进度和数据。'
};
function fabFix(text, items) {
  const t = String(text == null ? '' : text);
  const sents = new Set((items || []).map(x => x.sent)), hits = (items || []).filter(x => x.kind === 'action').map(x => x.hit);
  const kept = (t.match(/[^。！？!?；;\n]+[。！？!?；;]?|\n/g) || []).filter(s => !sents.has(s.trim()) && !hits.some(h => s.indexOf(h) >= 0)).join('').replace(/\n{2,}/g, '\n').trim();
  const kinds = []; (items || []).forEach(x => { const k = x.kind === 'action' ? x.act : x.kind; if (kinds.indexOf(k) < 0) kinds.push(k); });
  const lines = kinds.map(k => FIX_LINE[k]).filter(Boolean);
  const rest = /\d|[一-龥]{4,}/.test(kept) ? kept : '';
  return (rest ? rest + '\n' : '') + lines.join('\n');
}

module.exports = { pnlClaims, COMPANY_NUM, exportFix, EXTRA_ASKS, BARE, EXPORT_Q, EXPORT_CLAIM, noData, bad, fab, fabNote, fabFix, FIX_LINE };
