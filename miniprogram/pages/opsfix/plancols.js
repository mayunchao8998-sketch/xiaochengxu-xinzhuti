// 2026-11-04 问561（预览 问561-A/B）：运维改「客户需求表」的列名别名。九列固定（客户、规格、吨数必需，其余可清空），别名不能跨列重复；
// 保存只许运维（服务端判），每次保存记改动记录。这里只摆数据、收输入，校验在服务端再判一遍。
const api = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');
const { alert } = require('../../utils/api.js');
const { guardPage } = require('../../utils/role.js');
const U = require('./unitStock.js');

function copy(cols) { return cols.map(function (c) { return { key: c.key, name: c.name, need: c.need, aliases: c.aliases.slice() }; }); }
function view(cols, max) {
  return cols.map(function (c) {
    return { key: c.key, name: c.name, need: c.need, canAdd: c.aliases.length < max,
      items: c.aliases.map(function (t) { return { t: t, lock: c.need && c.aliases.length === 1 }; }) };
  });
}
function sig(cols) { return cols.map(function (c) { return c.aliases.join('|'); }).join('/'); }

Page({
  data: { lite: false, loaded: false, err: '', rows: [], log: [], dirty: false, saving: false, sheet: false, sheetName: '', val: '', verr: '' },
  onLoad() { if (!guardPage(['admin'])) return; this.setData({ lite: U.lite() }); },
  onShow() { if (!this.data.dirty) this.load(); },
  load() {
    const me = this;
    api.call('qPlanCols', {}).then(function (d) { me.fill(d); })
      .catch(function (err) { me.setData({ loaded: true, err: (err && err.message) || '没读到' }); });
  },
  fill(d) {
    this.cols = copy(d.cols || []); this.max = d.max || 12; this.base = sig(this.cols);
    this.setData({ loaded: true, err: '', rows: view(this.cols, this.max), log: d.log || [], dirty: false, saving: false });
  },
  sync() { this.setData({ rows: view(this.cols, this.max), dirty: sig(this.cols) !== this.base }); },
  // 问583：越岗进页或没读到数时 this.cols 未建，点击一律静默返回、不崩
  col(i) { return Array.isArray(this.cols) ? this.cols[i] : undefined; },
  del(e) {
    const c = this.col(Number(e.currentTarget.dataset.ci)), j = Number(e.currentTarget.dataset.j);
    if (!c || (c.need && c.aliases.length <= 1)) return;   // 必需列最后一个别名不让删
    c.aliases.splice(j, 1); this.sync();
  },
  clear(e) {
    const c = this.col(Number(e.currentTarget.dataset.ci));
    if (!c || c.need) return;
    c.aliases = []; this.sync();
  },
  openAdd(e) {
    const ci = Number(e.currentTarget.dataset.ci), c = this.col(ci); if (!c) return;
    this.ci = ci; this.setData({ sheet: true, sheetName: c.name, val: '', verr: '' });
  },
  onIn(e) { this.setData({ val: e.detail.value, verr: '' }); },
  closeSheet() { this.setData({ sheet: false, verr: '' }); },
  noop() {},
  confirmAdd() {
    const target = this.col(this.ci); if (!target) return;
    const s = String(this.data.val || '').replace(/[\u0000-\u001f<>]/g, '').trim();
    if (!s) { this.setData({ verr: '先填一个别名' }); return; }
    if (s.length > 20) { this.setData({ verr: '别名最长 20 个字' }); return; }
    for (let i = 0; i < this.cols.length; i++) {
      if (this.cols[i].aliases.indexOf(s) >= 0) { this.setData({ verr: i === this.ci ? '这一列已经有「' + s + '」' : '与「' + this.cols[i].name + '」列的别名「' + s + '」重复，不能再加' }); return; }
    }
    target.aliases.push(s); this.setData({ sheet: false, verr: '' }); this.sync();
  },
  save() {
    if (!this.data.dirty || this.data.saving || !Array.isArray(this.cols)) return;
    const me = this, cols = {};
    this.cols.forEach(function (c) { cols[c.key] = c.aliases; });
    this.setData({ saving: true });
    submitFlow('setPlanCols', { cols: cols }).then(function (d) { me.fill(d); wx.showToast({ title: '已保存', icon: 'none' }); })
      .catch(function (err) { me.setData({ saving: false }); alert('没存成', err); });
  }
});
