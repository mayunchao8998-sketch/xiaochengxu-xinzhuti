// 开场动画 · B 案「落章」。用法（看板页）：
//   <opening id="op" show="{{opening}}" bind:done="onOpeningDone" />
//   data 里 opening 初值 = 「这次是不是真的冷启动」（本地没快照才算）
//   数据到了就 this.selectComponent('#op').finish()
//
// 三条硬规矩，写在这儿免得以后改坏：
// 1) **它是用来盖住等待的，不是加在等待之上。** 只在真冷启动（本地无快照）时演；
//    有快照就一秒都不演，直接铺数据。
// 2) **数据先到就立刻收。** finish() 会把时间轴压到最短——但至少让印章落定
//    （MIN_MS），不然人只看见一个东西闪了一下，比不演还差。
// 3) **必须有硬超时。** 云函数万一不回，动画也得自己退场，不能挡着人看数（TIMEOUT_MS）。
//
// 「飞成页头 logo」的位移不写死像素：用 createSelectorQuery 量出印章自己和页头 .plogo
// 的真实位置算差值。页头位置随机型和状态栏高度变，写死必然错位。

const MIN_MS     = 700;    // 最短：印章落下 + 震一圈，看得清
const FULL_MS    = 1800;   // 完整：落章 → 落款 → 八字，然后退场起飞（走查 L35：字亮完多停一会儿）
const FLY_MS     = 500;    // 飞过去
const TIMEOUT_MS = 4000;   // 硬超时：数据不回也得退场

Component({
  properties: {
    show: { type: Boolean, value: false }
  },
  data: {
    creed: ['降', '本', '增', '效'],
    out: false,          // 落款和八字先退场
    fly: false,          // 印章起飞
    flyStyle: ''         // --dx/--dy/--sc，JS 量出来
  },
  lifetimes: {
    attached() { this._t0 = Date.now(); },
    detached() { this.clear(); }
  },
  // 走查 C36：开场还没演完人就切走了，直接收场，别在后台接着跑
  pageLifetimes: {
    hide() {
      if (!this.data.show) return;
      this.clear();
      this._wrapping = false;
      this.setData({ show: false, out: false, fly: false, flyStyle: '' });
      this.triggerEvent('done', { byTimeout: false });
    }
  },
  observers: {
    'show': function (v) {
      if (!v) return;
      this._t0 = Date.now();
      this._timers = [];
      // 走完整时间轴；数据早到时 finish() 会把它压掉
      this._timers.push(setTimeout(() => this.wrapUp(), FULL_MS));
      // 兜底：云函数不回也得退场
      this._timers.push(setTimeout(() => this.wrapUp(true), TIMEOUT_MS));
    }
  },
  methods: {
    clear() {
      (this._timers || []).forEach(t => clearTimeout(t));
      this._timers = [];
    },

    // 数据到了：能收就收，但至少让印章落定
    finish() {
      if (this._wrapping) return;
      const left = MIN_MS - (Date.now() - this._t0);
      this.clear();
      if (left > 0) this._timers = [setTimeout(() => this.wrapUp(), left)];
      else this.wrapUp();
    },

    // 退场：落款八字先淡出 → 量位置 → 印章飞成页头 logo → 收
    wrapUp(byTimeout) {
      if (this._wrapping) return;
      this._wrapping = true;
      this.clear();
      this.setData({ out: true });
      this.measure(st => {
        this.setData({ flyStyle: st, fly: true });
        this._timers = [setTimeout(() => {
          this.setData({ show: false, out: false, fly: false, flyStyle: '' });
          this._wrapping = false;
          this.triggerEvent('done', { byTimeout: !!byTimeout });
        }, FLY_MS)];
      });
    },

    // 量印章自己和页头 logo 的真实位置，算出位移和缩放。
    // 两次查询是必须的：**页面级查询看不见组件内部的节点**，组件级查询也看不见页面的节点。
    //   .plogo 在页面里 → wx.createSelectorQuery()
    //   .opseal 在组件里 → this.createSelectorQuery()
    // 量不到就退回一个大致位置：宁可飞得不那么准，也不能卡在这儿不退场。
    measure(cb) {
      let done = false;
      const fallback = () => { if (!done) { done = true; cb('--dx:-260rpx;--dy:-480rpx;--sc:.37;'); } };
      const guard = setTimeout(fallback, 150);
      try {
        let logo = null, seal = null;
        const go = () => {
          if (done || !logo || !seal) return;
          clearTimeout(guard);
          if (!logo.width || !seal.width) return fallback();
          done = true;
          // boundingClientRect 给的是 px，transform 里我们用 rpx，得换算
          const rpxPerPx = 750 / (wx.getSystemInfoSync().windowWidth || 375);
          const dx = ((logo.left + logo.width / 2) - (seal.left + seal.width / 2)) * rpxPerPx;
          const dy = ((logo.top + logo.height / 2) - (seal.top + seal.height / 2)) * rpxPerPx;
          const sc = logo.width / seal.width;
          cb('--dx:' + dx.toFixed(1) + 'rpx;--dy:' + dy.toFixed(1) + 'rpx;--sc:' + sc.toFixed(3) + ';');
        };
        wx.createSelectorQuery().select('.plogo').boundingClientRect(r => { logo = r; go(); }).exec();
        this.createSelectorQuery().select('.opseal').boundingClientRect(r => { seal = r; go(); }).exec();
      } catch (e) { clearTimeout(guard); fallback(); }
    }
  }
});
