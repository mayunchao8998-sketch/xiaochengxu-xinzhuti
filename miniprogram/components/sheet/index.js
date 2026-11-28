const gate = require('../../utils/sheetgate.js');   // 问142：半屏开着时底部渐进模糊不出层
const { modal } = require('../../utils/api.js');   // 统一弹窗：按钮色走项目那一套（danger → 红）
// 通用半屏弹层壳（2026-09-19）。壳只管容器/滚动/关闭；内容与逻辑在宿主页。
// 接口：宿主用 show 控制显隐，bind:close 收关闭（点✕/点遮罩）。
//
// ══ 关不关得掉，分两条路（2026-09-20）══
// 依据 Apple《Human Interface Guidelines · Modality》原文（aa审核 2026-09-20 实取）：
//   "When necessary, help people avoid data loss by getting confirmation before closing a modal view.
//    **Regardless of whether people use a dismiss gesture or a button**, if closing the view could
//    result in the loss of user-generated content, be sure to explain the situation and give people
//    ways to resolve it."
// 原文管的是**两条路**，所以我们也分两条：
//   · maskClose=false：**点遮罩直接不关**。点遮罩是**误触**——他手指本来冲着内容去的、偏一点
//     落在外面，那条路不该有毁掉他填的东西的权力。误触不该用"问一句"去补救，该直接不响应。
//   · confirmClose=true：**点 ✕ 问一句**。点 ✕ 是他自己决定要走，那是有意的动作，
//     所以给他确认的机会，而不是拦着不让走。
// **判据做在壳里，不在七个宿主各写一遍**——同一件事写七遍必然漏（今晚已经证过五回）。
// 宿主只负责回答一个问题：**这会儿关掉，他会不会丢东西**（填了字、选了单、拍了照、传了文件）。
Component({
  properties: {
    show: { type: Boolean, value: false },
    title: { type: String, value: '' },
    sub: { type: String, value: '' },
    neutral: { type: Boolean, value: false },   // 显式接入逐页中性头；旧宿主和闻喜库不变
    lite: { type: Boolean, value: false },
    hasFoot: { type: Boolean, value: true },       // 有没有底部按钮区（foot slot）
    maskClose: { type: Boolean, value: true },     // 点遮罩关不关（装了输入的一律传 false）
    // 点 ✕ 要不要先问一句。宿主在"有未保存内容"时传 true；没内容时传 false——
    // 让没填任何东西的人也点两下才关得掉，就是为 1% 的情形让 100% 的人付代价。
    confirmClose: { type: Boolean, value: false },
    // 这一处关掉的真实代价。默认那句适用于"重填两个数"；**代价差一个量级的要自己写**。
    // 依据 Apple《HIG · Alerts》原文（aa审核 2026-09-20 实取）：
    //   "In all alert copy, be direct, and use a neutral, approachable tone. … avoid being oblique
    //    or accusatory, or **masking the severity of the issue**."
    // 七处共用一句通用话，对最贵的那一处（核实到货：关掉＝照片没了，要在库房再跑一趟车位重拍）
    // 就是 masking the severity —— 他会按最轻的那个安排注意力。
    confirmText: { type: String, value: '' },
    // 2026-10-16 N16：数字点开半屏。pull＝抓手上拉到最高（顶部留 36px 看得见原页、遮罩略深）、下拉收回再下拉关闭；弹簧升起 0.32 秒。默认关，旧宿主不变
    pull: { type: Boolean, value: false },
    // 问029：青瓷半屏头。cer＝头带染青瓷玻璃；cerf＝青瓷自标题往下淡出到白（压库处置）。不传＝与改前渲染完全一致。样式全在本组件 wxss，不靠宿主类
    tone: { type: String, value: '' }
  },
  // V2 丙 07：收起同曲线反向 320ms——show 变 false 先挂 out 类放完收起，再摘节点；lite 直接摘。
  data: { vis: false, out: false, tall: false },
  lifetimes: {
    attached() { if (this.data.show) this.setData({ vis: true }); },
    detached() { clearTimeout(this._fxT); this._tbRelease(); this._gRelease(); }
  },
  observers: {
    // 问107-02：半屏挂上就藏悬浮页签条（z-index 900 压在半屏 801 之上，会糊掉标题和关闭钮），收起完成或组件被卸再还原。
    // 不靠各页手工调 _tabHide——漏一处就糊一处。
    vis(v) { if (v) { this._tbHold(); this._gHold(); } else { this._tbRelease(); this._gRelease(); } },
    show(v) {
      clearTimeout(this._fxT);
      if (v) { if (!this.data.vis || this.data.out || this.data.tall) this.setData({ vis: true, out: false, tall: false }); return; }
      if (!this.data.vis) return;
      if (this.data.lite) { this.setData({ vis: false, out: false }); return; }
      this.setData({ out: true });
      this._fxT = setTimeout(() => { if (!this.data.show) this.setData({ vis: false, out: false }); }, 320);
    }
  },
  methods: {
    // 当前页的页签条：真页签页走 getTabBar()，嵌了 #tabbar 的假页签页走 selectComponent；二级页两者都没有，返回 null
    _tbFind() {
      try {
        const ps = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
        const pg = ps && ps.length ? ps[ps.length - 1] : null;
        if (!pg) return null;
        const tb = (typeof pg.getTabBar === 'function' && pg.getTabBar()) || (typeof pg.selectComponent === 'function' && pg.selectComponent('#tabbar'));
        return tb && typeof tb.setData === 'function' ? tb : null;
      } catch (e) { return null; }
    },
    // 计数挂在页签条实例上：多个半屏叠开、或另一个半屏先收起，页签条都要等最后一个收起才放出来
    _tbHold() {
      if (this._tbHeld) return;
      const tb = this._tbFind();
      if (!tb) return;
      this._tbHeld = tb;
      tb.__sheetN = (tb.__sheetN || 0) + 1;
      try { tb.setData({ hide: true }); } catch (e) {}
    },
    _gHold() { if (this._gHeld) return; this._gHeld = true; gate.n += 1; },
    _gRelease() { if (!this._gHeld) return; this._gHeld = false; gate.n = Math.max(0, gate.n - 1); },
    _tbRelease() {
      const tb = this._tbHeld;
      if (!tb) return;
      this._tbHeld = null;
      tb.__sheetN = Math.max(0, (tb.__sheetN || 0) - 1);
      if (tb.__sheetN === 0) { try { tb.setData({ hide: false }); } catch (e) {} }
    },
    onClose() {
      if (!this.data.confirmClose) { this.triggerEvent('close'); return; }
      const that = this;
      modal({
        title: '不保存就关掉？',
        content: this.data.confirmText || '这里填的内容不会保存。',
        confirmText: '关掉',
        cancelText: '继续填',
        // 红＝Apple《HIG · Buttons》给「会毁数据的按钮」定的角色外观，不是审美：
        //   "Destructive. The button performs an action that can result in data destruction.
        //    … a destructive button uses the system red color."
        // ★ 走项目现成的 `danger` 约定（utils/api.js 的 modal 把它映射成 --red #B24A38），
        //   **不在这儿写死一个十六进制** —— 项目里已经有一套约定，绕开它另写就是两套。
        // ★ 同一段原文还管住了主次：「Don't assign the primary role to a button that performs a
        //   destructive action, even if that action is the most likely choice. … people sometimes
        //   choose a primary button without reading it first.」
        //   所以安全的那颗（继续填）留在取消位；会丢东西的那颗（关掉）红、不做主按钮。
        danger: true,
        success: function (m) { if (m.confirm) that.triggerEvent('close'); }
      });
    },
    // 抓手拖动（只 pull 款）：上拖超 40px 到最高；下拖超 60px——最高态先收回，否则关闭
    pStart(e) { const t = e.touches && e.touches[0]; this._py = t ? t.clientY : null; },
    pEnd(e) {
      if (!this.data.pull || this._py == null) return;
      const t = e.changedTouches && e.changedTouches[0]; if (!t) return;
      const dy = t.clientY - this._py; this._py = null;
      if (dy < -40) { if (!this.data.tall) this.setData({ tall: true }); return; }
      if (dy > 60) { if (this.data.tall) this.setData({ tall: false }); else this.triggerEvent('close'); }
    },
    onMask() { if (this.data.maskClose) this.triggerEvent('close'); },
    noop() {}
  }
});
