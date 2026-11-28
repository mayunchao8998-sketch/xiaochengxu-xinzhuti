// T3 提交成功对勾。用法：
//   <oksign id="ok" />          // 页面 json 里 usingComponents 注册
//   this.selectComponent('#ok').play('已提交')
// play() 自带收场，页面不用管什么时候关。
Component({
  properties: {
    // 对勾下面那行字。不传就只有一个对勾——有些场合不需要再说一遍
    text: { type: String, value: '已提交' }
  },
  data: { show: false, out: false, classic: false },
  // 2026-10-10 P075：定稿成功层为深色玻璃盒；冻结任务页保持原白盒，不随全局改
  attached() {
    try { const ps = getCurrentPages(); const r = ps.length ? ps[ps.length - 1].route : ''; if (r === 'pages/wxtask/index') this.setData({ classic: true }); } catch (e) {}
  },
  methods: {
    noop() {},   // 走查 V3：动画期间拦住滑动
    play(text, done) {
      if (typeof text === 'string') this.setData({ text: text });
      this.setData({ show: true, out: false });
      if (this._t) clearTimeout(this._t);
      if (this._t2) clearTimeout(this._t2);
      // 描完停留一下再收：1s 演完（勾 .68s + 晕和字的余波）+ .3s 让人看清
      // 先挂 out 让它抬着淡出，.26s 之后才真的拆节点
      this._t = setTimeout(() => { this._t = null; this.setData({ out: true }); }, 1300);
      this._t2 = setTimeout(() => {
        this._t2 = null;
        this.setData({ show: false, out: false });
        if (typeof done === 'function') done();
      }, 1560);
    }
  },
  detached() {
    if (this._t) { clearTimeout(this._t); this._t = null; }
    if (this._t2) { clearTimeout(this._t2); this._t2 = null; }
  }
});
