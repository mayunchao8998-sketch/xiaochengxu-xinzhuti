// 2026-09-25 审核 5ak 第 50b 条：结果未明核实（规格-50b-结果未明转核实-20260925 §2、§8）。只运维进得去，不进任何页签。
// 每件：动作 · 对象 ｜ 摘要 ｜ 痕迹 ｜ 提交人 · 时间；按服务端给的痕迹出按钮（有痕迹没完成只给「已办成」、查询出错先「重查」）。
// 判定前先弹一句后果警示，再填「依据一句」；服务端同样守（partial / unsure 拒作废），页面只管显示
const { call, modal, MODAL_WARN } = require('../../utils/api.js');
// 2026-10-10 Pa 路（Codex 0003 二-5，P071）：明确拒绝叫「没办成」（规格帧 9）；在等运维核实弹共用「已转运维核实」，不叫没办成
const AP = require('../../utils/api.js');
const alert = (t, e, o) => (e && e.verify && AP.verifyModal) ? AP.verifyModal(e.actName) : AP.alert(t, e, o);
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-10-24 F2-01：写动作走三态（编号防重、结果未明不叫没办成）
const { guardPage } = require('../../utils/role.js');
const { stamp } = require('../../utils/fmt.js');

const TRACE = { partial: '有痕迹，没完成', none: '没查到', unsure: '查询出错', done: '已完成' };
const WARN = { done: '提交人会看到办成，原编号再来只回放', void: '原编号作废，以后再来也不办，提交人要重交' };

Page({
  // 2026-09-27 T2（落实单 T2 附）：加「审计没写上」分组；待办点进来带 kind=auditMiss，只列这一组
  data: { lite: false, ready: false, err: '', list: [], busy: '', am: false, amReady: false, amErr: '', amList: [], amMore: false, focusId: '' },
  onLoad(q) {
    this.setData({ lite: require('../../utils/lite.js').lite() });
    if (!guardPage([])) return;
    const am = !!(q && q.kind === 'auditMiss');
    this.setData({ am: am });
    if (am) wx.setNavigationBarTitle({ title: '审计没写上' });
    this._loc = require('../../utils/todolocate.js').takeLocate('reqverify');   // 2026-10-05 wr1：待办只一件时直达那一件（rv:<件号>）
    this.load();
  },
  // 2026-10-05 wr1：已在栈里被复用（go.reuseInStack）时取一次性定位钥匙重定位（本页定位只在 onLoad 取）
  relocate() { const l = require('../../utils/todolocate.js').takeLocate('reqverify'); if (!l) return; this._loc = l; this.load(); },
  onPullDownRefresh() { this.load().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh()); },
  load() { return Promise.all([this.data.am ? null : this.loadRv(), this.loadAm()]); },
  loadAm() {
    return call('qAuditMiss', {}).then(d => {
      if (!d || !Array.isArray(d.list)) throw new Error('审计待办暂时查不到');
      const list = ((d && d.list) || []).map(x => ({ id: x._id, t: x.act || '一次操作', code: x.opKey || '', sum: x.note || '', fence: x.src === 'fence',
        who: [x.by || '', stamp(x.at) || x.ymd || ''].filter(Boolean).join('　') }));
      this.setData({ amReady: true, amErr: '', amList: list, amMore: !!(d && d.more) });
    }).catch(e => this.setData({ amReady: true, amErr: this.data.amList.length ? '加载失败，重试' : ((e && e.message) || '审计待办暂时查不到') }));
  },
  backfill(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || this.data.busy) return;
    this.setData({ busy: id });
    submitFlow('auditMissDone', { id: id }).then(() => { this.setData({ busy: '' }); this.loadAm(); },
      err => { this.setData({ busy: '' }); alert('没办成', err); this.loadAm(); });
  },
  loadRv() {
    return call('qReqVerify', {}).then(d => {
      if (!d || !Array.isArray(d.list)) throw new Error('没取到，请下拉刷新');
      const list = ((d && d.list) || []).map(x => ({ id: x._id, t: x.actName + (x.objNo ? '　' + x.objNo : ''), code: x.actCode || '', sum: x.summary || '',
        tr: (TRACE[(x.trace || {}).state] || '') + (((x.trace || {}).hits || []).length ? '：' + x.trace.hits.map(h => h.col + (h.no ? ' ' + h.no : '')).join('、') : ''),
        who: [x.byLabel || '', stamp(x.submitAt)].filter(Boolean).join('　'), canVoid: !!x.canVoid, recheck: !!x.recheck, noDone: x.noDone === true }));   // 2026-10-09 §三：AI 来源的件只能判「没办」
      this.setData({ ready: true, err: '', list: list });
      this._applyLoc();
    }).catch(e => this.setData({ ready: true, err: this.data.list.length ? '加载失败，重试' : ((e && e.message) || '没取到，请下拉刷新') }));
  },
  // 2026-10-05 wr1：在列表里就高亮滚过去；不在（别人已判定 / 不存在）问 resolveBiz：看得到说已办理，看不到同一句，问不到说网络不通
  _applyLoc() {
    const loc = this._loc; this._loc = null;
    const m = loc && loc.n === 1 ? /^rv:(.+)$/.exec(String(loc.codes[0] || '')) : null;
    if (!m) return;
    const id = m[1];
    if ((this.data.list || []).some(x => x.id === id)) {
      this.setData({ focusId: id });
      wx.nextTick(function () { wx.pageScrollTo({ selector: '.todofocus-wrap', duration: 300 }); });
      return;
    }
    call('resolveBiz', { bizType: 'reqverify', bizId: id }).then(r => wx.showToast({ title: r && r.ok ? '这件事已办理' : ((r && r.reason) || '无权限或不存在'), icon: 'none' }),
      () => wx.showToast({ title: '网络不通，请重试', icon: 'none' }));
  },
  recheck() { if (!this.data.busy) this.load(); },
  decide(e) {
    const id = e.currentTarget.dataset.id, v = e.currentTarget.dataset.v;
    if (!id || this.data.busy || (v !== 'done' && v !== 'void')) return;
    modal({ title: v === 'done' ? '已办成' : '没办', content: WARN[v], warn: true, success: r => {
      if (!r.confirm) return;
      modal({ title: '依据', editable: true, placeholderText: '依据', success: m => {
        if (!m.confirm) return;
        const why = String(m.content || '').trim();
        if (!why) return;
        this.setData({ busy: id });
        submitFlow('reqVerifyDecide', { caseId: id, verdict: v, why: why }).then(() => { this.setData({ busy: '' }); this.load(); },
          err => { this.setData({ busy: '' }); alert('没办成', err); });
      } });
    } });
  }
});
