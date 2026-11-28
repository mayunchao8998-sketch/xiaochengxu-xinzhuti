// 2026-10-19 问088 L407 开票申请草稿：已结算出库单预勾（程序定），人勾选确认后才提交开票申请。
// 吨数、金额全由服务端现算（qInvDraft／submitInvApply），本页只显示和合计；提交只传单 id。只开票，不涉及应收。
const { call, alert } = require('../../../utils/api.js');
const { submitFlow } = require('../../../utils/submitFlow.js');
const fmt = require('../../../utils/fmt.js');
const money = v => fmt.money(Number(v) || 0);
const tons = v => (Math.round((Number(v) || 0) * 1000) / 1000).toFixed(3);

Page({
  data: { lite: false, step: 'draft', groups: [], loaded: false, error: '', busy: false, selN: 0, selTons: '0.000', selAmt: '0.00', apps: [] },
  onLoad() {
    this.setData({ lite: require('../../../utils/lite.js').lite() });
    this.load();
  },
  load() {
    call('qInvDraft').then(d => {
      const groups = ((d && d.groups) || []).map(g => ({ party: g.party, rows: (g.rows || []).map(r => Object.assign({}, r, { tonsText: tons(r.tons), amountText: money(r.amount) })) }));
      this.setData({ groups, loaded: true, error: '' }, () => this.sum());
    }).catch(err => this.setData({ loaded: true, error: String((err && err.message) || '没加载出来，请稍后再试').slice(0, 60) }));
  },
  sum() {
    let n = 0, w = 0, a = 0;
    this.data.groups.forEach(g => g.rows.forEach(r => { if (r.on) { n++; w += Number(r.tons) || 0; a += Number(r.amount) || 0; } }));
    this.setData({ selN: n, selTons: tons(w), selAmt: money(a) });
  },
  toggle(e) {
    const d = e.currentTarget.dataset, k = 'groups[' + d.g + '].rows[' + d.i + '].on';
    const g = (this.data.groups || [])[d.g], row = g && (g.rows || [])[d.i]; if (!row) return;   // 2026-10-24 审核：行不存在直接返回，不抛错
    this.setData({ [k]: !row.on }, () => this.sum());
  },
  submit() {
    if (this.data.busy || !this.data.selN) return;
    const ids = [];
    this.data.groups.forEach(g => g.rows.forEach(r => { if (r.on) ids.push(r.id); }));
    this.setData({ busy: true, error: '' });
    submitFlow('submitInvApply', { ids }).then(d => {
      const apps = ((d && d.apps) || []).map(a => Object.assign({}, a, { tonsText: tons(a.tons), amountText: money(a.amount) }));
      this.setData({ busy: false, step: 'done', apps });
      wx.setNavigationBarTitle({ title: '开票申请' });
    }).catch(err => {
      if (err && err.unknown) alert('', err, { form: true });   // 问088 L407 补：结果未明接共用三条出路（d772），勾选都还在
      const msg = String((err && err.message) || '');
      this.setData({ busy: false, error: err && err.unknown ? '还没确认是否提交上' : (/[一-龥]/.test(msg) && msg.length <= 80 ? msg : '服务暂不可用，请稍后再试') });
    });
  }
});
