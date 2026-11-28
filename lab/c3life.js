// c3life · 2026-09-28 代码：C3 补演练（d462～d465）共用——七个父列表按真生命周期走：
//   onLoad(?locate=单号) → onShow（取钥匙）→ load（云调用喂桩）→ 高亮 → 350ms 后 navigateTo 详情 → 返回（出栈 + onShow）。
// 栈用 navsim（照微信真规则），断言一律看最终栈和页面 data，不看「调没调过」。
const path = require('path');
const { mkPage, ROOT } = require('./mpload');
const sim = require('./navsim').install(globalThis.wx);
const TL = require(path.join(ROOT, 'utils', 'todolocate.js'));
const scrolls = [], toasts = [];
globalThis.wx.pageScrollTo = o => { scrolls.push(o && o.selector); };
globalThis.wx.showToast = o => { toasts.push(o && o.title); };
let ME = null;
globalThis.wx.cloud.callFunction = async () => ({ result: { ok: true, data: { user: ME } } });
const wait = ms => new Promise(r => setTimeout(r, ms));
const CODE = 'JH-20260928-001';
const T = '2026-09-28 10:00';
// 每页：岗位、云调用桩、列表取法、详情参数。opt：has=false 目标单库里没有；done=true 目标单还在库里但已处理（各页「已处理」的真实形态见 DONE）
const tg = (o, x) => o.has ? [Object.assign({ _id: 'p1', schemeCode: o.code || CODE, createTime: T, rows: [], trucks: [] }, x)] : [];
const other = x => [Object.assign({ _id: 'p0', schemeCode: 'JH-X', createTime: T, rows: [], trucks: [] }, x)];
const PAGES = {
  plan: { role: 'guest', q: 'plan=p1',
    data: (o, a) => a === 'myPlans' ? other({ status: 'pending' }).concat(tg(o, { status: o.done ? 'canceled' : 'pending' })) : [],
    list: p => (p.data.plans || []).map(x => x.schemeCode) },
  planapprove: { role: 'boss', q: 'plan=p1',
    data: (o, a, d) => a !== 'qPlans' ? [] : d.status === 'pending' ? other({ status: 'pending' }).concat(o.done ? [] : tg(o, { status: 'pending' }))
      : d.status === 'approved' && o.done ? tg(o, { status: 'approved', code: 'TH-1' }) : [],
    list: p => (p.data.list || []).map(x => x.schemeCode) },
  planexport: { role: 'keeper', q: 'plan=p1',
    data: (o, a, d) => a === 'qPlans' && d.status === 'approved' ? other({ code: 'TH-X', status: 'approved' }).concat(tg(o, { code: 'TH-1', status: 'approved', saleSettled: !!o.done })) : [],
    list: p => (p.data.list || []).concat(p.data.lockedList || []).map(x => x.schemeCode) },
  approve: { role: 'boss', q: 'plan=p1',
    data: (o, a, d) => a === 'qPlans' && d.status === 'pending' ? other({}).concat(o.done ? [] : tg(o, {}))
      : a === 'qPlans' && d.status === 'approved' && o.done ? tg(o, { status: 'approved' })
      : a === 'listRequests' && d.status === 'pending' ? [{ _id: 'q0', kind: 'order', type: 'edit', orderCode: 'CK-X', orderId: 'o0', status: 'pending' }].concat(o.reqs || [])
      : a === 'qTempGrants' ? null : [],
    list: p => (p.data.plans || []).map(x => x.schemeCode).concat((p.data.reqs || []).map(x => x.code)) },
  // 10-04 1a06e94：custstock 页撤销（入口落单位寄存货，该页无定位/通知列表），七类列表→六类
  salesplan: { role: 'sales', q: 'plan=p1',
    data: (o, a, d) => a !== 'qPlans' ? [] : d.status === 'customer_submitted' ? other({ status: 'customer_submitted' }).concat(o.done ? [] : tg(o, { status: 'customer_submitted' }))
      : d.status === 'pending' && o.done ? tg(o, { status: 'pending', salesOpenid: 'o-me' }) : [],
    list: p => (p.data.pool || []).concat(p.data.mine || []).map(x => x.schemeCode || x.code) },
  myplan: { role: 'guest', q: 'plan=p1',
    data: (o, a) => a === 'myPlans' ? other({ status: 'pending' }).concat(tg(o, { status: o.done ? 'rejected' : 'pending' })) : (a === 'qCompanyStaff' ? null : []),
    list: p => (p.data.plans || []).map(x => x.code) }
};
// 「已处理」在各页的真实形态（done=true 时造的）
const DONE = { plan: '计划已取消（客户自己的计划列表不分段，照样列出）', planapprove: '计划已批准（只在「已处理」里）', planexport: '已开销售结算单（在「已完成」段，不在待导出/已锁两段）',
  approve: '计划已批准（待办里没有，只在「已处理」页签）', salesplan: '已报领导（移出计划池，进「我的计划」）', myplan: '计划被驳回（在「已完成」段）' };
// 开一页：opt = { has, code, reqs, doneHere, query }
function open(pg, opt) {
  const c = PAGES[pg]; opt = Object.assign({ has: true }, opt || {});
  ME = { _id: 'u-me', _openid: 'o-me', name: '甲', role: c.role, status: 'active', company: '甲公司', companyKey: '甲公司' };
  globalThis.wx._store.user_role = c.role;
  const calls = [];
  const p = mkPage('pages/' + pg + (pg === 'planapprove' ? '/logic.js' : '/index.js'), { call: async (a, d) => { calls.push(a); return c.data(opt, a, d || {}); }, alert() {}, me: ME });
  p.selectComponent = () => null;
  p.__calls = calls; p.__opt = opt;
  return p;
}
// 冷启动：栈 [父列表]，onLoad(query) + onShow，等高亮和定时跳转
async function launch(pg, opt, query) {
  const p = open(pg, opt);
  sim.set(['/pages/' + pg + '/index']);
  p.onLoad && p.onLoad(query || { locate: encodeURIComponent((opt && opt.code) || CODE) });
  p.onShow && p.onShow();
  await wait(450); await sim.settle();
  return p;
}
// 返回：详情出栈，父列表 onShow（真机返回只触发 onShow）
async function back(p) {
  const n0 = sim.log.length;
  if (sim.stack.length > 1) sim.stack.pop();
  p.onShow && p.onShow();
  await wait(450); await sim.settle();
  return sim.log.slice(n0);
}
const navs = (from) => sim.log.slice(from || 0).filter(r => r.fn === 'navigateTo');
const want = (pg) => '/pages/detail/index?' + PAGES[pg].q + '&from=' + pg;
function reset() { globalThis.wx._store = {}; sim.heal(); sim.set([]); scrolls.length = 0; toasts.length = 0; }
function stop(p) { try { p.onHide && p.onHide(); p.onUnload && p.onUnload(); } catch (e) {} }
module.exports = { sim, TL, PAGES, DONE, CODE, open, launch, back, navs, want, reset, stop, wait, scrolls, toasts, ROOT };
