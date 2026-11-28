// 运维乙档③：我的最近操作（照 docs/设计/五页预览-20261005/运维乙档-5我的最近操作）。
// 近 7 天本人做过的作废、确认、结算；能撤的给按钮，点了跳到原来的撤销入口（详情页 / 提货页），不新增直接撤销。
const api = require('../../utils/api.js');
const { go } = require('../../utils/go.js');
const { guardPage, getRole } = require('../../utils/role.js');
const R = require('../../utils/recentOps.js');   // 2026-10-10 Codex 0003 第 10 项：有本人记录和能力的岗位都能进；按钮只给本岗能走的原撤销路径
const U = require('./unitStock.js');

const BTN = { keeperConfirmBill: '撤销确认', settleSale: '撤销销售结算', settleItem: '申请撤销结算', reviewRequest: '申请恢复作废' };
function p2(n) { return (n < 10 ? '0' : '') + n; }
function when(ms) {
  const d = new Date(ms), t = new Date();
  const hm = p2(d.getHours()) + ':' + p2(d.getMinutes());
  return d.toDateString() === t.toDateString() ? '今天 ' + hm : p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + hm;
}
function row(x, role) {
  let tag = '已不能撤', cls = '', btn = '';
  if (x.open) {
    if (x.action === 'applyRequest') { tag = x.state === 'pending' ? '等领导批' : '已批准'; btn = x.state === 'pending' ? '撤回申请' : '申请恢复作废'; }
    else if (x.action === 'reviewRequest') tag = '申请恢复作废';
    else tag = '可撤销';
    cls = 'gn';
    if (!btn) btn = BTN[x.action] || '';
    if (!x.id) btn = '';
    if (!R.undoOk(role, x.undo)) btn = '';   // 服务端给的撤销路径本岗走不了（如业务经理的销售结算要领导撤）：只显示状态，不给按钮
  }
  return { action: x.action, label: x.label, code: x.code || '', id: x.id || '', when: when(Number(x.at) || 0), tag: tag, cls: cls, btn: btn };
}

Page({
  data: { lite: false, list: [], loaded: false, err: '' },
  onLoad() { if (!guardPage(R.ROLES)) return; this.setData({ lite: U.lite() }); },
  onShow() {
    const me = this;
    api.call('qMyRecentOps', {}).then(function (a) {
      const role = getRole(); me.setData({ list: (Array.isArray(a) ? a : []).map(function (x) { return row(x, role); }), loaded: true, err: '' });
    }, function (err) { me.setData({ loaded: true, err: (err && err.message) || '没读到' }); });
  },
  undo(e) {
    const it = this.data.list[e.currentTarget.dataset.i];
    if (!it || !it.id) return;
    if (it.action === 'keeperConfirmBill') go('navigateTo', '/pages/pickup-tool/index?oid=' + encodeURIComponent(it.id) + '&from=opsfix', { what: '提货页', hard: true });
    else go('navigateTo', '/pages/detail/index?id=' + encodeURIComponent(it.id) + '&from=opsfix', { what: '单据详情', hard: true });   // 2026-10-05 终版合并：进详情带 from（C13-2，d259）
  }
});
