// 山晋智能体建议·提醒（J05 定稿预览①②）：规格低于 N 吨告诉我的规则列表＋选规格抽屉；逻辑与设置页共用 watch.js。
// 开关关掉＝删这条；保存带版本号＋令牌；服务端不放行（读不到）＝显示未开放，不留上一次的规则。
const T = require('../../utils/aiTrade.js');
const WATCH = require('./watch.js');

Page(Object.assign({
  data: Object.assign({ busy: false, msg: '', lite: false }, WATCH.data),
  onLoad: function () {
    this._ep = T.epochOf();
    this.setData({ lite: require('../../utils/lite.js').lite() });
  },
  onShow: function () {
    this._alive = true;
    if (this._ep !== T.epochOf()) { this._ep = T.epochOf(); this._wt = null; this.setData(Object.assign({ busy: false, msg: '' }, WATCH.data)); }
    this.loadWatch();
  },
  onHide: function () { this._alive = false; },
  onUnload: function () { this._alive = false; },
  noop: function () {}
}, WATCH.methods));
