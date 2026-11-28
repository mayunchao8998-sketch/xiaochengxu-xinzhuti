// 2026-10-31 问197-3：常问题「先取数、再一次成文」——把「模型选工具 → 取数 → 模型成文」两轮压成一轮。
// 真机记录：一次模型往返 10～25 秒，一问两轮就逼近 40 秒总预算；程序取数只要 0.3～1 秒。
// 做法：问法路由（assistant.ROUTES，唯一工具与参数由程序确定）命中且在本岗位工具表里时，程序先并行取数，
//   把结果作为「已取数据」一次交给模型成文（不带工具说明、只一步）。取数仍走原 runTool：工具白名单、岗位权限、隔离闸一律不绕过；
//   取到的结果进 outs，核数、撤回、重答、留痕全走原路径。任何一环不成（没权限、报错、缺参数、模型失败）→ 回落原两轮流程，且不留脏记录。
// 本模块只做「该不该预取、取什么、给模型的那段话」，纯函数，不读库、不调模型。
'use strict';

// 只对「读数、问法唯一」的路由预取：写动作、导出、要追问参数（客户名）、要比较研判的不在内
const IDS = ['mySales', 'approvals', 'biz', 'biz2', 'margin', 'unbilled', 'recv', 'out', 'arr', 'sales', 'mill', 'credit', 'price', 'funnel'];
// 这些说法要对比、研判、多方面综合：一个工具不够，交回原流程让模型自己选
const DEEP = /对比|比较|相比|比上|环比|同比|为什么|为何|原因|怎么(会|回事)|分析|研判|趋势|走势|预测|建议|方案|风险|该不该|要不要|值不值|划算|分别|各月|每月|并且|以及|还有|另外|顺便/;
// 第二个并行工具：问法里同时带了另一类数，且那个工具无必填参数（岗位工具表里没有就不取）
const EXTRA = [
  { id: 'out', re: /到货|进货|进了|到了/, tool: 'getArrivals', args: () => ({}) },
  { id: 'arr', re: /发货|出库|发了|发走|拉走/, tool: 'getOutbound', args: () => ({}) },
  { id: 'margin', re: /库存|在库/, tool: 'getStock', args: () => ({}) }
];
const APPR_PRICE = /亏|成本|售价|卖价|毛利|利润|赚|价格|报价|单价/;   // 问652-①：待审类问句里带价格盈亏口径词
const NAME_TOOLS = ['getReceivables', 'getUnbilled', 'getCustOverview', 'getPlanProgress', 'getCustomer', 'getPriceCheck', 'getMargin', 'getSales', 'getOutbound'];   // 同 nameenv.NAME_TOOLS
const NAMED_RE = /^(?!(?:我|我们|本月|上月|今天|昨天|本周|上周|公司|全部|所有|当月|目前|现在|整体|今年|去年|近期|最近)的)[^\s的]{1,12}的/;
// 问355：带标准规格（Φxx×xxxx）的价格、库存问法也走「先取数再一次成文」。纯概览的价格、库存问法本来就是程序直答（0 次模型），不受影响。
//   价格不涉进价（进价另有工具、另有岗位口径）；库存只认「纯库存」问法，带日期、别的数字、研判词的交回原流程。取数仍走 runTool，岗位工具表里没有的工具不取。
const PRICE_COST = /进价|入库价|采购价|成本|批次|哪批|上一批/;
const STOCK_RE = [/^(?:现在|目前|当前|今天)?(?:咱们|我们|公司)?(?:的)?(?:库存|在库|现货)(?:还)?(?:有|是)?(?:多少|几吨|多少吨|情况|怎么样)?$/, /^(?:现在|目前|当前)?(?:咱们|我们|公司)?(?:还)?(?:有|剩)(?:多少|几吨)(?:库存|现货)$/];
// 问1013：单规格纯问法（固定流程）。FILL_RE＝句首的「查下／看下／问下／帮我看」这类口头词，不算人名、也不算别的要求
const FILL_RE = /^(?:请问|麻烦|帮我|给我|替我)?(?:查一?下|查查?|看一?下|看看?|问一?下|问问)?/;
const SPEC_G = /[Φφ]?\s*\d{2}\s*[×xX*乘]\s*\d{4,5}(?!\d)/;
const SPEC_STOCK = /^(?:现在|目前|当前|今天)?(?:的)?(?:还有多少吨?|还剩多少吨?|还剩几吨|剩多少吨?|剩几吨|在库量|在库吨数|在库多少吨?|库存多少吨?|库存吨数|库里(?:还)?(?:有|剩)多少吨?|还有多少库存)$/;
const SPEC_OUT = /^(?:本月|这个月|这月|当月|上个?月|本周|这周|上周|近一个月|最近一个月|近7天|最近7天)(?:的)?(?:出库|发了多少吨?|发出去多少吨?|发出多少吨?|出库多少吨?|出库量)$/;
const SPEC_OUT_DETAIL = /^出库(?:明细|流水|记录|清单)$/;
const DOCNO_RE = /[A-Z]{2,6}-\d{6}-\d{2,4}/;
const SCOPE_STRIP = /出入库|入库|出库|在库|总库|进库|库存|库房/g;   // 这些词里的「库」不是仓库名
const SCOPE_RE = /[\u4e00-\u9fa5]{2,4}库|仓库|集采|本部|总部|贸易分公司|自营|全公司|各单位|所有单位|三本账|三个单位/;
// 问652-②点2：经营类常问题（「本月销售情况」「本周经营概况」）走固定流程——期间由程序定（rangeOf），并行取汇总＋成交简报，一次成文；
//   只认「期间＋销售／经营＋情况」整句，带人名、规格、对比词（DEEP 已先拦）的不在内。本岗位没有汇总工具（getBizSummary）的不走，交回原流程
const BIZ_FLOW = /^(?:公司|咱们|我们)?(?:的)?(?:本月|这个月|这月|当月|上个?月|本周|这周|上周|近一个月|最近一个月|近7天|最近7天)(?:的)?(?:销售|经营)(?:情况|概况|总览|状况|怎么样|如何|咋样)?$/;
// 问666 G17：行情类常问题（「太原市场行情怎么样」「现在行情」）走固定流程——并行取外网参考行情（getMarketRef）＋今日提示（getDaily）一次成文。
//   只认「（地区／时间词）＋（市场）行情＋（怎么样等）」整句；带规格、对比、走势等词的交回原流程（DEEP 已先拦，规格另判）。工具表里没有的不取；行情工具没有的数照实说，不编（成文仍受问607 硬拦）
// 问1053-07（问313-4「常问题走固定流程并行取数」）：「最近／近期销售情况」这一类问法（没点具体期间、泛指近况）——词表层选 getOutbound／getBizSummary 不稳，
//   改程序并行取成交（getSales）＋出库（getOutbound），窗口同口径句「最近＝近 7 天」，一次成文。认的是问法类别（泛指近况词＋销售／出货／发货＋情况），不认某一句；
//   点了具体期间（本月、上周…）的归 BIZ_FLOW，带人名、规格、对比词的 DEEP／名字闸已拦。
const RECENT_FLOW = /^(?:公司|咱们|我们)?(?:的)?(?:最近|近期|近来|近日|这几天|这段时间|这阵子)(?:的)?(?:销售|卖货|出货|发货|出库)(?:情况|概况|状况|怎么样|如何|咋样)?$/;
const MARKET_FLOW = /^(?:现在|当前|目前|今天|最近|近期)?(?:太原|山西|本地|咱们|全国)?(?:的)?(?:钢材|建筑钢材|螺纹钢?|钢市|市场)?行情(?:怎么样|如何|咋样|怎样|情况|概况|咋回事)?$/;
const NO_ROLES = ['guest'];   // 客户有自己的整套闸：不预取（只收任务的岗位工具表里没有这些读数工具，路由本就不命中）

// 返回 { id, calls:[{tool,args}] } 或 null。
// o：{ role, allowed 本岗位工具名单, hasHistory, hasFile, today, asst（assistant.js）, staff（名册，可空）, off }
// 问792：单规格走势问法。空格、φ 写法归一后在规格表里找规格（盘螺／高线可只写直径）；去掉规格和品类词后，剩下的只许是「走势／趋势／涨跌」这类问法词
const TREND_REST = /^(?:请问|帮我看看?|帮我查查?|看看|查查?|想看)?(?:的)?(?:近期|最近|近一个?月|近30天|近三十天|这段时间)?(?:的)?(?:价格|指导价|价)?(?:走势|趋势|涨跌)(?:怎么看|怎么样|如何|咋样|情况|怎样)?$/;
function trendSpec(s) {
  const qn = String(s || '').replace(/\s+/g, '').replace(/φ/g, 'Φ');
  if (!/走势|趋势|涨跌/.test(qn)) return '';
  let SP; try { SP = require('./specs.js').SPECS; } catch (e) { return ''; }
  let hit = SP.filter(x => qn.indexOf(x.name) >= 0).sort((a, b) => b.name.length - a.name.length)[0], name = hit && hit.name, rest = qn;
  if (!name) { const m = /(盘螺|高线)Φ?(\d{1,2})(?!\d)(?:mm|毫米)?/.exec(qn); if (m && SP.some(x => x.name === m[1] + 'Φ' + m[2])) { name = m[1] + 'Φ' + m[2]; rest = qn.split(m[0]).join(''); } }
  else rest = qn.split(name).join('');
  if (!name) return '';
  rest = rest.replace(/螺纹钢?|盘螺|高线|线材/g, '').replace(/[，,。？?！!（）()\[\]【】]/g, '');
  return TREND_REST.test(rest) ? name : '';
}
  // 问1013 治慢（先治慢、问313 第 4 条「常问题走固定流程」）：问句点了一个规格、只问库存／出库量／出库明细，没有别的要求——程序直接取数，
  //  模型只成文一轮，省掉「先选工具」那一轮（题库 41 题里 20 题走两轮，整题 p95 13.6 秒、最长 18 秒）。整句必须全匹配这几种纯问法，多规格、带范围词、带别的数字一律不走，回落原流程。
const REF_RE = /那|它|这个|这些|刚才|上面|上一|前面|同样|呢[？?]?$|还有|另外|再[问看查]|也[看查问]|多少吨的呢/;
function specFlow(s, o) {
  const A = o.asst;
  if (!A || !Array.isArray(o.allowed) || (A.EXPORT_RE && A.EXPORT_RE.test(s))) return null;
  { const sp1 = SPEC_G.exec(s), spN = s.match(new RegExp(SPEC_G.source, 'g')) || [];
    if (sp1 && spN.length === 1 && typeof A.specOf === 'function') {
      const spec = A.specOf(s), t1 = s.replace(FILL_RE, '').replace(SPEC_G, '').replace(/[\s，,。？?！!]/g, '').replace(/^的/, '');
      let one = null;
      if (SPEC_STOCK.test(t1) && o.allowed.indexOf('getStock') >= 0) one = { id: 'specStock', tool: 'getStock', args: { spec } };
      else if (SPEC_OUT_DETAIL.test(t1) && o.allowed.indexOf('getOutbound') >= 0) one = { id: 'specOutDetail', tool: 'getOutbound', args: { spec, format: 'detail' } };
      else if (SPEC_OUT.test(t1) && o.allowed.indexOf('getOutbound') >= 0 && typeof A.rangeOf === 'function') { const rg = A.rangeOf(t1, o.today); if (rg) one = { id: 'specOut', tool: 'getOutbound', args: { from: rg[0], to: rg[1], spec } }; }
      if (one) return { id: one.id, calls: [{ tool: one.tool, args: one.args }] };
  } }
  return null;
}

function pick(q, o) {
  o = o || {};
  // 问1020-01：带上文的追问若自己说全了（点名规格或单号、没有「那／它／刚才／呢」这类指代），照样走固定流程取数，不退回模型自己选工具
  if (o.off || o.hasFile) return null;
  if (o.hasHistory) { const q0 = String(q == null ? '' : q).trim(); if (REF_RE.test(q0) || !(SPEC_G.test(q0) || DOCNO_RE.test(q0))) return null; }
  if (NO_ROLES.indexOf(o.role) >= 0) return null;
  const s = String(q == null ? '' : q).trim();
  if (!s || s.length > 40) return null;
  // 问792：问句已点明规格、只问这个规格的价格走势（没有对比、预测、原因这类别的要求）→ 固定流程：程序取 getPriceHistory，模型只成文一轮，省掉「先选工具再成文」一轮
  const tf = trendSpec(s);
  if (tf && Array.isArray(o.allowed) && o.allowed.indexOf('getPriceHistory') >= 0 && !(o.asst && o.asst.EXPORT_RE && o.asst.EXPORT_RE.test(s))) return { id: 'trendFlow', calls: [{ tool: 'getPriceHistory', args: { spec: tf } }] };
  { const sf = specFlow(s, o); if (sf) return sf; }   // 问1013：单规格纯问法整句全匹配，先于「还有／以及」这类复合问法的拦截
  if (DEEP.test(s)) return null;
  // 问313-4：问句带单号（唯一工具 getDocStatus、参数就是单号）→ 程序直接查，不让模型先选一轮工具；单号格式同 index.js DOCNO_RE
  const dm = DOCNO_RE.exec(s);
  if (dm && Array.isArray(o.allowed) && o.allowed.indexOf('getDocStatus') >= 0 && !(o.asst && o.asst.EXPORT_RE && o.asst.EXPORT_RE.test(s))) return { id: 'docNo', calls: [{ tool: 'getDocStatus', args: { docNo: dm[0] } }] };
  if (MARKET_FLOW.test(s.replace(/[\s，,。？?！!]/g, '')) && Array.isArray(o.allowed) && o.allowed.indexOf('getMarketRef') >= 0 && !(o.asst && o.asst.EXPORT_RE && o.asst.EXPORT_RE.test(s))) {
    const calls = [{ tool: 'getMarketRef', args: /现在|当前|目前|今天/.test(s) ? { fresh: true } : {} }];
    if (o.allowed.indexOf('getDaily') >= 0) calls.push({ tool: 'getDaily', args: {} });
    return { id: 'marketFlow', calls };
  }
  const A = o.asst;
  if (!A || typeof A.routeFor !== 'function' || !Array.isArray(o.allowed)) return null;
  if (A.EXPORT_RE && A.EXPORT_RE.test(s)) return null;
  if (BIZ_FLOW.test(s.replace(/[\s，,。？?！!]/g, '')) && o.allowed.indexOf('getBizSummary') >= 0 && typeof A.rangeOf === 'function') {
    const rg = A.rangeOf(s, o.today);
    if (rg) {
      const calls = [{ tool: 'getBizSummary', args: { start: rg[0], end: rg[1] } }];
      if (o.allowed.indexOf('getSales') >= 0) calls.push({ tool: 'getSales', args: { from: rg[0], to: rg[1], format: 'brief' } });
      return { id: 'bizFlow', calls };
    }
  }
  if (RECENT_FLOW.test(s.replace(/[\s，,。？?！!]/g, '')) && /^\d{4}-\d{2}-\d{2}$/.test(String(o.today || ''))) {
    const to = String(o.today), fr = require('./core.js').ymdAdd(to, -6), calls = [];
    if (o.allowed.indexOf('getSales') >= 0) calls.push({ tool: 'getSales', args: { from: fr, to, format: 'brief' } });
    if (o.allowed.indexOf('getOutbound') >= 0) calls.push({ tool: 'getOutbound', args: { from: fr, to, format: 'brief' } });
    if (calls.length) return { id: 'recentFlow', calls };
  }
  let rt = A.routeFor(s, o.allowed, [], { today: o.today, staff: o.staff, typo: o.typo });
  if (!rt) {
    const sp = typeof A.specOf === 'function' ? A.specOf(s) : '';
    const t0 = s.replace(/[Φφ]?\s*\d{2}\s*[×xX*乘]\s*\d{4,5}(?!\d)/, '').replace(/[\s，,。？?！!]/g, '').replace(/^的/, '');
    if (STOCK_RE.some(x => x.test(t0)) && o.allowed.indexOf('getStock') >= 0 && !/\d/.test(t0)) rt = { id: 'stock', tool: 'getStock', args: sp ? { spec: sp } : {} };
  }
  if (!rt || (IDS.indexOf(rt.id) < 0 && rt.id !== 'stock')) return null;
  // 问1053-04：漏斗工具不填日期＝近 30 天，只有问法没点别的时段（或点的就是近一个月）才程序直取；点了本周、上月、去年之类的交回原流程让模型带日期
  if (rt.id === 'funnel' && /本周|这周|上周|本月|这个月|上月|上个月|今天|昨天|去年|今年|\d+\s*(天|日|周|个月|月|年)|[一二三四五六七八九十两]+\s*(天|周|个月|年)|季度|年/.test(s.replace(/近一个月|最近一个月|近30天|最近30天/g, ''))) return null;
  // 问652-①：问待审里有没有亏本／成本售价如何，是要把待审单和价格口径合起来看的综合问法；只预取待审张数会让模型没数可说，交回原流程（首轮展开待审＋价格口径工具）
  if (rt.id === 'approvals' && APPR_PRICE.test(s)) return null;
  // 问495（d4800）：问句点了仓库或单位范围（太原库、闻喜库、集采分公司、全公司），预取参数里却没有这个范围——预取会把全仓全账的数当成该范围的数；交回原流程，让模型带 warehouse／unit 选工具
  if (SCOPE_RE.test(s.replace(SCOPE_STRIP, '')) && !(rt.args && (rt.args.warehouse || rt.args.unit))) return null;
  if (rt.id === 'price' && (PRICE_COST.test(s) || !(rt.args && rt.args.spec))) return null;   // 价格只预取带标准规格的（不带规格的问法程序直答或交模型）
  // 带别的数字（报价、吨数）的问法是算价类工具题（保本价、卖还是压），预取挂牌价只会让模型拿错数；和库存一样只认纯问法，其余交回原流程让模型选工具
  if (rt.id === 'price' && /\d/.test(s.replace(/[Φφ]?\s*\d{2}\s*[×xX*乘]\s*\d{4,5}(?!\d)/, ''))) return null;
  // 按名字查的工具：路由没抽到名字、问法里却带着「某某的」（李杰的未结算）——预取会把全公司的数当成他的，交回原流程让认名层追问
  if (NAME_TOOLS.indexOf(rt.tool) >= 0 && !(rt.args && (rt.args.party || rt.args.sales)) && NAMED_RE.test(s)) return null;
  // 问262-1：认名层认出名册里的人名，预取参数就必须带上这个名字（sales）；带不上、或名册没读到（认不出名字）一律不预取，交回原流程让认名层处理
  //   （「李杰未结算」「李杰卖了多少」「姚旭升本月毛利」都没有「的」，旧判据看不出，预取会把全公司的数当成他的）
  const noName = rt.id === 'stock' || rt.id === 'price';   // 问355：价格、库存不按人名查；问法带「某某的」仍交回原流程
  if (noName && NAMED_RE.test(s.replace(FILL_RE, '').replace(/[Φφ]?\s*\d{2}\s*[×xX*乘]\s*\d{4,5}(?!\d)/, ''))) return null;   // 问1013：句首「查下／看下」不是人名
  if (!noName && (!Array.isArray(o.staff) || !o.staff.length)) return null;   // 名册没读到（或读出来是空的）＝认不出名字
  const st = noName ? null : require('./staffq.js').fromQuestion(o.staff, s);
  if (st && !(rt.args && rt.args.sales === st.name)) return null;
  const calls = [{ tool: rt.tool, args: rt.args || {} }];
  EXTRA.forEach(x => {
    if (x.id === rt.id && x.re.test(s) && o.allowed.indexOf(x.tool) >= 0 && !calls.some(c => c.tool === x.tool)) calls.push({ tool: x.tool, args: x.args() });
  });
  return { id: rt.id, calls };
}

// 一次取数的结果能不能当「已取数据」交模型：没报错、没拒绝、没要追问、有话
// 问666：getDaily 的结果没有 text 字段（digest／bandNote／market），预取成文前由 textOf 统一成一段话，其余工具照旧用 text
function textOf(r) {
  if (r && typeof r.text === 'string') return r.text;
  if (r && typeof r.digest === 'string') { const t = ['digest', 'bandNote', 'market'].map(k => (typeof r[k] === 'string' ? r[k].trim() : '')).filter(Boolean).join('\n'); return t && typeof r.bookLine === 'string' ? t + '\n' + r.bookLine : t; }   // 问1123-26：有正文才补账本末行（只有末行不算有话）
  return r && r.text;
}
function usable(o) {
  const r = o && o.result, t = textOf(r);
  return !!(o && !o.denied && r && !r.error && !r.refused && !r.ask && !r.nameAsk && !r.retry && !r.draft && typeof t === 'string' && t.trim());
}

// 给模型的那段话。viewOf(result, tool) 由调用方给（同原流程送模型的清洗：标「数据」、按岗位裁、截长）
function note(pre, outs, viewOf) {
  const blocks = outs.map(o => '【' + o.tool + (o.args && Object.keys(o.args).length ? ' ' + JSON.stringify(o.args) : '') + '】\n' + viewOf(o.result, o.tool));
  return '\n\n（系统已按当前身份查好下面的数据，只用它回答；数据里没有的不要编，查到没有就如实说；不需要也不要再调用工具。）\n' + blocks.join('\n');
}

// 问1091-16（问313-4「常问题走固定流程」）：单工具、问法整句固定（单规格在库／出库／出库明细）、结果明细行少、工具自己的话已是统一格式——
//   程序直接把工具的话原样交出，省掉成文那一轮模型（10～25 秒）。按问法类别认，不按某一句；不改写工具的话，不替模型加评语。
//   多工具、带对比研判词的（DEEP 已拦）、行数多的、工具没给 text 的一律不走，仍交模型成文。
const DIRECT_IDS = ['specStock', 'specOut', 'specOutDetail'];
const DIRECT_ROWS = 8;
function directOk(prp, got) {
  if (!prp || DIRECT_IDS.indexOf(prp.id) < 0 || !Array.isArray(prp.calls) || prp.calls.length !== 1 || !Array.isArray(got) || got.length !== 1) return false;
  const r = got[0] && got[0].result;
  if (!r || typeof r.text !== 'string' || !r.text.trim() || r.rq) return false;
  const rows = Array.isArray(r.table) ? r.table.length : 0;
  return rows <= DIRECT_ROWS;
}

// 这个岗位有没有可能走预取（要不要先读名册）：客户不预取；岗位工具表里没有任何按名字查的读数工具的（只收任务的岗位）也不读
const wantsStaff = (role, allowed) => NO_ROLES.indexOf(role) < 0 && Array.isArray(allowed) && NAME_TOOLS.some(t => allowed.indexOf(t) >= 0);

module.exports = { IDS, DEEP, EXTRA, MARKET_FLOW, SCOPE_RE, SCOPE_STRIP, NAMED_RE, PRICE_COST, APPR_PRICE, DOCNO_RE, textOf, pick, usable, note, wantsStaff, directOk, DIRECT_IDS, DIRECT_ROWS };
