// 问353 代办常驻条：代办中挂在「我的」「任务」页顶；退出代办＝身份回到运维本人
const proxy = require('../../utils/proxy.js');
Component({
  properties: { lite: { type: Boolean, value: false } },
  data: { p: null },
  lifetimes: { attached() { this.refresh(); } },
  pageLifetimes: { show() { this.refresh(); } },
  methods: {
    refresh() { this.setData({ p: proxy.get() }); },
    out() { this.setData({ p: null }); proxy.leave(); }
  }
});
