// 2026-10-16 G10 提醒门槛页（定稿预览 G10 配置页）：每行 名称＋一行条件、右侧数值（点一下改）、开关。数值与开关全存服务端（aiconfig/CONFIG.remind），
// 只有公司领导（含贸易分公司领导）与运维读写得了；这里不判断、不算数。
const { call, modal, alert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-10-24 F2-01：写动作走三态（编号防重、结果未明不叫没办成）
const { go } = require('../../utils/go.js');
function valText(r) { return r.vals.map(function (v) { return String(v.v); }).join(' / ') + ' ' + r.unit; }
const IC = { lowProfit: 'yen', lowPrice: 'yen', spread: 'chart', freightShare: 'truck', scaleLoss: 'list', holdA: 'box', idle: 'box', credit: 'doc', marginDrop: 'chart' };   // 重做-23c：行首图标
function view(r) { return { ic: IC[r.key] || 'check', key: r.key, name: r.name, sub: r.sub, on: r.on, vals: r.vals, text: valText(r), keys: r.keys }; }
Page({
  data: { lite: false, loading: true, error: '', rows: [], edit: '', ev: [] },
  onLoad() { try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {} },
  onShow() { this.load(); },
  load() {
    this.setData({ loading: true, error: '' });
    call('qRemindCfg', {}).then(d => {
      const rows = (d && d.rows) || [];
      this.setData({ loading: false, rows: rows.map(view), edit: '' });
    }).catch(() => this.setData({ loading: false, error: '现在没能读到，稍后再试。', rows: [] }));
  },
  save(patch) {
    return submitFlow('setRemindCfg', { patch: patch }).then(d => { this.setData({ rows: ((d && d.rows) || []).map(view), edit: '' }); })
      .catch(err => { alert('没改成', err); this.load(); });
  },
  toggle(e) {
    const r = this.data.rows[Number(e.currentTarget.dataset.i)]; if (!r) return;
    const off = {}; off[r.key] = r.on;   // 现在开着 → 关（off=true）
    this.save({ off: off });
  },
  openEdit(e) {
    const r = this.data.rows[Number(e.currentTarget.dataset.i)]; if (!r) return;
    this.setData({ edit: r.key, ev: r.vals.map(v => String(v.v)) });
  },
  onIn(e) { const ev = this.data.ev.slice(); ev[Number(e.currentTarget.dataset.j)] = e.detail.value; this.setData({ ev: ev }); },
  goInterview() { go('navigateTo', '/pages/remindcfg/interview', { what: '访谈页' }); },
  goDraft() { go('navigateTo', '/pages/remindcfg/draft', { what: '草稿页' }); },
  cancel() { this.setData({ edit: '' }); },
  commit() {
    const r = this.data.rows.find(x => x.key === this.data.edit); if (!r) return;
    const patch = {};
    for (let j = 0; j < r.keys.length; j++) { const n = Number(this.data.ev[j]); if (!Number.isFinite(n)) { modal({ title: '没改成', content: '请填数字', showCancel: false, confirmText: '知道了' }); return; } patch[r.keys[j]] = n; }
    this.save(patch);
  }
});
