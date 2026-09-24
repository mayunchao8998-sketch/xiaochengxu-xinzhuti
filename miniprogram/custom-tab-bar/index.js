const { getRole, tabsOf, isTabBarPage, todoArg } = require('../utils/role.js');
const SLOT = require('../utils/slot.js');   // 2026-09-24 C2：页签落在哪个物理槽、当前物理页代表哪个逻辑页，一律问它
const { call } = require('../utils/api.js');
const AI = require('../utils/ai.js');   // 「问AI」圆形入口：只在本岗位首页页签显示；AI 关着 / 没部署就不渲染

Component({
  data: { selected: -1, list: [], todoApprove: 0, todo: 0, todoJoin: 0, pillW: 20, moving: false, aiShow: false, aiAnim: false, kb: false, hide: false,
    // stacked（2026-09-20）：这一页是被 navigateTo **钻进来**的（页面栈底下还有页），不是他停下来做事的"场所"。
    // 撞出来的病不是难看，是**数据丢失**：客户从「我的计划」钻进 plan 页补司机时，
    //   顶部返回箭头 → navigateBack → 他填的车牌司机还在；
    //   底部页签条高亮「提计划」→ plan 是假页签页、切走要 reLaunch 清栈 → **刚填的全丢**。
    // 两个出口后果相反、长得一样近、相距不到两厘米。迷路他会停下来找，这个他不会停——两个出口看着都对。
    // 判据不看页面身份，看它**是怎么被打开的**：有返回箭头就不该有页签条，两个都在就是身份没定。
    // 放在组件自己这儿判：八个嵌页签条的页各写一遍必然漏（todonav 那条注释就是前车之鉴）。
    stacked: false },

  // 切到不在 app.json tabBar.list 里的页签（提货、结算、计划池、审批、闻喜库…）走的是 reLaunch，
  // 整页连同这个组件都会重建。组件重建时 data 回到初始值：list 为空 → wxml 的 wx:if 判 false →
  // **底栏整条消失一帧**，紧接着 attached 里 setData 又把它画回来。用户看到的就是「切一下闪一下」。
  // 2026-09-18 马超报。所以在 created 里直接把 data 填好（created 不能 setData，但可以改 this.data，
  // 首帧就按这份画），attached 再走一遍 refresh 纠正角色变更等情况。
  created() {
    // 2026-09-24 C2：栈深先算（下面按逻辑页认高亮那几行万一出错，也不能把「栈里有页就不渲页签条」一起带没了）
    try { this.data.stacked = (getCurrentPages() || []).length > 1; } catch (e0) {}
    try {
      const list = tabsOf(getRole());
      const pages = getCurrentPages();
      const cur = pages.length ? '/' + pages[pages.length - 1].route : '';
      let selected = -1;
      const lcur = SLOT.logicalOf(cur, getRole());   // C2：客户在 stock 槽里时，当前逻辑页是「现货」
      list.forEach((t, i) => { if (t.path === lcur) selected = i; });
      this.data.list = list;
      this.data.selected = selected;
      this.data.pillW = list.length ? 100 / list.length : 20;
      // 为什么 created 里 `pages.length > 1` 是安全的（2026-09-20 代码 1 查、aa审核 定）：
      //   页面实例先入栈、`onLoad` 先于组件 `created`，所以这一刻当前页已经在 getCurrentPages() 里。
      //   旁证比文档硬：**上面那两行 `selected`/`aiShow` 用的是同一次 getCurrentPages()**，
      //   当前页要是没入栈，reLaunch 重建时 selected 恒 -1、aiShow 恒 false，
      //   首帧就是「高亮和问AI圆都缺一帧再补上」——09-18 至今没人报过这个。
      // 不许改成「首帧一律不渲」：那会把 09-18 治好的那个病换回来（reLaunch 切假页签页时整条底栏缺一帧）。
      // **这是生命周期文档 + 代码旁证，没有真机实测过**（纯 CLI 会话看不到渲染）。真机看的是：
      //   从「我的计划」navigateTo 进 plan 页，底部页签条应当**一帧都不出现**，而不是闪一下再消失。
      this.data.stacked = pages.length > 1;
      // 「问AI」圆的开关同理：等 AI.on() 那个异步回来再显示，底栏会从 40rpx 滑到 172rpx，
      // 首帧之后「跳一下」。用上一次记住的开关先画，异步回来再纠正。
      this.data.aiShow = AI.onCached() && !!(list.length && (lcur === list[0].path || lcur === '/pages/stock/index')) && getRole() !== 'wenxi';   // 2026-09-24 C2 口径审核 1：按逻辑页认（领导审批挂在 planexport 槽）
    } catch (e) { /* 首帧兜底：画不出来就走原来的 attached 那条路 */ }
  },

  attached() {
    this.refresh(); this.loadTodo();
    // 键盘弹起时把悬浮页签条和「问AI」藏起来：页面上推时 fixed 元素会停在键盘正上方，挡住输入框和备选（设计 09-17 K1）
    this._kb = res => { const on = !!(res && res.height > 0); if (on !== this.data.kb) this.setData({ kb: on }); };
    if (wx.onKeyboardHeightChange) wx.onKeyboardHeightChange(this._kb);
  },
  detached() {
    if (this._kb && wx.offKeyboardHeightChange) wx.offKeyboardHeightChange(this._kb);
    if (this._mv) { clearTimeout(this._mv); this._mv = null; }
  },

  methods: {
    refresh() {
      const list = tabsOf(getRole());
      const pages = getCurrentPages();
      const cur = pages.length ? '/' + pages[pages.length - 1].route : '';
      let selected = -1;   // 当前页不在本岗页签里就谁都不亮（走查 R2）
      const lcur = SLOT.logicalOf(cur, getRole());   // C2：按逻辑页认高亮
      list.forEach((t, i) => { if (t.path === lcur) selected = i; });
      this.setData({ list: list, selected: selected, pillW: list.length ? 100 / list.length : 20,
                     stacked: (pages || []).length > 1 });
      this.loadTodo();
      // 首页 = 本岗位第一个页签（闻喜库只有提货任务一页）；首次按最终状态直接画，之后切换才播过渡
      // 「问AI」放在各岗位的看板上（马超 2026-09-17）：本岗位第一个页签 + 看板页签（领导的首页是审批，看板也要有）；闻喜库不放
      const role = getRole();
      const home = role !== 'wenxi' && !!(list.length && (lcur === list[0].path || lcur === '/pages/stock/index'));   // 2026-09-24 C2 口径审核 1：按逻辑页认
      AI.on().then(on => {
        this.setData({ aiShow: !!(on && home) });
        if (!this.data.aiAnim) setTimeout(() => this.setData({ aiAnim: true }), 60);
      });
    },

    // 待办红点：领导/运维＝待审注册＋待处理改单申请；其余在岗＝本岗待办条数。
    // 出错一律当 0，绝不影响页签本身。
    loadTodo(force) {
      const role = getRole();
      // 2026-09-24 渲染复核第四批 4-1（审核定 A）：闻喜库只有一个页签，底栏整条不渲染，角标永远出不来——
      // D17 加的 todoWx 那一支是死代码，删掉；闻喜库的「角标」就是提货任务页上已有的「待上传 N」（wxtask 不动）。闻喜库照原样在下面 return
      // 2026-09-23 待办 1.4 K4：客户主账号的「我的计划」页签挂「待批加入人数」；员工、闻喜库不挂
      if (role === 'guest') {
        this.setData({ todo: 0 });
        const t0 = Date.now();
        if (this._coAt && t0 - this._coAt < 30000) return;
        this._coAt = t0;
        call('qCompanyStaff').then(d => this.setData({ todoJoin: (d && d.isOwner && d.pendingCount) || 0 }))
          .catch(() => this.setData({ todoJoin: 0 }));
        return;
      }
      if (role === 'wenxi' || !role) { this.setData({ todo: 0 }); return; }
      const now = Date.now();
      const gap = (role === 'boss' || role === 'admin') ? 8000 : 30000;
      // D17 / I9：有写操作之后（api.js 记 todoDirtyAt）不走节流，当场重数
      let dirty = 0; try { dirty = Number(getApp().globalData.todoDirtyAt || 0); } catch (e) {}
      if (!force && !(dirty > (this._todoAt || 0)) && this._todoAt && now - this._todoAt < gap) return;
      this._todoAt = now;
      // 2026-09-23 待办 4.1 待办单一来源：所有岗位的红点都取 qTodo 这一份（原来领导 / 运维另算三个接口的条数，
      // 和「我的」页待办总数对不上）。走查 R8 的分法保留：待审计划挂「审批」页签，其余挂「我的」——两个加起来＝待办总数。
      // （闻喜库那一支挪到函数开头，D17）
      call('qTodo', todoArg()).then(d => {
        const total = (d && d.total) || 0;
        const ap = (role === 'boss' || role === 'admin') ? ((d && d.mine) || []).filter(x => x.go === 'planapprove').reduce((a, x) => a + (x.count !== undefined ? x.count : x.n), 0) : 0;
        this.setData({ todo: total - ap, todoApprove: ap });
      }).catch(() => this.setData({ todo: 0, todoApprove: 0 }));
    },

    goAi() { require('../utils/go.js').go('navigateTo', '/pages/aiask/index', { what: '问 AI' }); },   // 2026-09-24 C13-6：走 go.js（失败有话、栈满 redirectTo）

    onTap(e) {
      const i = e.currentTarget.dataset.i;
      const t = this.data.list[i];
      if (!t) return;
      // 2026-09-24 第 1-2 批 F4：切页签前先问当前页 canLeave()（有没存的改动它会弹「保存草稿 / 放弃」，选完再切；返回 false 就先不切）
      if (i !== this.data.selected) {
        let cur = null; try { const ps = getCurrentPages(); cur = ps[ps.length - 1]; } catch (err) {}
        if (cur && typeof cur.canLeave === 'function' && cur.canLeave(() => this._tabGo(i)) === false) return;
      }
      this._tabGo(i);
    },
    _tabGo(i) {
      const t = this.data.list[i];
      if (!t) return;
      // 已选中的点一下刷新当前页
      // 2026-09-24 C2：已经落地到槽位的逻辑页（客户现货 → stock）走 switchTab 到槽，不再 reLaunch 清栈
      const to = SLOT.slotOf(t.path, getRole());
      if (i === this.data.selected) {
        if (isTabBarPage(to)) wx.switchTab({ url: to });
        else wx.reLaunch({ url: to });
        return;
      }
      this.setData({ selected: i, moving: true });
      if (this._mv) clearTimeout(this._mv);
      this._mv = setTimeout(() => this.setData({ moving: false }), 460);
      // tabBar.list 里的四个页面走 switchTab，其余走 reLaunch
      if (isTabBarPage(to)) {
        wx.switchTab({ url: to });
      } else {
        wx.reLaunch({ url: to });
      }
    }
  }
});
