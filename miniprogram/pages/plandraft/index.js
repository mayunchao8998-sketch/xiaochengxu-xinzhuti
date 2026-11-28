// 2026-10-23 问088 L431：导入客户需求表批量起草提计划，逐张核对再提交。
// 起草只是草稿：不提交、不占库存、不占额度（表格由程序解析）。提交按钮只提交「已核对」的草稿，缺项不能提交，没有全选提交。
// 提交走问 AI 草稿卡同一条路：openIntent → submitFlow('submitPlan')（提交编号、连点、结果未明三态），一张一张来，结果未明就停下。
const { askFull, upPath } = require('../../utils/ai.js');
const { call, modal, alert: apiAlert } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');
const { getRole } = require('../../utils/role.js');
const { actAdmin } = require('../../utils/proxy.js');
const L = require('./logic.js');
const PD = require('../../utils/plandraft_cloud.js');   // 2026-11-04 问560：并入提计划页的云端草稿列表

Page({
  data: { lite: false, role: '', loading: false, error: '', has: false, cnt: { total: 0, checked: 0, todo: 0, missing: 0, done: 0 }, list: [], sheet: null, submitting: false, fullShow: false, fullOld: null },
  onLoad() {
    this._ds = []; this._sub = false;
    let lite = false; try { lite = require('../../utils/lite.js').lite(); } catch (e) {}
    this.setData({ lite: lite, role: actAdmin() ? 'admin' : getRole() });
    this.pick();
  },
  // ── 导入 ──
  pick() {
    if (!wx.chooseMessageFile) { this.setData({ error: '当前版本不能选文件' }); return; }
    wx.chooseMessageFile({ count: 1, type: 'file', extension: ['xlsx', 'xls', 'csv'], success: res => { const f = res && res.tempFiles && res.tempFiles[0]; if (f) this.upFile(f); },
      fail: () => { if (!this._ds.length) this.setData({ error: '没选文件，点下面「重新导入」' }); } });
  },
  upFile(f) {
    const name = String(f.name || ''), ext = (name.split('.').pop() || '').toLowerCase();
    if (['xlsx', 'xls', 'csv'].indexOf(ext) < 0) { this.setData({ error: '只支持 Excel 或 csv 表格' }); return; }
    if (f.size > 5 * 1024 * 1024) { this.setData({ error: '文件超过 5MB' }); return; }
    const seq = this._seq = (this._seq || 0) + 1;
    this.setData({ loading: true, error: '' });
    upPath('planbatch/', ext).then(cp => wx.cloud.uploadFile({ cloudPath: cp, filePath: f.path })).then(up => askFull('planBatch', { fileID: up.fileID })).then(r => {
      if (seq !== this._seq) return;
      if (!r || !r.ok || !r.data) { this.setData({ loading: false, error: (r && typeof r.msg === 'string' && /[一-龥]/.test(r.msg)) ? r.msg : '没读出来，请重新导入' }); return; }
      this._ds = (r.data.drafts || []).map(L.fromRaw);
      this.setData({ loading: false, error: r.data.truncated ? '表太长，只起草了前面部分' : '' });
      this.paint();
    }).catch(() => { if (seq === this._seq) this.setData({ loading: false, error: '没读出来，请重新导入' }); });
  },
  paint() {
    const role = this.data.role;
    this.setData({ has: this._ds.length > 0, cnt: L.counts(this._ds, role), list: L.view(this._ds, role) });
    if (this.data.sheet) this.sheetPaint();
  },
  // ── 逐张核对 ──
  byId(id) { return this._ds.filter(d => d.id === id)[0] || null; },
  openOne(e) { const d = this.byId(e.currentTarget.dataset.id); if (d && d.st !== 'busy' && d.st !== 'done') this.sheetOpen(d.id); },
  startCheck() {   // 逐张核对：从第一张还没核对的开始
    const role = this.data.role, d = this._ds.filter(x => ['todo', 'missing'].indexOf(L.stateOf(x, role)) >= 0)[0];
    if (d) this.sheetOpen(d.id);
  },
  sheetOpen(id) { this.setData({ sheet: { id: id, edit: false } }); this.sheetPaint(); },
  sheetPaint() {
    const s = this.data.sheet, d = s && this.byId(s.id); if (!d) { this.setData({ sheet: null }); return; }
    const role = this.data.role, miss = L.missingOf(d, role);
    this.setData({ sheet: {
      id: d.id, edit: s.edit, n: d.n, total: this._ds.length, customer: d.customer, project: d.project, address: d.address, date: d.date, manager: d.manager, admin: role === 'admin',
      pay: d.pay || (d.payBad ? d.payRaw : ''), payBad: d.payBad, tons: L.tonsFmt(L.totalMilli(d)), miss: miss, missText: miss.join('、'), st: L.stateOf(d, role),
      items: d.items.map((it, i) => ({ i: i, spec: it.spec, specRaw: it.specRaw, cands: it.cands, tons: it.milli ? L.tonsFmt(it.milli) : '', tonsRaw: it.tonsRaw, price: it.price ? String(it.price) : '' })),
      src: d.srcRows.length > 1 ? '需求表第 ' + d.srcRows[0] + '～' + d.srcRows[d.srcRows.length - 1] + ' 行' : '需求表第 ' + d.srcRows[0] + ' 行', first: d.n === 1, err: s.err || ''
    } });
  },
  sheetClose() { this.setData({ sheet: null }); },
  sheetPrev() { const s = this.data.sheet; if (!s || s.first) return; const d = this._ds[s.n - 2]; if (d) this.sheetOpen(d.id); },
  sheetEdit() { if (this.data.sheet) this.setData({ 'sheet.edit': true }, () => this.sheetPaint()); },
  sheetOk() {   // 核对无误：缺项的不能核对；核对后进下一张没核对的，没有了就收起
    const s = this.data.sheet, d = s && this.byId(s.id); if (!d || d.st === 'busy' || d.st === 'done') return;
    if (L.missingOf(d, this.data.role).length) { this.setData({ 'sheet.edit': true }, () => this.sheetPaint()); return; }
    d.ok = true;
    const role = this.data.role, nx = this._ds.filter(x => x.n > d.n && ['todo', 'missing'].indexOf(L.stateOf(x, role)) >= 0)[0];
    this.paint();
    if (nx) this.sheetOpen(nx.id); else this.setData({ sheet: null });
  },
  noop() {},
  inp(e) {   // 改：任何一处改动都让这张回到「待核对」，要重新点核对无误
    const s = this.data.sheet, d = s && this.byId(s.id); if (!d) return;
    const k = e.currentTarget.dataset.k, v = String(e.detail.value || '').trim().slice(0, 60), i = Number(e.currentTarget.dataset.i);
    if (k === 'customer' || k === 'project' || k === 'address' || k === 'manager') d[k] = v;
    else if (k === 'date') d.date = v;
    else if (k === 'tons' && d.items[i]) { d.items[i].tonsRaw = v; d.items[i].milli = L.milliOf(v); }
    else if (k === 'price' && d.items[i]) d.items[i].price = L.priceOf(v);
    else return;
    d.ok = false; d.err = ''; this.paint();
  },
  pickSpec(e) {
    const s = this.data.sheet, d = s && this.byId(s.id), i = Number(e.currentTarget.dataset.i), n = String(e.currentTarget.dataset.n || '');
    if (!d || !d.items[i] || d.items[i].cands.indexOf(n) < 0) return;
    d.items[i].spec = n; d.items[i].cands = []; d.ok = false; this.paint();
  },
  setPay() { const s = this.data.sheet, d = s && this.byId(s.id); if (!d) return; d.pay = L.PAY_OK; d.payBad = false; d.ok = false; this.paint(); },
  // ── 存入云端草稿（问560）：一份一份来，满了弹三选；没存的留在本页，不占名额 ──
  sheetSave() {
    const s = this.data.sheet, d = s && this.byId(s.id); if (!d || d.st === 'busy' || d.st === 'done' || this._sv) return;
    this._svId = d.id; this._saveOne({});
  },
  _saveOne(opt) {
    const d = this.byId(this._svId); if (!d) return;
    this._sv = true;
    PD.save(L.formOf(d), Object.assign({ kind: 'import' }, opt)).then(r => {
      this._sv = false;
      if (r && r.full) { this.setData({ fullShow: true, fullOld: r.oldest, sheet: null }); return; }
      this._ds = this._ds.filter(x => x.id !== d.id);
      this._ds.forEach((x, i) => { x.n = i + 1; });
      this.setData({ fullShow: false, sheet: null }); this.paint();
      wx.showToast({ title: '已存草稿', icon: 'none' });
    }).catch(err => { this._sv = false; apiAlert('没存上', err); });
  },
  fullOverwrite() { this._saveOne({ replaceOldest: true }); },
  fullToDelete() { this.setData({ fullShow: false }); require('../../utils/go.js').go('redirectTo', '/pages/plan/index?drafts=1&from=plandraft', { what: '提计划' }); },   // 问583：进提计划带 from=（d269，同其他 15 处）
  fullCancel() { this.setData({ fullShow: false }); },
  // ── 提交已核对 ──
  submitChecked() {
    if (this._sub) return;
    const role = this.data.role, list = L.submitList(this._ds, role);
    if (!list.length) return;
    this._sub = true; this.setData({ submitting: true });
    modal({ title: '提交已核对的计划', content: '提交已核对的 ' + list.length + ' 张，缺项和待核对的不提交。', confirmText: '提交', cancelText: '再看看' }).then(r => {
      if (!(r && (r.confirm === true || r === true))) throw { cancelled: true };
      return this.runOne(list, 0);
    }).catch(() => {}).then(() => { this._sub = false; this.setData({ submitting: false }); this.paint(); });
  },
  runOne(list, k) {
    if (k >= list.length) return Promise.resolve();
    const d = list[k];
    if (L.stateOf(d, this.data.role) !== 'checked') return this.runOne(list, k + 1);   // 提交途中被改过的不再提交
    d.st = 'busy'; d.err = ''; this.paint();
    const body = L.bodyOf(d);
    const withIt = () => d.intentId ? Promise.resolve(d.intentId) : call('openIntent', { kind: 'plan' }).then(x => { d.intentId = String((x && x.intentId) || ''); return d.intentId; });
    const sendIt = extra => withIt().then(id => submitFlow('submitPlan', Object.assign({}, body, { intentId: id }, extra || {})));
    return sendIt().catch(err => {
      if (!(err && err.nearDup)) throw err;
      return new Promise((resolve, reject) => modal({ title: '', content: String(err.message || ''), cancelText: '先不提', confirmText: '仍要新建',
        success: m => { if (m.confirm) sendIt({ dupOk: true }).then(resolve, reject); else reject(new Error(String(err.message || ''))); } }));
    }).then(res => {
      d.st = 'done'; d.code = String((res && (res.schemeCode || res.code)) || '已提交'); this.paint();
      return this.runOne(list, k + 1);
    }, err => {
      d.st = 'idle';
      if (err && err.unknown) { this.paint(); apiAlert('', err, { form: true }); throw err; }   // 结果未明：停下，不往下提别的，由人走三条出路
      d.err = String((err && (err.msg || err.errMsg || err.message)) || '没提交上，再试一次');
      this.paint();
      return this.runOne(list, k + 1);
    });
  }
});
