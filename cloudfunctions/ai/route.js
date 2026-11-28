// 2026-10-18 问089-6-03：路由表。把原来分散在四处的分流收成一张表，一处看全、一处改：
//   ① fastpath 极简问法（全部库存、今天的挂牌价、今天到货、我的计划）  ② finnum 快路径（常见盈利问法，逻辑仍在 finnum.fastMatch，这里登记入口）
//   ③ guide 盈利守则何时带（TOPIC）  ④ think 快慢思考（SLOW、MULTI_DOC）  ⑤ 新增：问句归类（价格、库存、盈利、计划、客户、运费、行情、闲聊）
// 行为先等价：①～④ 的正则原样从原文件搬来，判定函数仍在原模块里读本表，lab/d2702 用改前（abbff700）存的基线逐条对比，零差异。
// 归类只用问句本身，不读数据、不看身份，没有隔离面；归类结果只决定「本轮多带哪些口径块、展开哪些工具说明」，不决定能不能查（能不能查仍由岗位工具表和 runTool 把关）。
'use strict';

const CATS = ['价格', '库存', '盈利', '计划', '客户', '运费', '行情', '闲聊'];

// 路由表：kind = fast（极简问法，直接调工具）| fn（成品数快路径，逻辑在 finnum.fastMatch）| think（慢思考触发）| guide（盈利守则触发）| cat（问句归类）
const TABLE = [
  // ① fastpath 极简问法（原 fastpath.js RULES，正则原样）
  { kind: 'fast', id: 'f-stock', tool: 'getStock', re: /^(请问|帮我看下|帮我看看|看下|看看|查下|查查)?(现在|目前|当前|今天)?(的)?(全部|所有)?(库存|在库)(是)?(多少|怎么样|情况)?(吗|呢)?$/ },
  { kind: 'fast', id: 'f-price', tool: 'getPrices', re: /^(请问|帮我看下|帮我看看|看下|看看|查下|查查)?(今天|今日|现在|当前)?(的)?(挂牌价|指导价|报价)(是)?(多少|怎么样)?(吗|呢)?$/ },
  { kind: 'fast', id: 'f-arr', tool: 'getArrivals', re: /^(请问|帮我看下|帮我看看|看下|看看|查下|查查)?(今天|今日)(的)?(到货|到货情况|到了几车|到了多少车|进了几车)(吗|呢)?$/ },
  { kind: 'fast', id: 'f-plans', tool: 'getMyPlans', re: /^(请问|帮我看下|帮我看看|看下|看看|查下|查查)?(我的|我)(提货)?计划(到哪了|到哪一步了|进度|怎么样了|怎么样)?(吗|呢)?$/ },
  // ② finnum 快路径入口（n-cash 钱够不够／n-hold 压 N 天利息／n-value 货值／n-room(-c) 报价空间／n-be 保本价／n-purchase 采购价）
  { kind: 'fn', id: 'finnum', ids: ['n-cash', 'n-hold', 'n-value', 'n-room-c', 'n-room', 'n-be', 'n-trend', 'n-purchase', 'n-sumrep'] },
  // ③ 盈利与价格守则何时带（原 guide.js TOPIC，正则原样）
  { kind: 'guide', id: 'topic', re: /价|亏|赔|赚|盈|利润|毛利|额度|压货|压库|库龄|保本|成本|报价|让价|涨|跌|划算|卖不卖|出不出/ },
  // ④ 快慢思考（原 think.js，正则原样）
  { kind: 'think', id: 'multi-doc', why: 'multi-doc', re: /[A-Za-z]{1,4}[-_]?\d{6,}[^A-Za-z0-9]+[A-Za-z]{1,4}[-_]?\d{6,}/ },
  { kind: 'think', id: 'analysis', why: 'analysis', re: /对比|比较|相比|哪个(更)?(好|划算|合适|便宜)|为什么|为何|原因|怎么(会|回事)|分析|研判|复核|核对|核实|对账|对不上|差了?多少|不一致|盈亏|亏损|毛利|利润|压库|倒挂|该不该|要不要|值不值|划算|建议|方案|风险|趋势|走势|预测/ },
  // ⑤ 问句归类（一句话可以同时落在几类；一类都没有＝分不出，只给工具目录）
  { kind: 'cat', cat: '闲聊', re: /^(你好|您好|嗨|哈喽|在吗|谢谢|多谢|辛苦了?|再见|早上好|晚上好|好的|嗯|哦|你是谁|你能做什么|你会什么|怎么用)[，。！!？?\s]*$/ },
  { kind: 'cat', cat: '价格', re: /价|报价|挂牌|指导|让价|进价|建龙/ },
  { kind: 'cat', cat: '库存', re: /库存|在库|现货|有货|结存|库龄|压货|压库|货[值直]|到货|入库|出库|发货|直发|还能撑|够卖|多少吨|批次|到了几车|进了几车|建龙厂/ },
  { kind: 'cat', cat: '盈利', re: /毛利|利润|亏|赚|盈|保本|让价|成本|利息|额度|预付|划算|卖不卖|出不出|压款|压货|压库|货[值直]|现金|比上期|环比|同比|资金池|池子|周转资金|打款|账上.{0,4}(钱|资金)/ },
  { kind: 'cat', cat: '计划', re: /计划|提货|提计划|锁价|锁货|批准|审批|装订|导出|车牌|趟次|待办|待确认|结算|开票|出库单|提货单/ },
  { kind: 'cat', cat: '客户', re: /客户|欠款|应收|成交|开票|对账|买家|有限公司|公司.{0,3}(拿|提)|收款|到账|回款|付款/ },
  { kind: 'cat', cat: '运费', re: /运费|送到|送货|拉到|运到|物流|到太原/ },
  { kind: 'cat', cat: '行情', re: /行情|行[清晴]|市场|期货|唐山|铁矿|焦炭|焦煤|废钢|走势|预测|涨跌|趋势|涨了|跌了/ }
];
const rows = k => TABLE.filter(r => r.kind === k);
const one = (k, id) => TABLE.filter(r => r.kind === k && r.id === id)[0];

const SLOW = one('think', 'analysis').re;
const MULTI_DOC = one('think', 'multi-doc').re;
const TOPIC = one('guide', 'topic').re;
const fastRules = () => rows('fast').map(r => ({ id: r.id, tool: r.tool, re: r.re }));

// 问句落在哪几类（按 CATS 顺序，去重）；一类都没有回 []。闲聊只在整句就是寒暄时算，且不与别的类并存
function cats(q) {
  const s = String(q == null ? '' : q).trim();
  if (!s) return [];
  const chat = rows('cat').filter(r => r.cat === '闲聊')[0];
  if (chat && chat.re.test(s)) return ['闲聊'];
  const hit = new Set();
  rows('cat').forEach(r => { if (r.cat !== '闲聊' && r.re.test(s)) hit.add(r.cat); });
  return CATS.filter(c => hit.has(c));
}

// 问197 先后·1b：问句只落在数据类（价格／库存／盈利／计划／客户／运费），没有行情、闲聊、动笔、讲道理的味道，且是首问——守则里「行情常识」两段用不上。保守：有历史、有一点拿不准都回 false（守则照旧全送）
const DATA_CATS = ['价格', '库存', '盈利', '计划', '客户', '运费'];
const NOT_DATA = /写|材料|公文|翻译|公式|PPT|解释|什么是|是什么|什么意思|讲讲|为什么|怎么看|怎么办|建议|思路|行情|常识/;
function dataOnly(q, history) {
  if (history && history.length) return false;
  const c = cats(q);
  return c.length > 0 && c.every(x => DATA_CATS.indexOf(x) >= 0) && !NOT_DATA.test(String(q || ''));
}

// 问667 治慢：数据类首问且不是问「怎么用／在哪点／什么规矩」，守则末尾「小程序说明」（操作指南，约 600～900 字）用不上，不送；正文一字不改
// 问1004-135：「卡在哪个环节／在哪一步」问的是单子走到哪儿（取数），不是问操作入口，不再算「怎么用」类（Ze02426 首答白带 343 字小程序说明）
const HOWTO = /怎么|怎样|如何|咋|在哪(?!个?(?:环节|一?步|阶段|节点))|哪里|哪个页|哪一页|入口|按钮|点哪|页面|菜单|能不能|可不可以|可以吗|能吗|会不会|谁能|权限|流程|步骤|规则|规矩|规定|封账|暂估|锁价|锁货|件数|状态|先后|撤回|作废|撤销|导入|注册/;
function helpFree(q, history) { return dataOnly(q, history) && !HOWTO.test(String(q || '')); }

// 一次给出本问的全部分流判定。o：{ allowed 本岗位工具名单, hasHistory, specOf }。
// 判定函数仍是原来的那几个（读本表），所以与改前逐条一致（d2702）；index.js 各处照旧调原模块，这里供演练和工具展开用
function decide(me, q, o) {
  o = o || {};
  const FP = require('./fastpath.js'), FN = require('./finnum.js'), G = require('./guide.js'), TH = require('./think.js');
  const fast = FP.match(q, o.allowed, !!o.hasHistory) || FN.fastMatch(q, o.allowed, !!o.hasHistory, o.specOf);
  const th = TH.decide(q, !!o.hasHistory);
  return {
    cats: cats(q),
    fast: fast ? { id: fast.id, tool: fast.tool, args: fast.args } : null,
    wants: G.wants(me, q),
    keeperTopic: !!(me && me.role === 'keeper' && G.TOPIC.test(String(q || ''))),
    think: th
  };
}

// 2026-10-19 问088 L127／L108／L132：问题三档投入、步数按档、内部四域调度。只在问句上算，不读数据不看身份，不改 decide 的返回（d2702 基线不变）。
//   direct 查数不调模型（fastpath／finnum 命中）｜light 调一两次工具就答｜deep 要对比、研判、多单据，步数给满
//   estTokens 是并入额度预估的粗数（令牌桶／日额度看「预计会花多少」时用），不是计费
const TIERS = { direct: { steps: 0, estTokens: 0 }, light: { steps: 4, estTokens: 6000 }, deep: { steps: 6, estTokens: 20000 } };
function tierOf(q, fast) {
  if (fast) return 'direct';
  const s = String(q == null ? '' : q);
  if (SLOW.test(s) || MULTI_DOC.test(s) || cats(s).length >= 3) return 'deep';
  return 'light';
}
const stepsFor = (q, fast) => TIERS[tierOf(q, fast)].steps;
// 内部调度分四域：闲聊（不查）｜单据（计划、导出、审批）｜经营（盈利、客户）｜查数（价格、库存、行情、运费，默认）。对外接口和回答行为不变，只供内部决定先展开哪类工具、预估多大
const DOMAINS = ['闲聊', '单据', '经营', '查数'];
function domainOf(q) {
  const c = cats(q);
  if (c.indexOf('闲聊') >= 0) return '闲聊';
  if (c.indexOf('计划') >= 0) return '单据';
  if (c.indexOf('盈利') >= 0 || c.indexOf('客户') >= 0) return '经营';
  return '查数';
}
function schedule(q, fast) { const tier = tierOf(q, fast); return { domain: domainOf(q), tier: tier, steps: TIERS[tier].steps, estTokens: TIERS[tier].estTokens }; }
// L147：并发子查询的指令模板——四样缺一不可：目标、输出格式、可用工具、边界。缺哪样回 null（调用方不发这条子查询）
function subBrief(o) {
  o = o || {};
  const need = ['goal', 'format', 'tools', 'limit'];
  if (need.some(k => !(Array.isArray(o[k]) ? o[k].length : String(o[k] || '').trim()))) return null;
  return '【子查询】\n目标：' + o.goal + '\n输出格式：' + o.format + '\n可用工具：' + [].concat(o.tools).join('、') + '\n边界：' + o.limit;
}

module.exports = { helpFree, HOWTO, TIERS, DOMAINS, tierOf, stepsFor, domainOf, schedule, subBrief, CATS, TABLE, SLOW, MULTI_DOC, TOPIC, fastRules, cats, decide, dataOnly };
