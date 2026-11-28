// 运维乙档④：手机号重新验证（照 docs/设计/五页预览-20261005/运维乙档-6手机号重新验证）。
// 只列要处理的账号、不显示手机号；「要求重新验证」要写原因；已在等的没有按钮。只运维（服务端再判，闻喜库账号服务端不列）。
const api = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');
const { guardPage } = require('../../utils/role.js');
const U = require('./unitStock.js');

const TAG = { manual: ['手动放行', ''], unverified: ['未验证', 'am'], reverify: ['等重新验证', 'am'], verified: ['已验证', 'gn'] };
function row(x) {
  const t = TAG[x.state] || ['', ''];
  return { id: String(x.id || ''), who: String(x.who || ''), roleName: String(x.roleName || ''), tag: t[0], cls: t[1], can: x.state !== 'reverify' };
}

Page({
  data: { lite: false, list: [], err: '', open: false, cur: null, reason: '', rerr: '', saving: false },
  onLoad() { if (!guardPage(['admin'])) return; this.setData({ lite: U.lite() }); this.load(); },
  load() {
    const me = this;
    api.call('qPhoneManual', {}).then(function (a) { me.setData({ list: (Array.isArray(a) ? a : []).map(row), err: '' }); },
      function (err) { me.setData({ err: (err && err.message) || '没读到' }); });
  },
  ask(e) { const it = this.data.list[e.currentTarget.dataset.i]; if (it && it.can) this.setData({ open: true, cur: it, reason: '', rerr: '' }); },
  close() { this.setData({ open: false }); },
  onReason(e) { this.setData({ reason: e.detail.value, rerr: '' }); },
  confirm() {
    const me = this, d = this.data;
    if (!d.cur || d.saving) return;
    const reason = String(d.reason || '').trim();
    if (!reason) { this.setData({ rerr: '写一句原因' }); return; }
    this.setData({ saving: true });
    submitFlow('requirePhoneReverify', { id: d.cur.id, reason: reason }).then(function () {
      me.setData({ saving: false, open: false });
      me.load();
    }, function (err) { me.setData({ saving: false }); if (err && err.message && !err.unknown) me.setData({ rerr: err.message }); else api.alert('', err); });
  }
});
