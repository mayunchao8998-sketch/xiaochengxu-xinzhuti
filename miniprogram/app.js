// app.js
App({
  globalData: {
    prefill: null,   // 从结算单跳过来补录时，预填的数据放这儿
    me: null
  },

  onLaunch: function () {
    // R14：系统内存告警 → 全站切 .lite（页面根 class 与组件 data 里的 lite 一起翻）
    try { wx.onMemoryWarning && wx.onMemoryWarning(() => GUARD.goLite && GUARD.goLite()); } catch (e) {}
    if (!wx.cloud) {
      console.error("请使用 2.2.3 或以上的基础库以使用云能力");
      return;
    }
    wx.cloud.init({ traceUser: true });
    // 注册状态的判断放在启动页 pages/welcome 里做；全局登录闸见下方
    // 2026-09-27 审核 5es / 5ev 第 82 条①：强制更新——新版下好就弹，只有「重启」，不给跳过；基础库不支持就什么都不做（靠服务端 newGate 拒写）
    if (!wx.canIUse('getUpdateManager')) return;
    const um = wx.getUpdateManager();
    this._um = um;
    um.onUpdateReady(() => { this._upd = 'ready'; this._askRestart(); });
    um.onUpdateFailed(() => {
      wx.showModal({ title: '新版本下载失败，请删除小程序后重新打开', showCancel: false, confirmText: '知道了' });
    });
  },

  // 切后台回来仍弹（被系统关掉的也再弹）
  onShow: function () {
    if (this._upd === 'ready') this._askRestart();
  },

  _askRestart: function () {
    if (this._updShowing) return;
    this._updShowing = true;
    wx.showModal({
      title: '新版本已准备好，重启后使用', showCancel: false, confirmText: '重启',
      success: (res) => {
        this._updShowing = false;
        if (res.confirm) { if (this._um) this._um.applyUpdate(); }
        else this._askRestart();
      },
      fail: () => { this._updShowing = false; }
    });
  }
});

// 全局登录闸：任何页面一显示就校验身份，未注册或未通过审批的一律弹回欢迎页。
// 这样即便有人拿到分享卡片 / 小程序码直达某个内页、绕过启动页，也进不了面板——
// 「只有注册并审批通过的人才能进」这条从根上落到每一页，而不是只靠启动页那一道。
// 只有欢迎页与注册页豁免（它们本身就是闸口）。
// 网络不可达时保持现状：既不误踢已启用用户，也不放行未注册者（见 utils/user.js 的 undefined 语义）。
var GUARD = { _at: 0 };
(function () {
  // 欢迎页、落地页、注册页、协议页豁免：都是登录前就要能看的（落地页只有品牌介绍+登录入口、无库存内容），
  // 否则未注册者一进落地页就被踢回欢迎页 → 又跳落地页，死循环；点协议同理会被踢回。
  const EXEMPT = { 'pages/welcome/index': 1, 'pages/browse/index': 1, 'pages/register/index': 1, 'pages/agreement/index': 1 };
  const MOTION_CLS = require('./utils/lite.js').motionCls();   // 问1024-02：动效档类名（mo-mid／mo-low／''）
  let LITE = require('./utils/lite.js').lite();   // P084：降级判定全站一处（utils/lite.js），这里取一次注入
  const nativePage = Page;
  // R14：内存告警 → 全站 .lite。登记存活的页面和组件，告警时一起翻 data.lite；此后新建的也读到 LITE=true
  const LIVE_INST = new Set();
  GUARD.goLite = function () {
    if (LITE) return;
    LITE = true;
    LIVE_INST.forEach(function (inst) { try { inst.setData({ lite: true }); } catch (e) {} });
  };
  const MOTION = require('./utils/motion.js');
  Page = function (opts) {
    const _onShow = opts.onShow;
    const _onHide = opts.onHide;
    const _onUnload = opts.onUnload;

    // 全局动效挂在这儿：光斑跟倾斜（L7）+ 切页签的进页转场（T1）。
    // 分散到 30 个页面里写，迟早漏几个，监听器忘了关还一直耗电。
    opts.onHide = function () {
      try { MOTION.leave(); } catch (e) {}
      if (_onHide) return _onHide.apply(this, arguments);
    };
    opts.onUnload = function () {
      LIVE_INST.delete(this);
      this._alive = false;   // 页面已销毁，下面的 setData 保护会静默跳过后续异步回调
      try { MOTION.leave(); } catch (e) {}
      if (_onUnload) return _onUnload.apply(this, arguments);
    };

    opts.onShow = function () {
      LIVE_INST.add(this);
      var SHARE_TIMELINE = { 'pages/welcome/index': 1, 'pages/browse/index': 1, 'pages/register/index': 1, 'pages/agreement/index': 1 };
      // 11-11 问971 用户定：下表只关朋友圈，转发开，卡片走全局兜底
      var SHARE_HIDE = { 'pages/profit/index': 1, 'pages/settle/index': 1, 'pages/climit/index': 1, 'pages/report/index': 1,
        'pages/sfc/index': 1, 'pages/invoice/index': 1, 'pages/saleinvoice/index': 1, 'pages/prices/index': 1,
        'pages/detail/index': 1, 'pages/list/index': 1, 'pages/approve/index': 1, 'pages/aistats/index': 1,
        // 2026-09-18 走查补：看板是全项目金额最密的一页，台账、当日进货、厂库存同理，都不外发
        'pages/stock/index': 1, 'pages/inventory/index': 1, 'pages/dayin/index': 1, 'pages/millstock/index': 1 };
      let route = (this && this.route) || '';
      if (!route) {
        const ps = getCurrentPages();
        route = ps.length ? ps[ps.length - 1].route : '';
      }
      try { MOTION.enter(this, route); } catch (e) { /* 动效失败绝不影响页面本体 */ }
      try { require('./utils/bookepoch.js').onShow(this, route); } catch (e) { /* 问1300-06：换账后各页重取；失败不影响页面本体 */ }
      // 开启右上角「转发 / 分享到朋友圈」入口。只定义 onShareAppMessage 只能出「转发」，
      // 「分享到朋友圈」还得 menus 里显式带上 shareTimeline，否则那一项灰着（2026-09-16）。
      // 2026-09-18 走查 E1：带价格金额的页面不给分享（分享卡片会带当前页截图）；朋友圈只在对外的几页开
      // 2026-09-24 C2（路由表-C2-v2 §一-①）：分享菜单按**逻辑页**认（客户在 stock 槽里看的是现货，不是看板）；这一刻身份还没核准，先按本机缓存岗位
      const SLT = require('./utils/slot.js');
      const lroute0 = SLT.logicalOf('/' + route, require('./utils/role.js').getRole()).replace(/^\//, '');
      try {
        if (SHARE_HIDE[lroute0]) { wx.showShareMenu({ withShareTicket: false, menus: ['shareAppMessage'] }); wx.hideShareMenu({ menus: ['shareTimeline'] }); }   // 11-11 问971：只关朋友圈、转发开
        else wx.showShareMenu({ withShareTicket: false, menus: SHARE_TIMELINE[lroute0] ? ['shareAppMessage', 'shareTimeline'] : ['shareAppMessage'] });
      } catch (e) {}
      if (!EXEMPT[route]) {
        try {
          const U = require('./utils/user.js');
          // fetchMe() 带模块级缓存，一旦命中就整个生命周期不再打云端——
          // 这道闸自称「一显示就校验身份」，实际上第一次之后再没校验过：
          // 账号被停用/删除/改岗，人还停在原页面，页签和金额继续留在屏幕上。
          // 所以按节流强制复检：60 秒内沿用缓存，超时重认一次。
          const now = Date.now();
          const stale = !GUARD._at || (now - GUARD._at) > 60000;
          if (stale) GUARD._at = now;
          U.fetchMe(stale).then(function (me) {
            if (me === undefined) return;                    // 网络未知：保持现状
            if (!U.signedIn(me)) {                           // 确定未注册/待审批/已停用/已退出登录
              // 2026-09-23 返修 B5：刚在登录页登录成功、进来又被判「已退出」——登录那一笔没落到服务端。
              // 原来这里静默弹回启动页 → 落地页 → 再点登录，无限循环、一个字都没有（线上闻喜库就卡在这）。
              // 改成先说清、带诊断串（截图就知道判成了什么），他点「知道了」再回启动页
              if (me && me.loggedOut === true && U.justLoggedIn && U.justLoggedIn()) {
                require('./utils/api.js').modal({
                  title: '登录没生效', warn: true, showCancel: false, confirmText: '知道了',
                  content: '刚才的登录服务端没记上，所以又回到了退出状态。请截图发运维。诊断：' + (me.role || '?') + ' · ' + String(me._id || '').slice(-6) + ' · loggedOut',
                  success: function () { wx.reLaunch({ url: '/pages/welcome/index' }); }
                });
                return;
              }
              wx.reLaunch({ url: '/pages/welcome/index' });
              return;
            }
            // 2026-09-24 C2：服务端核准了身份，槽位就绪（运维预览按预览岗位）；下面守卫、提醒一律按逻辑页判（slot.ready 之前这里一律不弹）
            const R0 = require('./utils/role.js');
            SLT.resolve(me.role === 'admin' && R0.isPreview() ? R0.getRole() : me.role);
            const lroute = SLT.logicalOf('/' + route).replace(/^\//, '');
            // 新注册账号资料不完整时先补公司/所属单位并走审批，不能带着半套身份进入业务页面。
            // 老账号缺资料不强跳（orgProfileBlocked 为假），提醒另按设计规格做，标记是 me.needsOrgProfile。
            if (me.orgProfileBlocked && route !== 'pages/register/index') {
              wx.reLaunch({ url: '/pages/register/index?mode=edit&org=1' });
              return;
            }
            // 2026-09-23 待办 0.7 R3：老账号缺资料的限频弹窗——只在他的第一个页签页弹（内部四岗看板、客户现货），
            // 不在表单页、办事中途弹。频率、待审不弹、驳回弹一次都在 utils/orgask.js。运维预览视角不弹。
            if (me.needsOrgProfile && !me.orgProfileBlocked && me.role !== 'admin') {
              try {
                // 2026-09-23 返修 Q2（审核定）：领导的第一个页签是审批页（他正在干活的地方），弹窗改在看板弹；其余岗位照第一个页签
                const first = me.role === 'boss' ? 'pages/stock/index' : ((require('./utils/role.js').tabsOf(me.role)[0] || {}).path || '');
                if (first.replace(/^\//, '') === lroute) require('./utils/orgask.js').maybeAsk(me);   // C2：按逻辑页
              } catch (eAsk) { /* 提醒失败不影响页面 */ }
            }
            // 服务端角色是唯一权威：本地 user_role 可能是上一次的（比如刚被改成客户，
            // 或者新设备直达内页时压根没写过，getRole() 会兜底成 keeper）。
            // 不纠正的话，客户会拿到库管那套页签，而「我的 → 出库定价」是纯本地算的，
            // 不发一次云调用，服务端那道 GUEST_ALLOW 白名单拦不住它。
            const R = require('./utils/role.js');
            // 运维例外：「我的 → 切换页签视图」的原理就是让运维本地存一个别的角色来预览页签，
            // 服务端仍然是 admin。无条件纠正会把那个功能当场撞掉——
            // 切成领导，一点流水触发 onShow，页签又跳回运维那 5 个。
            // 但例外只能认「显式预览标记」，不能笼统写成「服务端是 admin 就别动」：
            // 那样运维在新设备上从深链直进内页时，本地角色会永远停在兜底的 keeper，
            // 审批按钮、待办红点都不出现（那两处是纯本地角色算的）。
            const preview = me.role === 'admin' && R.isPreview();
            // allow 必须在这一层算，不能塞进下面那个 if 里。
            // 2026-09-11 抓到：它原来是 if 块内的 const，块外那两段
            // guest / wenxi 的访问限制却在引用它 —— 因为 && 短路，
            // 只有这两种角色会踩，而且**每次 onShow 必抛 ReferenceError**。
            // 后果不只是报错：那两道限制等于从来没生效过，客户能进不该进的页。
            // node --check 查不出来（语法合法，是运行时作用域问题），d25 也没覆盖 guest 路径。
            const allow = R.tabsOf(me.role).map(function (t) { return t.path.replace(/^\//, ''); });
            if (me.role && !preview && me.role !== R.getRole()) {
              R.setRole(me.role);
              try { require('./utils/aiTrade.js').reset(); } catch (e3b) {}   // 2026-10-04 待办 T07：山晋智能体建议页面据此清掉旧身份读来的内容
              try { require('./utils/submitFlow.js').clearFlow(); require('./utils/intent.js').clearAll(); } catch (e3) {}   // 2026-09-24 设计预跑 #208（清单 43）：身份变了，旧身份的提交编号、本机意图全清
              // 角色一变，页签集合就变了。不刷的话屏幕上还是旧的那几个，
              // 而且人可能正站在新角色没有的页上（库管被改成领导，人还在结算页），
              // 底部高亮会错位到第 0 个，人还能接着填单。
              try {
                const pg = getCurrentPages();
                const cp = pg.length ? pg[pg.length - 1] : null;
                if (cp && typeof cp.getTabBar === 'function' && cp.getTabBar()) cp.getTabBar().refresh();
              } catch (e2) { /* 页签刷新失败不影响下面的踢回 */ }
              // 只在「人正站在一个页签页、而新角色没有这个页签」时才踢。
              // 详情、库存这类非页签页对所有业务角色都开放，不该被顺手踢掉。
              // （allow 已在上一层算好，这里不再重复声明——重复声明正是上面那个 bug 的成因）
              // 2026-09-10 C-19 页面重排：用 allTabPaths() 代替硬编码页签列表
              var allTabs = R.allTabPaths();
              if (allTabs.indexOf(route) >= 0 && allow.indexOf(lroute) < 0) {   // C2：物理槽按它此刻代表的逻辑页认
                wx.reLaunch({ url: SLT.slotOf('/' + allow[0]) });   // C2：首页签落在槽里的，回槽
                return;
              }
            }
            // 客户和闻喜库额外限制：只能访问自己的页签页 + 白名单子页面
            // 2026-09-18 走查：detail 服务端对客户、闻喜库一律不给数据（GUEST_ALLOW/WENXI_ALLOW 里没有 qOrderDoc），
            // 前端放他们进去只会看到一句「服务暂不可用」，像系统坏了。直接不放行，回自己那页。
            // 2026-09-23 待办 3.3（审核定 A）：detail 对客户只开「计划版」（?plan=，只走 qPlanDoc 白名单）；
            // 客户带 ?id= 进来页面自己不取数、服务端 qOrderDoc 对客户照旧拒——上面那条 09-18 的顾虑由这两道兜住
            // 2026-10-04 用户令 §八-13「裁撤」：客户侧「我的存货」入口撤掉，unitstock 不再放行，客户直接打开被 reLaunch 回现货槽
            var GUEST_SUB = ['pages/market/index', 'pages/aiask/index', 'pages/detail/index', 'pages/aitrade/list', 'pages/aitrade/detail', 'pages/aitrade/settings'];   // aitrade：客户计划求助的通知要能直接进详情，服务端按本人＋岗位再核；aiask：客户侧仍受 AI 开关控制（走查 R1）
            if (me.role === 'guest' && allow.indexOf(lroute) < 0 && GUEST_SUB.indexOf(lroute) < 0) {   // C2：按逻辑页
              wx.reLaunch({ url: SLT.slotOf('/' + allow[0]) });   // C2：首页签落在槽里的，回槽
            }
            var WENXI_SUB = [];   // 同上：闻喜库的活全在提货任务页，详情页服务端不给数据
            if (me.role === 'wenxi' && allow.indexOf(route) < 0 && WENXI_SUB.indexOf(route) < 0) {
              wx.reLaunch({ url: SLT.slotOf('/' + allow[0]) });   // C2：首页签落在槽里的，回槽
            }
          });
        } catch (e) { /* 守卫自身异常绝不影响页面本体 */ }
      }
      if (_onShow) return _onShow.apply(this, arguments);
    };
    // 防闪退：页面销毁后异步回调（云函数返回、live 推送、setTimeout）调 setData 会崩。
    // 在 onLoad 里包装实例的 setData，_alive 在 onUnload 里置 false，覆盖全部页面。
    var _onLoad = opts.onLoad;
    opts.onLoad = function () {
      this._alive = true;
      var _sd = this.setData;
      var self = this;
      this.setData = function () {
        if (self._alive === false) return;
        return _sd.apply(self, arguments);
      };
      if (_onLoad) return _onLoad.apply(this, arguments);
    };

    // 全局分享 / 收藏兜底（马超 2026-09-16：转发收藏打不开）。查过全项目一个页面都没写
    // onShareAppMessage，所以右上角「转发」一直是灰的、朋友圈与收藏也没有——跟备案无关，
    // 纯粹是处理函数没写。这里统一给一套默认：页面自己定义了就用它自己的，没定义才兜底。
    // 分享内容默认指回欢迎页：收到卡片的人若没注册，全局登录闸本来就把他挡在欢迎页，
    // 指向入口最稳；某个页面想带自己的标题/参数，各自写 onShareAppMessage 覆盖即可。
    var SHARE_TITLE = '山晋国贸出入库管理';
    var SHARE_PATH = '/pages/welcome/index';
    if (!opts.onShareAppMessage) {
      opts.onShareAppMessage = function () { return { title: SHARE_TITLE, path: SHARE_PATH, imageUrl: '/images/share-card.jpg' }; };
    }
    if (!opts.onShareTimeline) {
      opts.onShareTimeline = function () { return { title: SHARE_TITLE, imageUrl: '/images/share-sq.jpg' }; };
    }
    if (!opts.onAddToFavorites) {
      opts.onAddToFavorites = function () { return { title: SHARE_TITLE, path: SHARE_PATH }; };
    }
    // V2：降级帧标记。低端机（benchmarkLevel<20）与 Android 恒 lite——页面根上的 `{{lite ? 'lite' : ''}}` 读它；
    // 2026-10-10 P084（Codex 0003 §二第 7 项）：以注入为准，页面 data 里自带的 lite（多是只看性能分的 false）不再盖掉它
    opts.data = Object.assign({}, opts.data || {}, { lite: LITE, mo: LITE ? MOTION_CLS : '' });
    return nativePage(opts);
  };
  // 组件同理（组件样式隔离，看不到页面根上的 .lite，各自根上读自己的 data.lite）；有同名 properties 的不注入
  const nativeComponent = Component;
  Component = function (opts) {
    if (!(opts.properties && opts.properties.lite)) {
      opts.data = Object.assign({}, opts.data || {}, { lite: LITE });
      const lt = opts.lifetimes = opts.lifetimes || {};
      const _att = lt.attached || opts.attached, _det = lt.detached || opts.detached;
      lt.attached = function () { LIVE_INST.add(this); if (LITE && !this.data.lite) { try { this.setData({ lite: true }); } catch (e) {} } if (_att) return _att.apply(this, arguments); };
      lt.detached = function () { LIVE_INST.delete(this); if (_det) return _det.apply(this, arguments); };
    }
    return nativeComponent(opts);
  };
})();
