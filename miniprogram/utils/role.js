// 角色：决定这个人进来能看到哪几个页签
const KEY = 'user_role';

const ROLE_NAME = {
  boss:     '领导',
  keeper:   '库管',
  purchase: '物采',
  sales:    '业务经理',
  admin:    '运维',
  guest:    '客户',
  wenxi:    '闻喜库'
};

const ROLE_DESC = {
  boss:     '查看经营看板、流水与库存余量，审批注册与单据修改作废申请（不参与结算录入）',
  keeper:   '管实物：登记入库、导提货单发库房、上传库房盖章出库单核定实发吨数；进出流水都能看',
  purchase: '对建龙：提货申请、指导价与厂库存录入、发货表核对、结算单回填、进项发票；只看进货流水',
  sales:    '对客户：计划单导入、出库与直发、报价与销售结算、销项发票、回款；流水全看，待办只列自己的',
  admin:    '系统运维岗，管小程序不参与公司业务；为排查问题保留全部功能访问，仅限指定账号',
  guest:    '只看各规格现货结存，不涉及金额、流水与客户信息',
  wenxi:    '承岳库房：接收提货申请单通知，按车上传盖章提货单、章面、车头与车尾照片；不涉及金额与流水'
};

// ── 页签定义 ──────────────────────────────────────────────
// 2026-09-10 C-19 页面重排。每个角色只看自己那条链。
//
// app.json tabBar.list 只能放 2–5 项（微信硬限），目前四项：
//   stock(看板)、add(入库)、list(流水)、mine(我的)
// 这四个页面支持 wx.switchTab；其余页面充当"页签"时用 wx.reLaunch，
// 并在 wxml 里手动引入 custom-tab-bar 组件。
//
// isTabBarPage() 导出给 custom-tab-bar 判断走哪条导航路径。

const T = {
  // ─ 原有（在 tabBar.list 里，支持 switchTab）─
  board:     { path: '/pages/stock/index',       text: '看板',     icon: 'board' },
  add:       { path: '/pages/add/index',         text: '入库',     icon: 'add' },
  // 2026-10-04 用户定 A：库管「提货」「入库」合成一个页签「出入库」，页内分段 提货｜入库；入库页(alt)也亮这一格
  inout:     { path: '/pages/planexport/index',  alt: '/pages/add/index', text: '出入库', icon: 'inout' },
  flow:      { path: '/pages/list/index',        text: '流水',     icon: 'list' },
  settle:    { path: '/pages/settle/index',      text: '结算',     icon: 'settle' },
  mine:      { path: '/pages/mine/index',        text: '我的',     icon: 'mine' },

  // ─ C-19 新增（不在 tabBar.list，用 reLaunch 导航）─
  approve:   { path: '/pages/planapprove/index', text: '审批',     icon: 'approve' },
  salesplan: { path: '/pages/salesplan/index',   text: '计划',     icon: 'plan' },
  spot:      { path: '/pages/customer/index',    text: '现货',     icon: 'spot' },
  planEntry: { path: '/pages/plan/index',        text: '提计划',   icon: 'plan' },
  myplan:    { path: '/pages/myplan/index',      text: '我的计划', icon: 'myplan' },
  wxtask:    { path: '/pages/wxtask/index',      text: '提货任务', icon: 'wxtask' }
};

// 2026-09-10 C-19 页面重排后的页签。
// 原则：每个人打开只看见自己那条链；撤下的页面先从页签摘掉、代码不删，跑两周再删。
const ROLE_TABS = {
  // 领导：审批（节点卡+批准驳回）、看板、流水、我的
  boss:     [T.approve, T.board, T.flow, T.mine],
  // 库管：看板、出入库（提货＝待导出+节点卡，不显示单价｜入库＝一键导入+到货核实，页内分段）、流水、我的
  // 2026-09-18 马超定（走查 D1）：加回「流水」——到货通知单、核实到货这些待办都跳流水页
  //   （「待补磅单」相关显示 2026-09-19 按用户要求撤除，数据字段保留）
  keeper:   [T.board, T.inout, T.flow, T.mine],
  // 物采：看板、结算、流水、我的
  // 2026-09-11 马超定：把「入库」从页签挪进结算页的入口卡，看板还给他。
  // 入库是低频动作（到货才录），看板是天天要看的；页签位置该给高频的那个。
  purchase: [T.board, T.settle, T.flow, T.mine],
  // 业务经理：看板、计划（计划池+我的计划+录入）、流水、我的
  // 2026-09-11 补回流水：C-19 页面重排时漏掉了，而这一岗的职责说明里明写着
  // 「…回款；只看出货流水」——没有流水页签，他根本找不到自己的单子。
  sales:    [T.board, T.salesplan, T.flow, T.mine],
  // 运维：保留全量访问，方便排查
  admin:    [T.board, T.add, T.flow, T.mine],
  // 客户：现货、提计划、我的计划（每张卡带节点）
  // 2026-09-23 待办 0.2：Codex 09-22 加的 T.custstock 页签撤回（用户定 D2），客户从首页页内入口进存货页
  guest:    [T.spot, T.planEntry, T.myplan],
  // 闻喜库：只留提货任务一页（马超 2026-09-11：「闻喜库只留这个就行」）。
  // 那页顶上自带「待上传 / 已完成 / 库存」三段，看余量用它；原来第二个页签「库存」
  // 打开的是客户的现货页（带提计划、锁货锁价入口），闻喜库用不上，已拿掉。
  wenxi:    [T.wxtask]
};

// app.json tabBar.list 注册的页面路径（支持 switchTab 的那四个）
var _tabBarSet = null;
function _getTabBarSet() {
  if (!_tabBarSet) {
    _tabBarSet = {
      '/pages/stock/index': true,
      '/pages/add/index': true,
      // 2026-09-18 用户拍板：第 5 个槽给库管的「提货」——它原来走 reLaunch，整页重建，
      // 每次切都闪一下；注册进 tabBar.list 后走 switchTab，页面常驻不重建。
      // 微信硬限 5 项，已满；以后要换页面，改这里和 app.json 两处，分流逻辑不用动。
      '/pages/planexport/index': true,
      '/pages/list/index': true,
      '/pages/mine/index': true
    };
  }
  return _tabBarSet;
}

// 判断一个路径是否在 tabBar.list 里（决定用 switchTab 还是 reLaunch）
function isTabBarPage(path) {
  return !!_getTabBarSet()[path];
}

// 所有角色的页签页路径并集（路由守卫用：只拦页签页，不拦子页面）
var _allTabPaths = null;
function allTabPaths() {
  if (!_allTabPaths) {
    var s = {};
    var roles = Object.keys(ROLE_TABS);
    for (var i = 0; i < roles.length; i++) {
      var tabs = ROLE_TABS[roles[i]];
      for (var j = 0; j < tabs.length; j++) {
        s[tabs[j].path.replace(/^\//, '')] = true;
      }
    }
    _allTabPaths = Object.keys(s);
  }
  return _allTabPaths;
}

function getRole() {
  // 默认给普通业务角色，别默认 admin——否则登录判定还没回来时会先闪一下最全的页签。
  // 真实角色在启动页 fetchMe 后由 setRole 覆盖；数据与写操作一律以服务端按 openid 认的角色为准。
  return wx.getStorageSync(KEY) || 'keeper';
}

function setRole(r) {
  wx.setStorageSync(KEY, r);
}

// 运维「我的 → 切换页签视图」用的预览标记。
const PKEY = 'role_preview';
function setPreview(on) {
  if (on) wx.setStorageSync(PKEY, 1); else wx.removeStorageSync(PKEY);
  // 2026-09-24 设计预跑 #208（清单 43）：切预览 / 退预览清提交编号、本机意图（晚 require，免得和 api.js 绕成环）
  try { require('./submitFlow.js').clearFlow(); require('./intent.js').clearAll(); } catch (e) {}
}
function isPreview() { return !!wx.getStorageSync(PKEY); }
// 取待办时带上正在看的岗位：运维切了视角，服务端按这个岗位分「我的待办」；没切就不带（服务端只对运维认它）
function todoArg() { return isPreview() ? { as: getRole() } : {}; }

function tabsOf(role) {
  // 认不出的角色退回库管，不再默认给权限最全的运维页签
  return ROLE_TABS[role] || ROLE_TABS.keeper;
}

// 这个角色能不能进这个页面（页签级判定）
function canVisit(role, path) {
  return tabsOf(role).some(function(t) { return t.path === path; });
}

// 页面级岗位闸（2026-09-18 走查 ⑫-1）：非页签页也要自己判一次岗位。
// 原来只有页签页在 app.js 里被拦，子页面靠「入口不给」防守——但分享卡片、小程序码、
// 待办跳转、手打 URL 都能绕过入口。服务端那层仍然是最终防线，这里是不让人先看见半页数据。
// 用法：onLoad 里 `if (!R.guardPage(['sales'])) return;`
function guardPage(allowed) {
  const r = getRole();
  if ((allowed || []).indexOf(r) >= 0 || r === 'admin') return true;
  try { wx.showToast({ title: '这一页不归你的岗位', icon: 'none' }); } catch (e) {}
  const tabs = tabsOf(r);
  const home = (tabs && tabs[0] && tabs[0].path) || '/pages/welcome/index';
  setTimeout(function () { wx.reLaunch({ url: home }); }, 600);
  return false;
}

// 三个业务岗的判定。页面里一律调这几个，别再散着写 r === 'keeper' || r === 'admin'。
// 不传参就取本地角色；服务端仍会按 openid 再判一次，这里只管界面显不显示。
//
// **三个岗各干各的，互不兼任（2026-08-30 用户定：「库管还是干库管的活儿」）**，
// 跟云函数那边一条线。临时顶班走运维账号，不靠让某个岗兼别人的活。
function isKeeper(r)   { r = r || getRole(); return r === 'keeper'   || r === 'admin'; }
function isPurchase(r) { r = r || getRole(); return r === 'purchase' || r === 'admin'; }
function isSales(r)    { r = r || getRole(); return r === 'sales'    || r === 'admin'; }
// 三个业务岗中的任意一个（领导和客户不算）
function isStaff(r)    { r = r || getRole(); return ['keeper', 'purchase', 'sales', 'admin'].indexOf(r) >= 0; }

module.exports = {
  setPreview: setPreview, isPreview: isPreview, todoArg: todoArg, getRole, setRole, tabsOf, canVisit, guardPage,
  isKeeper, isPurchase, isSales, isStaff, isTabBarPage, allTabPaths,
  ROLE_NAME, ROLE_DESC, ROLE_TABS };
