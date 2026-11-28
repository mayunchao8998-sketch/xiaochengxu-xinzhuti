// 问353 「替谁办」选人半屏：名单来自服务端 activeUsers（运维看得到全部启用账号，含全部单位全部岗位）
const { call } = require('../../../../utils/api.js');
const proxy = require('../../../../utils/proxy.js');
const { ROLE_NAME } = require('../../../../utils/role.js');
Component({
  properties: { show: { type: Boolean, value: false }, lite: { type: Boolean, value: false } },
  data: { q: '', mode: 'role', focus: false, groups: [], state: 'load', total: 0 },
  observers: { show(v) { if (v) this.open_(); } },
  methods: {
    open_() {
      this.setData({ q: '', mode: 'role', focus: false, state: 'load' });
      call('activeUsers').then(d => {
        this._rows = proxy.toRows(Array.isArray(d) ? d : [], ROLE_NAME);
        this.paint_();
      }).catch(() => { this._rows = null; this.setData({ state: 'fail' }); });
    },
    paint_() {
      const groups = proxy.group(this._rows || [], this.data.mode, this.data.q);
      this.setData({ groups: groups, total: (this._rows || []).length, state: groups.length ? 'ok' : (this.data.q ? 'none' : 'empty') });
    },
    onInput(e) { this.setData({ q: e.detail.value || '' }); this.paint_(); },
    onFocus() { this.setData({ focus: true }); },
    onBlur() { this.setData({ focus: false }); },
    clear() { this.setData({ q: '' }); this.paint_(); },
    pickMode(e) { const m = e.currentTarget.dataset.m; if (m === this.data.mode) return; this.setData({ mode: m }); this.paint_(); },
    retry() { this.open_(); },
    pick(e) {
      const uid = e.currentTarget.dataset.uid;
      const row = (this._rows || []).filter(r => r.uid === uid)[0];
      if (row) this.triggerEvent('pick', row);
    },
    onClose() { this.triggerEvent('close'); },
    noop() {}
  }
});
