// C2 槽位（2026-09-24，路由表-C2-v2 主稿 §一-①②、§二；开工前须知 §一-7）
// 全站唯一的「逻辑页 ↔ 物理槽」对照。微信真页签只有 app.json tabBar.list 那五个（stock / add / list / planexport / mine），
// 别的岗位的「页签」（审批、计划、结算、客户三格）挂在这五个槽里，以组件形式出现；页签外观（名称、图标、顺序）一个不动（ROLE_TABS 冻结）。
// 守卫、底栏高亮、AI 入口、待办跳转、分享菜单一律先 logicalOf(route) 再判，别再按物理路径认人。
//
// resolve(role)：按服务端核准身份（运维预览用预览角色）算这一岗的「逻辑页 → 槽」；
// ready：身份核准之前为 false——槽位页 onShow 先看它，没好只出 brandload，守卫不弹。

// 每岗「逻辑页 → 物理槽」。不在表里的逻辑页 = 原生（逻辑页就是物理页）
const SLOT_OF = {
  boss:     { '/pages/planapprove/index': '/pages/planexport/index' },
  purchase: { '/pages/settle/index': '/pages/add/index' },
  sales:    { '/pages/salesplan/index': '/pages/planexport/index' },
  guest:    { '/pages/customer/index': '/pages/stock/index', '/pages/plan/index': '/pages/add/index', '/pages/myplan/index': '/pages/list/index' },
  keeper:   {},
  admin:    {},
  wenxi:    {}   // 闻喜库不进槽：wxtask 原页，底栏照旧 reLaunch
};

// 已经做成槽内模块、可以真的切过去的逻辑页（C2 分批落地：没落的照旧走原页 reLaunch，底栏外观不变）
// 2026-09-24 C2 第 3 块：客户现货先落地（stock 槽挂 components/pg-spot）；其余等外壳模块做完再逐个打开
const LIVE = { '/pages/customer/index': true,
  // 2026-09-24 C2 批 3-7：外壳（utils/slothost.js）+ 模块（lab/pgmod.py 生成）落地，逐个打开
  '/pages/planapprove/index': true, '/pages/salesplan/index': true,   // planexport 槽：领导审批、业务经理计划
  '/pages/plan/index': true, '/pages/settle/index': true,             // add 槽：客户提计划、物采结算
  '/pages/myplan/index': true };                                      // list 槽：客户我的计划

let _ready = false, _role = '';
function norm(p) { p = String(p || ''); return p.charAt(0) === '/' ? p.split('?')[0] : '/' + p.split('?')[0]; }
function mapOf(role) { return SLOT_OF[role] || {}; }
function resolve(role) { _role = String(role || ''); _ready = !!_role; return { role: _role, map: mapOf(_role) }; }
function ready() { return _ready; }
function reset() { _ready = false; _role = ''; }
function roleNow() { return _role; }
// 逻辑页落在哪个槽（没落地 / 不进槽的原样返回）
function slotOf(logical, role) {
  const l = norm(logical), m = mapOf(role === undefined ? _role : role);
  return (m[l] && LIVE[l]) ? m[l] : l;
}
// 这个物理页此刻代表哪个逻辑页（给守卫 / 高亮 / AI 入口用）
function logicalOf(route, role) {
  const r = norm(route), m = mapOf(role === undefined ? _role : role);
  const ks = Object.keys(m);
  for (let i = 0; i < ks.length; i++) if (m[ks[i]] === r && LIVE[ks[i]]) return ks[i];
  return r;
}
function isLive(logical) { return !!LIVE[norm(logical)]; }
function setLive(logical, on) { if (on) LIVE[norm(logical)] = true; else delete LIVE[norm(logical)]; }

module.exports = { SLOT_OF: SLOT_OF, resolve: resolve, ready: ready, reset: reset, roleNow: roleNow, slotOf: slotOf, logicalOf: logicalOf, isLive: isLive, setLive: setLive };
