// 启动欢迎页：亮一下品牌，同时在后台判断这个人注册了没有
const { fetchMe, signedIn, needPhone } = require('../../utils/user.js');
const { call } = require('../../utils/api.js');   // 2026-09-24 C2 意图入口：问 resolveBiz 父列表
const { today: fmtToday } = require('../../utils/fmt.js');
const { setRole, tabsOf, isTabBarPage, ROLE_NAME } = require('../../utils/role.js');

Page({
  // msg：判成了什么 + 接下来干什么（每一条都要带"接下来"）。
  // diag：判定依据的人话版，专给"说不清"的情况——他截个图我们就知道服务端把他判成了什么，
  //       不用再来回问四轮。**不写字段名**，写人话。
  data: { lite: false, go: false, netErr: false, msg: '', hint: '', diag: '', decided: false },

  // 2026-09-24 C2 意图入口（施工单 welcome 行；路由表 §一-⑥）：通知 / 深链 / 二维码带来的对象先记成本机一次性意图，
  // 等身份核准后再落父列表、开详情。外部带来的 intentId 一律不认（intent.fromQuery 只按业务标识重建）。
  onLoad(q) { try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {} this.intentIn(q); this.enter(); },   // 2026-10-04 A 案：低端机走纯色降级
  intentIn(q) {
    q = q || {};
    let src = q;
    if (q.scene) {   // 二维码：scene 是 k=v&k=v 编过码的一串
      src = {};
      let scene;
      try { scene = decodeURIComponent(String(q.scene)); }
      catch (e) { require('../../utils/intent.js').clearAll(); return; }   // 坏定位不阻断登录，也不沿用上一张单
      String(scene).split('&').forEach(kv => { const i = kv.indexOf('='); if (i > 0) src[kv.slice(0, i)] = kv.slice(i + 1); });
    }
    const IT = require('../../utils/intent.js'), b = IT.fromQuery(src);
    if (b) IT.make({ bizType: b.bizType, bizId: b.bizId, from: String(src.from || (q.scene ? 'qr' : 'link')) });
  },

  enter() {
    const t0 = Date.now();
    this.setData({ netErr: false });
    fetchMe()
      .then(me => this.decide(me, t0))
      .catch(() => this.decide(undefined, t0));   // 兜底：理论上 fetchMe 不会 reject
  },

  // 判完先把结论显出来、停够看得清，再跳。
  // 原来是「先等够 2800ms 再说」——**等的是动画不是数据**（光爬塔一趟 2.4 秒）。
  // 动画没演完不是他的问题；而他等了 2.8 秒被弹回首页、全程一个字都没有，
  // 那正是我们整晚在拆的那条：**只把人弹走，不说为什么**。
  say(msg, hint, diag) {
    this.setData({ msg: msg, hint: hint || '', diag: diag || '', decided: true });
    // ★ 2026-09-20：这一屏只停 1.2 秒（下面那个 wait），**人从看见异常到按下截图键要 2–3 秒，她截不到**。
    // 把结论带去落地页，让她在那儿慢慢截。**不延长停留** —— 那是惩罚所有正常用户，
    // 而 99% 的人根本不需要看这行字。say() 是七档唯一的出口，落在这儿七档全包。
    // 用 globalData 不用 URL query：不污染 URL；写一次、取一次、取完清掉（同 planexportFocus 那套）。
    try { getApp().globalData.lastVerdict = { msg: msg, hint: hint || '', diag: diag || '' }; } catch (e) {}
  },
  decide(me, t0) {
    // 先说话：这一屏是给人看的，不是给动画看的
    if (me === undefined) { this.setData({ msg: '', hint: '', diag: '', decided: false }); }   // 网络失败卡与旧判定卡互斥
    else if (!me) this.say('这个微信还没注册过', '正在返回首页，在那儿点「登录 / 注册」', '身份：未注册');
    else if (me.status === 'pending' || (me.status !== 'active' && me.status !== 'rejected' && me.status !== 'retired'))
      this.say('账号还在等审批', '正在返回首页；审批通过会给你发消息', '身份：等待审批');
    else if (me.status === 'rejected') this.say('注册没通过', '正在返回首页，可以重新提交一次', '身份：注册被驳回');
    else if (me.status === 'retired') this.say('账号已停用', '正在返回首页；要恢复请联系运维', '身份：已停用');
    else if (me.loggedOut === true) this.say('已退出登录', '回首页点「登录 / 注册」重新进入', '身份：已启用，已退出');
    else if (needPhone(me)) this.say('还没验证手机号', '正在带你去验证', '身份：已启用，手机号未验证');
    // ★ 第七档补诊断串（2026-09-20）：前六档都是「判出来有问题、要弹回去」，
    // **第七档是「判定通过、正要跳转」—— 跳转失败时人就卡在这一屏**
    // （2026-09-11 杨晓锋注册领导后「卡在启动画面」就是这个形状：switchTab 对非 tabBar 页静默失败）。
    // 那一刻屏幕上只有「正在进入…」五个字，他截图我们也看不出**判成了什么、要往哪儿跳** ——
    // 而那正好就是可能出错的那两件。me.role 可能为空，照下面那行兜 || 'keeper'。
    else this.say('正在进入…', '',
      '身份：已启用，' + ROLE_NAME[me.role || 'keeper'] + '，正在去' + tabsOf(me.role || 'keeper')[0].text);
    // 判定出来之后只停 1.2 秒（够看清一句话），不再硬等动画那 2.8 秒
    // 2026-10-17 加载提速：判定通过、正常进入的这一路（非闻喜库）不再人为停 1.2 秒；要给人看字的异常路径和闻喜库照旧等
    const fast = signedIn(me) && (me.role || 'keeper') !== 'wenxi';
    const wait = fast ? 0 : Math.max(0, 1200 - (Date.now() - t0));
    setTimeout(() => {
      if (signedIn(me)) {
        wx.setStorageSync('operator_name', me.name || '');
        const role = me.role || 'keeper';
        setRole(role);
        if (this.routeIntent(role)) return;   // 2026-09-24 C2：有意图的先落父列表、再开那一单
        // 客户走独立现货页（非 tab），其余角色进各自第一个页签
        if (role === 'guest') { this.nav('reLaunch', require('../../utils/slot.js').slotOf('/pages/customer/index', 'guest')); return; }   // 2026-09-24 C2：客户现货落在 stock 槽
        if (role === 'wenxi') { this.nav('reLaunch', '/pages/wxtask/index'); return; }
        this.preheatBoard(role);   // 2026-10-17 加载提速：确定要进看板的这一刻就把首屏的读先发出去（同参数在途共用，看板 load 直接用上）；有意图、客户、闻喜库都在上面已 return，不预发
        // 领导第一个页签是「审批」（planapprove），不在 app.json tabBar.list 里：
        // switchTab 对它静默失败，人就卡在启动画面（2026-09-11 杨晓锋注册领导后进不去）。
        // 跟 custom-tab-bar 同一套判断：tabBar 里的走 switchTab，其余走 reLaunch。
        const first = tabsOf(role)[0].path;
        if (isTabBarPage(first)) this.nav('switchTab', first);
        else this.nav('reLaunch', first);
        return;
      }
      // 2026-09-24 C2 2-1：退出登录 = 旧身份的本机意图全清
      if (me && me.loggedOut === true) { require('../../utils/intent.js').clearAll(); require('../../utils/submitFlow.js').clearFlow(); }   // 2026-09-24 隔离复核：提交编号一并清
      // 已启用但手机号没补验：直接去注册页验证，不绕落地页
      if (needPhone(me)) { this.nav('reLaunch', '/pages/register/index'); return; }
      if (me === undefined) {
        // 网络/云端没连上，判不出身份。不硬跳注册页（否则一抖动就把领导弹去注册页），
        // 给个重试：点屏幕重来。
        this.setData({ netErr: true });
        return;
      }
      // me === null（未注册）、待审批或已退出登录 → 去落地页（品牌介绍 + 登录/注册入口，不含任何库存内容）。
      // 保留一个「可先浏览」的页面以规避微信「强制登录」审核；库存数据一律登录+审批后才可见。
      this.nav('reLaunch', '/pages/browse/index');
    }, wait);
  },

  preheatBoard(role) {
    try {
      if (role === 'guest' || role === 'wenxi' || tabsOf(role)[0].path !== '/pages/stock/index') return;
      const ymd = fmtToday(), y = Number(ymd.slice(0, 4)), m = ymd.slice(5, 7);
      const last = new Date(y, new Date(y, Number(m) - 1, 1).getMonth() + 1, 0).getDate();
      call('qBoot', { start: y + '-' + m + '-01', end: y + '-' + m + '-' + last, today: fmtToday() }).catch(() => {});   // 参数须与 pages/stock monthRange() 逐字一致才共用
    } catch (e) {}
  },

  // 2026-09-24 C2 意图入口：本机有没取走的意图 → 问服务端 resolveBiz 父列表是哪个（只回能不能看 + 父列表，不回单据内容）→
  // 父页是页签：switchTab 到它的槽；父页不是页签（custstock、approve）：先 switchTab 到「我的」再 navigateTo 父列表；
  // 父页是还没落成槽内模块的逻辑页：reLaunch 原页 —— 然后 navigateTo 详情，详情页自己 take 意图、再核一次权（无权出「这一单你看不到」）。
  // 意图刚过期、重建不了 → reLaunch 详情出「这次定位已失效」+「重试」「去所属列表」，不静默回第一个页签。
  // 闻喜库不定位（路由表 §3.6）：清掉意图照常进 wxtask。问 resolveBiz 断网：落本岗第一个页签再开详情，详情出「网络不通」+ 重试。
  routeIntent(role) {
    const IT = require('../../utils/intent.js');
    if (role === 'wenxi') { IT.clearAll(); return false; }
    const ex0 = IT.lastExpired(), it = IT.peek(), ex1 = IT.lastExpired();
    if (!it) {
      if (ex1 && ex1 !== ex0) { this.nav('reLaunch', '/pages/detail/index?from=welcome'); return true; }
      return false;
    }
    const land = (parent, noDet) => {
      const S = require('../../utils/slot.js');
      let p = parent ? S.slotOf(parent, role) : (tabsOf(role)[0] || {}).path || '/pages/mine/index';
      const from = String(parent || p).split('/').filter(Boolean)[1] || 'welcome';
      const G = require('../../utils/go.js');   // C13-6：走 go.js（失败有话、栈满 redirectTo），不 fail → reLaunch
      const det = noDet ? () => {} : () => G.go('navigateTo', '/pages/detail/index?from=' + from, { what: '这一单', hard: true });
      if (isTabBarPage(p)) this.nav('switchTab', p, det);
      else if (p === '/pages/approve/index') {
        // 2026-09-24 C2 口径审核 4：客户没有「我的」页签——客户的存货单先落他的首页签（现货，stock 槽），再进「我的存货」
        const base = role === 'guest' ? S.slotOf('/pages/customer/index', 'guest') : '/pages/mine/index';
        this.nav('switchTab', base, () => G.go('navigateTo', p, { what: '所属列表', ok: det }));   // 审核 09-24：第二次跳转等前一次 success 再跳
      }   // 审核 09-24：第二次跳转等前一次 success 再跳（连跳可能被微信拒）
      else this.nav('reLaunch', p, det);
    };
    // 2026-10-04 乙组 E10（X-08）：审批申请能看的只落父页（审批 / 我的计划 / 我的），取走意图、不开详情；不能看、断网照旧进详情出无权块 / 网络不通
    call('resolveBiz', { bizType: it.bizType, bizId: it.bizId }).then(r => { const rq = it.bizType === 'request' && r && r.ok; if (rq) IT.take('request'); if (rq && r.parent === '/pages/approve/index') require('../../utils/todolocate.js').dropLocate('approve', [{ code: 'req:' + it.bizId }], 1); land((r && r.parent) || '', rq); }, () => land(''));
    return true;
  },

  // ★ 2026-09-20 加 fail 兜底。启动页这四处跳转**每一处失败都是白屏**：
  // 判定做完、动画停了，跳不过去就再没有下一帧，人盯着一张静止的塔等着。
  // （2026-09-11 杨晓锋那次「卡在启动画面」正是这个形状 —— 那次是 switchTab 静默失败。）
  // 失败了就把人送回落地页：那一页永远打得开，上面有「登录 / 注册」，**比停在这儿强**。
  // 落地页也跳不过去才弹话——到那一步已经不是页面的问题了。
  // **不置 netErr**：那一屏写的是「网络连接失败 · 点屏幕重试」，而这既不是网络的事，
  // 也不是点一下能好的事 —— 说错原因、再给一条走不通的出路，比不说还糟。
  nav(fn, url, ok) {
    const self = this;
    wx[fn]({
      url: url,
      success: function () { if (ok) ok(); },   // 2026-09-24 C2 意图入口：落到父列表之后接着开详情
      fail: function (err) {
        console.error('[welcome] ' + fn + ' 失败', url, err);
        if (url === '/pages/browse/index') {
          self.setData({ msg: '没能进入', hint: '请退出小程序重新进入', diag: '跳转失败：' + fn + ' ' + url, decided: true });
          return;
        }
        wx.reLaunch({ url: '/pages/browse/index', fail: function () {
          self.setData({ msg: '没能进入', hint: '请退出小程序重新进入', diag: '跳转失败：' + fn + ' ' + url, decided: true });
        } });
      }
    });
  },

  skip() {
    // 网络异常时点屏幕重试；正常态下这一点击不打断跳转。
    // ★ 判定出来之后那 1.2 秒里 skip 先失效：skip 是给"不想等动画"的人用的，
    //   **而现在这句话比动画重要** —— 一碰屏幕就跳过了结论，等于白说。
    if (this.data.decided && !this.data.netErr) return;
    if (this.data.netErr) this.enter();
  }
});
