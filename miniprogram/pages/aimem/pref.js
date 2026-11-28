// 问088补 L315：偏好按入口分设。问 AI 页的默认仓库、导出页的默认格式各存各的，改一个不动另一个。
// 只存本机（utils/x088a_local.js 的 prefGet/prefSet，key 带身份）；不走服务端。
const L = require('../../utils/x088a_local.js');
function view() {
  const P = L.PREF;
  const nm = (c, k) => (c.labels && c.labels[k]) || k, opt = c => c.opts.map(k => ({ v: k, t: nm(c, k) }));   // 存键不存名：显示名走 labels
  return { wh: L.prefGet('ask'), whName: nm(P.ask, L.prefGet('ask')), fmt: L.prefGet('exp'), fmtName: nm(P.exp, L.prefGet('exp')), whOpts: opt(P.ask), fmtOpts: opt(P.exp) };
}
Page({
  data: { lite: false, wh: '', whName: '', fmt: '', fmtName: '', whOpts: [], fmtOpts: [], pick: '' },
  onLoad() { try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {} this.setData(view()); },
  openWh() { this.setData({ pick: 'ask' }); },
  openFmt() { this.setData({ pick: 'exp' }); },
  closePick() { this.setData({ pick: '' }); },
  choose(e) {
    const entry = this.data.pick, v = String(e.currentTarget.dataset.v || '');
    if (entry && L.prefSet(entry, v)) this.setData(Object.assign(view(), { pick: '' }));
  }
});
