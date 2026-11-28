// 2026-10-16 G10～G14 盈利提醒条（审批卡／今天的提醒／结算页共用）。条里的字与数全部由服务端 remind_order 下发，这里只排版，不算数、不加说明。
// 点按钮向宿主抛 act：{ id, act }（看测算＝宿主滚到盈亏对照；去原单＝宿主跳原单）。
Component({
  properties: {
    items: { type: Array, value: [] },
    lite: { type: Boolean, value: false },
    hideGo: { type: Boolean, value: false }   // 已经在原单里时不画「去原单」
  },
  methods: {
    onAct: function (e) {
      const i = Number(e.currentTarget.dataset.i), it = (this.data.items || [])[i];
      if (it) this.triggerEvent('act', { id: it.id, act: it.act, item: it });
    }
  }
});
