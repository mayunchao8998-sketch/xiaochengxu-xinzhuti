// -*- coding: utf-8 -*-
// 问166：问句里的人名若是内部员工（users 里 status=active 的内部岗位），按「业务经理名下」查，不能当客户名。
//   事故：运维问「姚旭升出了多少货」，模型把人名当 party（客户名）传，客户名匹配不上，答「本月没有出库」。
// 本文件只做三件事，都是程序判定，不调模型、不放宽任何岗位闸：
//   1. 员工名册（姓名 → 账号标识集合），小姚／姚经理／姚总 这类称呼只在唯一匹配时认；
//   2. apply()：工具层兜底——party 等于员工名且不是任何客户名，自动改走 sales 过滤；sales 参数按岗位闸校验；
//   3. fromQuestion()：离线路由用，从问句里认出员工名。
// 岗位闸：业务经理只能查自己名下；公司领导、运维可查全部；分公司领导自然只剩本单位的单（上游 scopedOrders 已裁）；库管、采购、客户一律拒。
'use strict';
const INTERNAL = ['sales', 'boss', 'admin', 'keeper', 'purchase'];
const idsOf = u => [u && u._openid, u && u.oldOpenid].concat(Array.isArray(u && u.retiredOpenids) ? u.retiredOpenids : []).filter(Boolean).map(String);
const TITLES = ['总经理', '副总经理', '经理', '业务经理', '老板', '领导', '董事长', '管理员'];
const clean = s => String(s == null ? '' : s).replace(/\s+/g, '').trim();

// users 行 → 名册；只收内部岗位、在职。同名不同人的当歧义，不认
function build(users) {
  const list = [];
  (Array.isArray(users) ? users : []).forEach(u => {
    if (!u || INTERNAL.indexOf(u.role) < 0) return;
    if (u.status && u.status !== 'active') return;
    const name = clean(u.name);
    if (name.length < 2 || name.length > 4) return;
    if (TITLES.indexOf(name) >= 0) return; // 职务词不是人名，「我是总经理」不能认成某个人
    list.push({ name: name, role: u.role, orgUnit: String(u.orgUnit || ''), ids: idsOf(u) });
  });
  return list;
}
// 称呼 → 名册里的人：全名；小X、老X、X经理、X总（X 为姓，只在业务经理里唯一时认）
function find(list, raw) {
  const n = clean(raw);
  if (!n || !list || !list.length) return null;
  const ex = list.filter(p => p.name === n);
  if (ex.length === 1) return ex[0];
  if (ex.length > 1) return null;
  let sur = '';
  let m = /^[小老](.)$/.exec(n) || /^(.)(经理|总|哥|姐)$/.exec(n);
  if (m) sur = m[1];
  if (!sur) return null;
  const c = list.filter(p => p.role === 'sales' && p.name.charAt(0) === sur);
  return c.length === 1 ? c[0] : null;
}
// 问句里出现的员工：先找全名（长的优先），再找小X／X经理
function fromQuestion(list, q) {
  const s = clean(q);
  if (!s || !list || !list.length) return null;
  const byLen = list.slice().sort((a, b) => b.name.length - a.name.length);
  for (let i = 0; i < byLen.length; i++) if (s.indexOf(byLen[i].name) >= 0) return byLen[i];
  // 错别字：三字全名里错一个字（姚旭生、药旭升），窗口后面紧跟「出／发／卖／名下…」这类问量的字，且名册里只有一人差一个字才认
  const FOLLOW = /^(?:出|发|拉|卖|拿|提|成|销|业|毛|利|赚|挣|的|名下|这|本|上|今|昨|周|月|$)/;
  const near = [];
  for (let i = 0; i + 3 <= s.length; i++) {
    const w = s.slice(i, i + 3);
    if (!/^[\u4e00-\u9fa5]{3}$/.test(w) || !FOLLOW.test(s.slice(i + 3))) continue;
    list.forEach(p => { if (p.name.length !== 3) return; let d = 0; for (let k = 0; k < 3; k++) if (p.name[k] !== w[k]) d++; if (d === 1 && near.indexOf(p) < 0) near.push(p); });
  }
  if (near.length === 1) return near[0];
  const m1 = /[小老]([\u4e00-\u9fa5])/.exec(s), m2 = /([\u4e00-\u9fa5])(?:经理|总)(?!公司)/.exec(s);
  const p1 = m1 ? find(list, m1[0]) : null; if (p1) return p1;
  const p2 = m2 ? find(list, m2[1] + '经理') : null; if (p2) return p2;
  return null;
}
const isCustName = (os, name) => (os || []).some(o => o && require('./custname.js').custOf(o).indexOf(name) >= 0);

// 工具层入口。args 可能被改写（party → sales）。返回：
//   { stop: {text,table,refused} }  要直接回给用户的话；
//   { ids: Set|null, label, party, note } 过滤条件。ids 为空表示不按人筛。
async function apply(me, args, env, os) {
  const a = args || {};
  let sales = clean(a.sales), party = String(a.party || '').trim();
  // 问1004-B11 治慢：业务经理问「我的客户」，模型常把身份里的「单位 · 姓名」整串填进 sales——那是本人，剥掉单位前缀按本人姓名走（只对 sales 岗本人，其他人的名字不动、岗位闸不变），免得「未匹配」后模型原样重试、白耗两轮
  if (sales && me && me.role === 'sales' && clean(me.name).length >= 2) {
    const own = clean(me.name), ix = sales.lastIndexOf(own);
    if (ix > 0 && ix + own.length === sales.length && /[·・|｜/\\-]$/.test(sales.slice(0, ix))) sales = own;
  }
  let list = null;
  const getList = async () => (list || (list = typeof env.staff === 'function' ? await env.staff() : []));
  // 问168：点选还原出的员工标识走 sales 路径（a._pk 只由入口按点选签名补，模型填的进不来）；模型自己填的标识一律不认
  if (sales && a._pk !== true && (await getList()).some(x => x.ids.indexOf(sales) >= 0)) return { stop: { text: '没找到名叫「' + sales.slice(0, 8) + '」的业务经理，请核对姓名。', table: [], notFound: true } };
  if (sales && a._pk === true) {
    if (me && (me.role === 'keeper' || me.role === 'purchase' || me.role === 'guest' || me.role === 'wenxi')) return { stop: { text: '无权限或不存在。', table: [], refused: true } };
    const po = (await getList()).find(x => x.ids.indexOf(sales) >= 0);
    if (po) sales = po.name;
  }
  let converted = false;
  if (!sales && party) {
    const L = await getList();
    const p = find(L, party);
    if (p && !isCustName(os, party)) { sales = p.name; party = ''; converted = true; }
  }
  if (!sales) return { ids: null, label: '', party: party };
  if (me && (me.role === 'keeper' || me.role === 'purchase' || me.role === 'guest' || me.role === 'wenxi')) {
    return { stop: { text: '无权限或不存在。', table: [], refused: true } };
  }
  const L = await getList();
  const p = find(L, sales);
  if (!p) { const NR = require('./nameres.js'), nr = NR.resolve(sales, { staff: L, custNames: [], suppliers: [] });   // 问219-2：重名不猜，追问一句带选项
    if (nr.kind === 'ask') return { stop: { text: NR.askText(nr), table: [], notFound: true, cands: NR.candsOf(nr) } }; }
  if (!p) return { stop: { text: '没找到名叫「' + sales.slice(0, 8) + '」的业务经理，请核对姓名。', table: [], notFound: true } };
  if (me && me.role === 'sales') {
    const mine = idsOf(me);
    if (!p.ids.some(x => mine.indexOf(x) >= 0)) return { stop: { text: '您只能查自己名下的，不能查其他业务经理名下的。', table: [], refused: true } };
  }
  if (p.role !== 'sales') return { stop: { text: p.name + ' 不是业务经理，没有名下的订单。', table: [], data: { staff: p.name, role: p.role } } };
  return { ids: new Set(p.ids), label: '按账号和单据上的业务经理名合并统计，' + p.name + ' 名下', party: party, staff: p.name, converted: converted };
}
// 问句值不值得去读员工名册：只有问量、问车、问钱这类句子才读，免得每句话多读一次 users
const WORTH = /多少|几车|几趟|几吨|出库|发货|发了|出了|卖|赚|毛利|利润|成交|销量|提货|业绩|拿了/;
const worth = q => WORTH.test(String(q || ''));
// 程序直查：问句里有员工名、问的是出货／卖货／毛利，且没有客户、规格这类别的限定 → 直接给工具和参数（sales 参数），不进模型
//   asst 给 rangeOf；没说时段，出库按本月（模型原先也是这么选的），成交和毛利工具自己默认本月
function direct(list, q, allowed, today, asst, custNames) {
  const s = String(q || '');
  let p = fromQuestion(list, s);
  let nick = '';   // 问276 L012：老X／小X 把称呼原样交给认名层，按业务经理册和客户册一起找（不猜、不进模型）
  { const mk = /[小老]([\u4e00-\u9fa5])/.exec(s);
    const NRc0 = custNames && custNames.length ? require('./nameres.js').core : null;
    const custOnly = !!(mk && NRc0 && custNames.some(x => NRc0(x).charAt(0) === mk[1] && NRc0(x).length <= 4));   // 问1180 回考：名册里没有这个姓的业务经理、只有客户姓这个字，也交认名层按客户查（原先整句不进程序直查，按全部单汇总）
    if (mk && (custOnly || (list || []).filter(x => x.role === 'sales' && x.name.charAt(0) === mk[1]).length > 0)) {
      // 没认出唯一业务经理：称呼交认名层；认出了但客户册里也有同姓客户：也交认名层（出选项卡），客户册里没有就照旧直接认人
      const NRc = custNames && custNames.length ? require('./nameres.js').core : null;
      const custHit = NRc && custNames.some(x => NRc(x).charAt(0) === mk[1] && NRc(x).length <= 4);
      if (!p || custHit) { nick = mk[0]; p = null; } } }
  if (!p && !nick) return null;
  if (/有限(责任)?公司/.test(s) || (asst && asst.specOf && asst.specOf(s))) return null;
  const rg = asst && asst.rangeOf && today ? asst.rangeOf(s, today) : null;
  let tool = '', id = '';
  if (/毛利|利润|赚|挣/.test(s)) { tool = 'getMargin'; id = 'staff-margin'; }
  else if (/卖了?多少|卖出|成交|销量|销售额|业绩/.test(s)) { tool = 'getSales'; id = 'staff-sales'; }
  else if (/(?:出|发|拉走?)了?(?:多少|几)|出库|发货|发走|拿了?多少|提了?多少|提货/.test(s)) { tool = 'getOutbound'; id = 'staff-out'; }
  if (!tool || allowed.indexOf(tool) < 0) return null;
  const args = nick ? { party: nick } : { sales: p.name };
  if (rg) { args.from = rg[0]; args.to = rg[1]; }
  else if (tool === 'getOutbound' && today) { args.from = today.slice(0, 8) + '01'; args.to = today; }
  return { id: id, tool: tool, args: args };
}
// 问434：两条路并集去重——挂了该业务经理账号的单，加上没挂账号但单据上业务经理名就是此人的单（运维代录、提计划时选的名字）
//   sq.staff 是上面认名认出的唯一业务经理；挂了别人账号的单不因重名误并
const nameClean = s => String(s == null ? '' : s).replace(/\s+/g, '').trim();
const keep = (sq, o) => !sq || !sq.ids || sq.ids.has(String((o && o.salesOpenid) || '')) || !!(sq.staff && o && !o.salesOpenid && nameClean(o.salesManager) === nameClean(sq.staff));
const lead = sq => (sq && sq.label ? sq.label + '：' : '');

module.exports = { isCust: isCustName, worth, direct, INTERNAL, build, find, fromQuestion, apply, keep, lead, idsOf };
