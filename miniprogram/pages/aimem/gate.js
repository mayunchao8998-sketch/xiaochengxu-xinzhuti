// 2026-10-19 问088 L189：运维按岗位开关 AI 记忆（业务经理、物采、库管、领导）。读写都走 api aiMemOp（gateGet／gate，只认运维）。
const { call, modal } = require('../../utils/api.js');
const ITEMS = [{ k: 'sales', name: '业务经理' }, { k: 'purchase', name: '物采' }, { k: 'keeper', name: '库管' }, { k: 'boss', name: '领导' }];
Page({
  data: { lite: false, loading: true, error: '', items: ITEMS.map(x => ({ k: x.k, name: x.name, on: false })), busy: false },
  onLoad() { try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {} },
  onShow() { this.load(); },
  paint(g) { this.setData({ items: ITEMS.map(x => ({ k: x.k, name: x.name, on: !!(g && g[x.k]) })) }); },
  retry() { this.load(); },
  load() {
    this.setData({ loading: true, error: '' });
    call('aiMemOp', { op: 'gateGet' }).then(d => { this.setData({ loading: false }); this.paint(d && d.gate); })
      .catch(() => this.setData({ loading: false, error: '现在没能读到，稍后再试。' }));
  },
  toggle(e) {
    const k = String(e.currentTarget.dataset.k || ''); if (!k || this.data.busy) return;
    const cur = this.data.items.filter(x => x.k === k)[0]; if (!cur) return;
    this.setData({ busy: true });
    const patch = {}; patch[k] = !cur.on;
    call('aiMemOp', { op: 'gate', patch }).then(d => { this.setData({ busy: false }); this.paint(d && d.gate); })
      .catch(err => { this.setData({ busy: false }); modal({ title: '没存上', content: String((err && err.message) || '稍后再试'), showCancel: false, confirmText: '知道了' }); });
  }
});
