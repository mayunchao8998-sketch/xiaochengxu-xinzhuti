// AI 形象动图：身体 / 右臂 / 头 三层叠放 + 两片眼皮（2026-09-17 设计「问 AI」动效规格）。
// 坐标系是 449×600 的原图，这里全部换成百分比，外面给多大的框就铺多大。
// 页面隐藏时停动画（pageLifetimes），回到前台再动，别让后台一直跑。
//
// 2026-09-18 设计补充：
//   pose="think" —— 思考态：手固定在 -38°（不挥），身体 2.6s 轻微前倾循环，眨眼加快到 2.2s 一轮眨两下。
//   nod 递增一次 —— 点头一次（头部 1s 内 6° → 0 → 5° → 0）。属性值只当「触发器」用，
//   靠「先摘掉 class、一帧后再挂上」重放动画（CSS 动画不换 class 不会重播）。
Component({
  properties: {
    w: { type: String, value: '128rpx' },   // 宽；高按 600/449 自动算
    lw: { type: String, value: '1.5rpx' },  // 闭眼弧线粗细（原图 5px，随尺寸换算）
    pose: { type: String, value: 'idle' },  // idle / think
    nod: {
      type: Number, value: 0,
      observer(n) {
        if (!n) return;
        this.clearNod();
        this.setData({ nodding: false });
        this._t1 = setTimeout(() => this.setData({ nodding: true }), 30);
        this._t2 = setTimeout(() => this.setData({ nodding: false }), 1100);
      }
    }
  },
  data: { live: true, nodding: false },
  pageLifetimes: {
    show() { this.setData({ live: true }); },
    hide() { this.clearNod(); this.setData({ live: false, nodding: false }); }
  },
  detached() { this.clearNod(); },
  methods: {
    clearNod() {
      if (this._t1) { clearTimeout(this._t1); this._t1 = null; }
      if (this._t2) { clearTimeout(this._t2); this._t2 = null; }
    }
  }
});
