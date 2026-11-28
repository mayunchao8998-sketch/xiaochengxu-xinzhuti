// 2026-10-17 Q10 错题列表（只运维；服务端 examWrong 再核）：这场没过的题，题目、岗位面、没过的原因。
const { askFull } = require('../../utils/ai.js');
const { go } = require('../../utils/go.js');

// 问385-26：岗位面是英文串（boss+sales+…）直接显示不可读，按岗位名译成中文，认不得的原样留着
const ROLE_NAME = require('../../utils/role.js').ROLE_NAME;
function faceText(f) { return String(f == null ? '' : f).split('+').map(x => ROLE_NAME[x] || x).join('、'); }

Page({
  data: { gx: 0, gy: 0, lite: false, loading: true, error: '', canRetry: false, split: '', list: [], prevWrong: null },
  onLoad(q) {
    try { wx.hideShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] }); } catch (e) { /* 旧基础库没有就算了 */ }
    this._id = q && q.runId;
    if (require('../../utils/role.js').getRole() !== 'admin' || !/^[A-Za-z0-9_-]{1,64}$/.test(String(this._id || ''))) { this._no = true; this.setData({ loading: false, error: '无权限' }); return; }
    this.setData({ lite: require('../../utils/lite.js').lite() });
    this.load();
  },
  onPullDownRefresh() { if (this._no) { wx.stopPullDownRefresh(); return; } this.load().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh()); },
  load() {
    this.setData({ loading: true, error: '', canRetry: false });
    return askFull('examWrong', { runId: this._id }).then(r => {
      if (!r || !r.ok || !r.data) { this.setData({ loading: false, error: (r && r.msg) || '没读到错题，请重试', canRetry: true }); return; }
      const d = r.data;
      this.setData({ loading: false, split: ({ dev: '练习卷', heldout: '留出卷', heldout2: '留出卷二' })[d.split] || '', list: (d.list || []).map(it => Object.assign({}, it, { face: faceText(it.face) })), prevWrong: d.prev ? d.prev.wrong : null });
    }).catch(() => this.setData({ loading: false, error: '没读到错题，请重试', canRetry: true }));
  },
  retry() { if (!this._no) this.load(); },
  open(e) {
    const id = e.currentTarget.dataset.id;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(String(id || ''))) return;
    go('navigateTo', '/pages/aiexam/detail?runId=' + this._id + '&id=' + id, { what: '错题详情' });
  }
});
