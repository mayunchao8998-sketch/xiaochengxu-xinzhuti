// 待办点进去跳哪儿：**全项目只留这一份**。
// 马超 2026-09-13：「你要确保每一个点击都要跳转到对应位置」。
// 之前三个页面各写一份（我的 / 结算 / 出入库），出入库那份少写了 saleinvoice 和两种审批，
// 业务经理点「销项发票还没开」毫无反应——同一件事写三遍，必然漏。
// 哪些页是 tabBar 页（必须用 switchTab）只认 role.js 那一份判定，这里不再自己列表——
// 2026-09-18 给「提货」开了 tabBar 槽，这里要是还写死，待办点过去就跳不动了。
const { isTabBarPage } = require('./role.js');
const { dropLocate } = require('./todolocate.js');   // 待办卡定位：跳转前落单号钥匙
const PAGE_OF = {
  plan:        '/pages/plan/index?pool=1&from=todo',      // 客户提的计划：直接进认领池（2026-09-24 C2 口径审核补：带 from=）
  planexport:  '/pages/planexport/index',                 // 提货/开结算单
  planapprove: '/pages/planapprove/index',                // 计划审批
  approve:     '/pages/approve/index',                    // 改单审批 / 人员注册审批
  losspending: '/pages/losspending/index',                // 2026-10-25 问108-30：亏损单等我放行（两类领导）
  settle:      '/pages/settle/index',                     // 跟建龙对结算、进项票
  saleinvoice: '/pages/saleinvoice/index',                // 销项发票回填
  invoice:     '/pages/invoice/index',                    // 进项发票核销（物采）
  binder:      '/pages/binder/index',                   // 月末装订清单（2026-09-18）
  // 核实到货：verify-sheet 弹层 2026-10-04 夜已删（D28）；服务端不再发这条待办，旧链接兜底仍指流水页
  verify:      '/pages/list/index',
  recon:       '/pages/import/index?recon=1',            // 库房台账对不上（2026-09-23 待办 4.3）：导入页上半段列着，就地处理
  custstock:   '/pages/list/index',                       // 问1184-03：寄存货页（pages/unitstock）已删，客户存货待办旧链接兜底落流水页（同 verify），不再落空
  salesfix:    '/pages/request/index?type=edit&fix=1',    // 2026-09-25 审核 5i 4-1d：补资料——落修改申请页，只摆司机那几格（带那一张的 id）
  fixcannot:   '/pages/detail/index',                     // 2026-09-25 审核 5i 4-1d：业务经理补不了——库管落那张出库单详情
  coverplan:   '/pages/detail/index',                     // 2026-09-25 返修 41：代办的客户计划——落那张计划详情（?plan=）
  inboundHold: '/pages/mine/index',                       // 2026-09-26 第 78 条：旧版登记待核——正路是宿主当场开弹层，这里兜底落待办卡所在页
  reqverify:   '/pages/reqverify/index',                 // 2026-09-25 审核 5ak 50b：结果未明，等运维核实（只运维，不进页签）
  auditMiss:   '/pages/reqverify/index?kind=auditMiss',  // 2026-09-27 T2：审计没写上——落同一页的「审计没写上」分组，只列这一组
  list:        '/pages/list/index'
};

// go：待办项的 go 值；ds：那张卡的 dataset（arrival 要用里面的日期跨度）
// 目标页就是当前页时，一步都不许跳（2026-09-20 查出的真 bug，通用闸、不是只修某一页）。
// 病根两处合起来：settle 页把 go:'settle' 的待办显示在自己页顶（settle:158 SETTLE_GO），
// 而下面那条「目标是本岗自己的页签页就 reLaunch」会把**他正看着的这一页整页重建**——
// 滚动位置丢了、展开态没了、列表回到顶部，**而他什么也没办成**。
// 撞 §0.5 铁律二「从哪来回哪去 —— 回到顶部＝不合格」。
// 放在最前面：switchTab / reLaunch / navigateTo 三条路都从这儿过，漏一条就还能把人原地弹一次。
// 问837：流水页的二级页（非页签，pgmod 从 pages/list 生成）；待办落流水一律走它，能返回来源页
const LIST_TWIN = '/pages/list-tool/index';
function _hereList() { return _here('/pages/list/index') || _here(LIST_TWIN); }
function _here(url) {
  try {
    const ps = (typeof getCurrentPages === 'function') ? getCurrentPages() : [];
    const cur = ps.length ? String(ps[ps.length - 1].route || '') : '';
    if (!cur) return false;
    return ('/' + cur) === String(url || '').split('?')[0];
  } catch (e) { return false; }   // 取不到页面栈就当"不是当前页"，宁可跳一次也不要点了没反应
}

// ★ 2026-09-20 审核定：跳转**必须有 fail 兜底**，不许静默。
// 病根实拍到了：落地页「登录/注册」点下去，屏幕「动一下、回来了」——跳转失败，而没人接住那个 fail。
// 微信这三个跳转 API 失败时**不抛异常、不报错、什么都不发生**：页面栈满 10 层、目标页 json 写错、
// tabBar 页误用 navigateTo，都是这个样子。人看到的就是「点了没反应」，而他只会以为是自己手机卡。
// 规矩：**能让人卡住的跳转，失败时必须说一句话**。说的内容照 §0.4：告诉他现在怎么办，不是报错码。
// 2026-10-04 夜（V1-4 客户端第 2 件）：不再直接 wx[fn]，委托 utils/go.js 的统一导航器——
//   栈满（10 层）navigateTo 降级 redirectTo 同一页（go.js 现成那一套，不另造第二套栈策略）；
//   失败提示不带内部地址（hideUrl）；失败时本页不动、定位钥匙留着（下次进目标页照样定位）。
//   连续双击：跳转在途时（成功或失败回来之前，最多 1.5 秒）再点不再压栈。
let _busyAt = 0;
function _busy() { return _busyAt && Date.now() - _busyAt < 1500; }
function _nav(fn, url, what) {
  // 2026-10-04 乙组 E10（台账 V14-P07）：改走 go.js——navigateTo 栈满时 redirectTo 同一页，失败出 hard 档弹框（不再各写一份）
  _busyAt = Date.now();
  require('./go.js').go(fn, url, { what: what || '这一页', hard: true, hideUrl: true,
    ok: function () { _busyAt = 0; },
    fail: function (err) { _busyAt = 0; console.error('[todonav] ' + fn + ' 失败', url, err); } });
}

// 2026-10-05 wfc（「其他环节待办」乱跳，审核定）：别人那一环的卡、或目标页对本岗不是能办的那一页——不进办理页，落「能看那几笔」的地方。
// 依据：Codex 操作逻辑路径表-20260927:8「待办卡 → 详情页」；完整操作逻辑与人为容错方案-20260923 :42、:65、:118「不要让用户在无权限页面间来回跳」。
// 病根：领导的 planapprove 挂在物理槽 /pages/planexport/index（utils/slot.js），go='planexport' 的卡一点就落「待审批」；
//       go='plan' 对非业务经理 / 运维落到提计划表单（plan/index.js isSalesRole 之外只剩表单）。
// 不变：到货通知单 / 销项票 / 进项票 / 结算四条照旧（宿主就地开弹层或原页）；业务经理的 planexport 照旧进 pickup-tool。
const VIEW_KEEP = { arrival: 1, saleinvoice: 1, invoice: 1, settle: 1 };
function _viewOnly(g, ds) {
  if (VIEW_KEEP[g]) return false;
  const p0 = String(PAGE_OF[g] || '').split('?')[0];
  if (!p0) return false;
  const R = require('./role.js'), role = R.getRole ? String(R.getRole() || '') : '';
  if (p0 === '/pages/planexport/index' && role === 'sales') return false;
  if (ds && (ds.other === '1' || ds.other === 1 || ds.other === true)) return true;
  if (g === 'plan' && role !== 'sales' && role !== 'admin') return true;
  let lg = p0;
  try { const S = require('./slot.js'); if (S && S.logicalOf) lg = S.logicalOf(p0, role); } catch (e) {}
  return lg !== p0;   // 物理槽此刻代表本岗另一个逻辑页（领导的 planexport＝待审批）
}
// 单张：直接开那一张详情（单据 ?id= / 计划 ?plan=）；多张：单据落定位钥匙去流水页，计划退到流水页
function _goView(ds) {
  const all = (ds && Array.isArray(ds.items)) ? ds.items : [];
  const its = all.filter(function (x) { return x && x._id; });
  const n = Number(ds && ds.n) || all.length;
  if (n === 1 && its.length === 1) {
    const it = its[0];
    _nav('navigateTo', '/pages/detail/index?' + (it.plan ? 'plan=' : 'id=') + encodeURIComponent(String(it._id)), '单据详情');
    return true;
  }
  if (!all.some(function (x) { return x && x.plan; })) dropLocate('list', all, n);
  if (_hereList()) return false;
  _nav('navigateTo', LIST_TWIN, '流水页');   // 问837：流水二级页，左上返回回来源页
  return true;
}

function goTodo(go, ds) {
  const g = String(go || '');
  if (!g) return false;
  if (_busy()) return false;   // 2026-10-04 夜（V1-4 第 2 件）：上一下还在跳，连点不重复压栈
  // 待办卡定位（2026-09-19）：先把这批单号落进本地钥匙，目标页 onShow 自己取。
  // arrival 那条是按日期段定位（openDocRange），不走单号，故排除；其余按单号的都落。
  // 没单号的（改单/注册审批 items 为空）dropLocate 内部会自动跳过。
  // 2026-10-06 wfr B6：待审计划卡现在带计划号（服务端 items）——单张时高亮那一张后接着进详情（Codex 路径表:8「待办卡 → 详情页」）；多张照旧筛出这几笔
  if (g !== 'arrival') dropLocate(g, ds && ds.items, ds && ds.n, g === 'planapprove' && Number(ds && ds.n) === 1);
  // 到货通知单（2026-09-20）：**正路是宿主页当场开 components/arrival-sheet**（点开就是这件事本身），
  // 宿主在调用 goTodo 之前就拦掉了，所以正常情况下根本走不到这里。
  // 走到这里 = 有哪个页面渲染了待办卡却没接住 arrival。**那就退回改之前的老行为**：
  // 落 openDocRange 钥匙 + 去流水页展开「按日导单」——接不住就跟以前一模一样，能办事。
  // **不许在这里写「请到 XX 页点开」**：§0.4「凡是出现『请到 XX 页』都是没干完活」，
  // 而且那比老行为更糟——老行为至少跳过去还能办成，指路是让他自己再找一遍。
  // 真正的防线是 preflight 第二十五条：渲染待办卡的页面必须拦下 arrival，第四个页面挂上来当天就红。
  if (g === 'arrival') {
    const rg = (ds && (ds.from || ds.to)) ? { from: ds.from || '', to: ds.to || '' } : 1;
    try { wx.setStorageSync('openDocRange', rg); } catch (e) {}
    _nav('navigateTo', LIST_TWIN, '流水页');   // 问837
    return true;
  }
  // 2026-09-25 审核 5i 4-1d：补资料 / 补不了是按张的事——直接开那一张（多张时开最早的一张，办完回来待办里接着是下一张）
  if (g === 'salesfix' || g === 'fixcannot' || g === 'coverplan') {
    const it = ((ds && ds.items) || [])[0] || {};
    if (!it._id) { wx.showToast({ title: '该待办暂无处理入口', icon: 'none' }); return false; }
    _nav('navigateTo', g === 'salesfix' ? PAGE_OF.salesfix + '&id=' + it._id : (g === 'coverplan' ? PAGE_OF.coverplan + '?plan=' + it._id : PAGE_OF.fixcannot + '?id=' + it._id), g === 'salesfix' ? '修改申请页' : '单据详情');
    return true;
  }
  if (_viewOnly(g, ds)) return _goView(ds);   // 2026-10-05 wfc：别人那一环 / 本岗办不了的页——落详情或流水页（见 _viewOnly）
  {
    // 2026-10-05 wr1（返回恢复，审核定）：注册 / 改单审批、核实件——目标页已在栈里就不再压一层：栈顶就地重定位，栈下退回那一层
    if ((g === 'approve' || g === 'reqverify') && require('./go.js').reuseInStack(PAGE_OF[g], g === 'reqverify' ? function (pg) { return !(pg.data && pg.data.am); } : null)) return true;
    // 他已经在目标页上了：不跳。跳了只会把他正在看的这一页重建一遍，而事情一件没办成。
    if (_here(PAGE_OF[g]) || (String(PAGE_OF[g]).split('?')[0] === '/pages/list/index' && _hereList())) return false;
    // switchTab 带不了参数：要带的先落本地，目标页 onShow 自己取（planexport 的 oid 就走这条）
    const p0 = String(PAGE_OF[g] || '').split('?')[0];
    // 2026-09-24 C2 口径审核 2（R12）：业务经理的「提货」不是页签——开单 / 补司机 / 锁货待提进非页签工具页 pickup-tool（planexportFocus 钥匙照样取）
    if (p0 === '/pages/planexport/index' && require('./role.js').getRole() === 'sales') {
      const ps = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
      const fromKey = ps.length ? String(ps[ps.length - 1].route || '').split('/')[1] || 'mine' : 'mine';
      _nav('navigateTo', '/pages/pickup-tool/index?from=' + (fromKey === 'list' ? 'list' : 'mine'), '提货开单页'); return true;
    }
    if (p0 === '/pages/list/index') { _nav('navigateTo', LIST_TWIN, '流水页'); return true; }   // 问837：目标是流水的都走二级页
    if (p0 && isTabBarPage(p0)) { _nav('switchTab', p0, '这一页'); return true; }
    // 2026-09-24 C2（存疑定，地图 R11）：目标是本岗自己的页签（逻辑页，可能挂在别的槽里）——按页签进，不 navigateTo
    if (p0 && require('./role.js').tabsOf(require('./role.js').getRole()).some(t => t.path === p0)) { require('./go.js').goTab(p0); return true; }
  }
  const url = PAGE_OF[g];
  if (!url) {                                   // 没登记的 go：宁可说一声，也不能点了没反应
    wx.showToast({ title: '该待办暂无处理入口', icon: 'none' });
    console.error('待办 go 没有对应页面：', g);
    return false;
  }
  // 走查 R12 原来：目标是本岗自己的（假）页签页时用 reLaunch，不出返回箭头。
  // 2026-09-23 待办 2.1（C 方案六 + 审核定：假页签切换机制保留，待办跳转这一处改）：从待办点进去办事，要能返回待办——
  // 一律 navigateTo，不清栈。真页签（tabBar.list 里的）上面已经走 switchTab 了。
  _nav('navigateTo', url, '这一页');
  return true;
}

module.exports = { goTodo: goTodo, PAGE_OF: PAGE_OF };
