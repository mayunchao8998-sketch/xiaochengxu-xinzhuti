// 问088 L308 动作白名单：运维按岗位开关 AI 的「通知」「生成草稿」；提交、审批、出库固定不开放。读写走 aiConfig／setAiConfig.actionWhite，真正拦在服务端。
const { config, askFull } = require('../../utils/ai.js');
const ROLES = [{ k: 'sales', n: '业务经理' }, { k: 'purchase', n: '物采' }, { k: 'keeper', n: '库管' }];
const KEYS = [{ k: 'notify', n: '通知' }, { k: 'draft', n: '生成草稿' }];
const dflt = () => { const o = {}; ROLES.forEach(r => { o[r.k] = {}; KEYS.forEach(k => { o[r.k][k.k] = true; }); }); return o; };
Page({
  data: { lite: false, loading: true, error: '', roles: ROLES, keys: KEYS, fixed: ['提交', '审批', '出库'], role: 'sales', white: dflt(), saving: false },
  onLoad() { try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {} },
  onShow() { this.load(); },
  retry() { this.load(); },
  load() {
    config(true).then(c => {
      if (!c || !c.actionWhite) { this.setData({ loading: false, error: '只有运维能改' }); return; }
      const w = dflt();
      ROLES.forEach(r => KEYS.forEach(k => { w[r.k][k.k] = !(c.actionWhite[r.k] && c.actionWhite[r.k][k.k] === false); }));
      this.setData({ loading: false, error: '', white: w });
    }).catch(() => this.setData({ loading: false, error: '没读到，稍后再试' }));
  },
  pickRole(e) { this.setData({ role: e.currentTarget.dataset.k }); },
  toggle(e) {
    if (this.data.saving) return;
    const role = this.data.role, key = e.currentTarget.dataset.k, cur = (this.data.white || {})[role];
    if (!cur || !key) return;   // 2026-10-24 审核：岗位或开关不存在直接返回
    const v = !cur[key];
    this.setData({ saving: true, ['white.' + role + '.' + key]: v });
    askFull('setAiConfig', { actionWhite: { [role]: { [key]: v } } }).then(r => {
      this.setData({ saving: false });
      if (!r || !r.ok) { this.setData({ ['white.' + role + '.' + key]: !v }); wx.showToast({ title: '没改成功', icon: 'none' }); }
    }).catch(() => { this.setData({ saving: false, ['white.' + role + '.' + key]: !v }); wx.showToast({ title: '没改成功', icon: 'none' }); });
  }
});
