// 2026-10-17 P81 AI 页「今天先办」：招呼卡、本岗两个大胶囊入口、「为你精选」待办大卡。
//   纯函数：数据只用现有 qTodo 的 mine 项（服务端已按岗位和本人隔开），不新造业务；岗位名单、跳转目标都在这里一处写死，演练钉住。
//   点卡直达走 utils/todonav.goTodo（现成），入口胶囊走 utils/go.go；这里只排版。
const { shortOf } = require('../../utils/todaycard.js');
const SEGS_ALL = ['today', 'ask'];   // 问439：「我的数」段取消
// 各岗两个入口（规格 二.2）。url 取现有页；资料缺项＝库管的「业务经理补不了资料」那条待办落点（fixcannot → 出库单详情），没有数时落出库页
const ENTRY = {
  boss: [{ key: 'approve', label: '待批', ic: 'ok', url: '/pages/planapprove/index' }, { key: 'stock', label: '库存', ic: 'box', url: '/pages/inventory/index' }],
  sales: [{ key: 'plan', label: '我的计划', ic: 'doc', url: '/pages/salesplan/index' }, { key: 'bill', label: '待开票', ic: 'doc', url: '/pages/saleinvoice/index' }],
  keeper: [{ key: 'out', label: '待出库', ic: 'truck', url: '/pages/planexport/index' }, { key: 'miss', label: '资料缺项', ic: 'list', url: '/pages/planexport/index', go: 'fixcannot' }],
  purchase: [{ key: 'recon', label: '待对账', ic: 'doc', url: '/pages/settle/index' }, { key: 'ask', label: '询价', ic: 'ask', url: '/pages/aitrade/list' }],
  admin: []   // 问440／问444：运维不再有「AI 运行状态｜失败任务」两个入口
};
// 顶栏段：客户只留「问 AI」；只有五个内部岗位给三段，其余岗位（含读不到岗位）一律不给段（上游入口另有拦截）
function segsOf(role) {
  if (role === 'guest') return ['ask'];
  if (['boss', 'admin', 'keeper', 'purchase', 'sales'].indexOf(role) < 0) return [];
  return SEGS_ALL.slice();
}
// 问358：集采、本部的物采不做结算单对账，「待对账」入口去掉；问450（11-02）寄存货入口本版隐藏，只留询价
const ENTRY_PURCHASE_CSU = [{ key: 'ask', label: '询价', ic: 'ask', url: '/pages/aitrade/list' }];
function entriesOf(role, csu) { return ((role === 'purchase' && csu) ? ENTRY_PURCHASE_CSU : (ENTRY[role] || [])).map(function (x) { return Object.assign({}, x); }); }
// 四步小卡：只给「计划 → 审批 → 出库」「开票」这类本来就有明确步骤的单；其余单只出一个「去办」按钮（规格 二.3）
//   stuck＝卡住的那一步（高亮黄），它之前的步已完成（打勾）
const STEPS = {
  planapprove: { names: ['计划', '审批', '出库'], stuck: 1 },
  approve: { names: ['计划', '审批', '出库'], stuck: 1 },
  plan: { names: ['计划', '审批', '出库'], stuck: 0 },
  planexport: { names: ['下发', '出库', '客户签收'], stuck: 1 },
  saleinvoice: { names: ['开票信息', '开票', '寄出'], stuck: 0 },
  invoice: { names: ['收票', '核对', '核销'], stuck: 0 },
  // 2026-10-18 定稿 今天先办：库管入库四步（go＝服务端 qTodo 的 arrival）、物采询价三步（go 暂定 inquiry，服务端待办尚未出这一项）
  arrival: { names: ['到货', '拍单据', '填数', '入库确认'], stuck: 1 },
  inquiry: { names: ['发询价', '收报价', '选定'], stuck: 1 }
};
// 直达按钮文案（定稿 今天先办）：没有步骤小卡的卡按去向给不同文案，不再一律「去办」
const BTN = { pricing: '去定价', price: '去定价' };
function btnOf(go) { return BTN[go] || '去办'; }
function stepsOf(go) {
  const s = STEPS[go];
  if (!s) return null;
  return s.names.map(function (n, i) { return { n: n, st: i < s.stuck ? 'done' : i === s.stuck ? 'stuck' : 'todo' }; });
}
function nOf(t) { const n = Number(t && t.n); return n > 0 ? n : 0; }
function numText(n) { return n > 999 ? '999+' : String(n); }
// 有几件要办：各待办项件数之和（n 不是数字的项——如「—」读不到——不算，不拿它当 0 件）
function total(mine) { return (Array.isArray(mine) ? mine : []).reduce(function (a, t) { return a + nOf(t); }, 0); }
function greet(mine, name, hour, extra, now) {
  const n = total(mine) + (Number(extra) > 0 ? Number(extra) : 0);   // extra＝今天的提醒卡条数（三线合一组，页面传入）
  const h = typeof hour === 'number' ? hour : new Date().getHours();
  return { title: n > 0 ? '眼下 ' + numText(n) + ' 件要你办' : '眼下无事，有新的我盯着', sub: require('../../utils/greet.js').sentenceOf(String(name || ''), String(name || ''), h, now), n: n };
}
// 精选大卡：每条 n>0 的待办一张；标题＝待办名，单位／客户（取第一张单的 party）另起一行（问191 不用「·」串）；一行为什么办＝服务端 hint；点卡/步骤/按钮同一个去向
function cardsOf(mine, max) {
  const list = (Array.isArray(mine) ? mine : []).filter(function (t) { return t && nOf(t) > 0; });
  list.sort(function (a, b) { return (Number(b.weight) || 0) - (Number(a.weight) || 0); });
  return list.slice(0, max || 5).map(function (t, i) {
    const it = (t.items || [])[0] || {};
    const who = String(it.party || it.customer || '');
    const steps = stepsOf(t.go);
    return { key: String(t.go || '') + '|' + i, title: shortOf(t.label), who: who, n: nOf(t), why: String(t.hint || ''), steps: steps, btn: steps ? '' : btnOf(t.go), go: String(t.go || ''), i: i, src: t };
  });
}
// 入口胶囊角标：本岗待办里去向对得上的件数（对不上就不出角标，不猜）
function entryBadge(e, mine) {
  const gs = e.key === 'approve' ? ['planapprove', 'approve'] : e.key === 'plan' ? ['plan'] : e.key === 'bill' ? ['saleinvoice'] : e.key === 'out' ? ['planexport'] : e.key === 'miss' ? ['fixcannot'] : e.key === 'recon' ? ['settle'] : [];
  const n = (Array.isArray(mine) ? mine : []).reduce(function (a, t) { return gs.indexOf(t && t.go) >= 0 ? a + nOf(t) : a; }, 0);
  return n > 0 ? numText(n) : '';
}
function view(role, mine, name, hour, extra, csu) {
  const m = Array.isArray(mine) ? mine : [];
  const ent = entriesOf(role, csu).map(function (e) { return Object.assign(e, { badge: entryBadge(e, m) }); });
  return { greet: greet(m, name, hour, extra), entries: ent, cards: cardsOf(m), empty: total(m) + (Number(extra) > 0 ? Number(extra) : 0) === 0 };
}
// 问552（用户：在问 AI 点「我的计划」跳到计划页，没有返回问 AI）：从问 AI 往下一层必须能返回，所以不能清栈（switchTab 会把问 AI 页弹出栈）。
//   入口给的是逻辑页（如 /pages/salesplan/index），它在本岗可能被挂进某个页签槽（slotOf）：
//   ① 逻辑页本身不是真页签 → 直接 navigateTo 原页（salesplan／planapprove／settle 等原页都在 app.json 里，非页签页）；
//   ② 业务经理的真页签 planexport／add → 走早就有的非页签孪生页 pickup-tool／add-tool（navigateTo）；
//   ③ 其余真页签（看板、流水、我的、库管的出入库）没有孪生页：只能 switchTab——这一类返回问 AI 靠底栏「问 AI」，不是栈内返回，单列给审核。
//   纯函数：isTab(url) 由调用方传入（role.js isTabBarPage），返回 { fn, url, back }，back＝是否保留返回路径。
function routeFrom(role, logical, isTab) {
  const u = String(logical || '').split('?')[0];
  if (!u) return null;
  if (!isTab(u)) return { fn: 'navigateTo', url: u, back: true };
  if (role === 'sales' && u === '/pages/planexport/index') return { fn: 'navigateTo', url: '/pages/pickup-tool/index?from=ai', back: true };
  if (role === 'sales' && u === '/pages/add/index') return { fn: 'navigateTo', url: '/pages/add-tool/index?from=ai', back: true };
  return { fn: 'switchTab', url: u, back: false };
}
module.exports = { routeFrom, SEGS_ALL, ENTRY, STEPS, BTN, btnOf, segsOf, entriesOf, stepsOf, total, greet, cardsOf, entryBadge, view, numText };
