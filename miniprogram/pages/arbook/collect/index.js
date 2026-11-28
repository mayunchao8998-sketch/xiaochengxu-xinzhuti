// -*- coding: utf-8 -*-
// 问499 应收·催收（预览 ar-collect-750）：账龄四格（万元）、逾期客户（逾期金额、下次跟进），底部「记一次催收」「导出催收表」。
// 数据 qArAging；记一次催收 addArFollow（电话／上门／函件、备注、下次跟进、对方答应的金额）。
const C = require('../common.js'), AP = C.AP;
const { exportXls } = require('../../../utils/xls.js');
const { submitFlow } = require('../../../utils/submitFlow.js');

Page(Object.assign({
  data: { tab: 'collect', unit: AP.AR_UNITS[0], ready: false, err: '', canExport: false, bk: [], rows: [], names: [], keys: [],
    sheet: false, ci: 0, ways: AP.FOLLOW_WAYS, way: '电话', note: '', nextAt: '', promise: '', busy: false, serr: '' },
  onLoad(q) { this.setData({ unit: AP.AR_UNITS.indexOf(q && q.unit) >= 0 ? q.unit : C.lastUnit() }); },
  onShow() { this.load(); },
  onPullDownRefresh() { this.load().then(() => wx.stopPullDownRefresh(), () => wx.stopPullDownRefresh()); },
  load() {
    return C.pickUnitFor(this.data.unit, u => C.call('qArAging', { ownerUnit: u }).then(d => C.call('qArList', { ownerUnit: u }).then(l => ({ a: d, l: l })))).then(r => {
      if (!r) { this.setData({ ready: true, err: '无权限或不存在' }); return; }
      C.saveUnit(r.unit);
      const a = r.data.a || {}, b = a.bucketsFen || [], lb = a.labels || ['未到期', '1～30 天', '31～60 天', '60 天以上'];
      const rows = (a.overdue || []).map(x => ({ key: x.customerKey, name: x.customerName, tag: AP.overdueTag(x.maxOverdueDays), days: x.maxOverdueDays, over: AP.yuan(x.overdueFen),
        last: String(x.lastFollowAt || '').slice(5, 10), next: String(x.nextFollowAt || '').slice(5, 10),
        due: String(x.earliestDue || '').slice(5, 10),
        lastTxt: x.lastFollowAt ? ['上次跟进 ' + String(x.lastFollowAt).slice(5, 10), x.lastFollowWay || '', x.lastNote || ''].filter(Boolean).join('　') : '' }));
      this.setData({ unit: r.unit, ready: true, err: '', canExport: !!r.data.l.canAdjust,
        bk: lb.map((t, i) => ({ k: t.replace('~', '～') + '（万元）', v: AP.wan(b[i]), c: i === 1 ? 'amb' : (i >= 2 ? 'red' : '') })),
        rows: rows, keys: rows.map(x => x.key), names: rows.map(x => x.name) });
    }).catch(e => this.setData({ ready: true, err: C.errText(e) }));
  },
  onRow(e) { wx.redirectTo({ url: '/pages/arbook/statement/index?' + C.qs({ unit: this.data.unit, ck: e.currentTarget.dataset.k }), fail: this.onBackFail }); },
  openSheet() { if (!this.data.rows.length) { wx.showToast({ title: '没有逾期客户', icon: 'none' }); return; } this.setData({ sheet: true, ci: 0, way: '电话', note: '', nextAt: '', promise: '', serr: '' }); },
  closeSheet() { this.setData({ sheet: false }); },
  noop() {},
  onCust(e) { this.setData({ ci: Number(e.detail.value) || 0 }); },
  onWay(e) { this.setData({ way: e.currentTarget.dataset.w }); },
  onNote(e) { this.setData({ note: String(e.detail.value || '').slice(0, 500) }); },
  onNext(e) { this.setData({ nextAt: e.detail.value }); },
  onPromise(e) { this.setData({ promise: String(e.detail.value || '').replace(/[^\d.,]/g, '').slice(0, 15) }); },
  submit() {
    const D = this.data; if (D.busy) return;
    const k = D.keys[D.ci]; if (!k) { this.setData({ serr: '请选客户' }); return; }
    this.setData({ busy: true, serr: '' });
    submitFlow('addArFollow', { ownerUnit: D.unit, customerKey: k, way: D.way, note: D.note, nextAt: D.nextAt, promiseAmountFen: AP.fenOf(D.promise) }).then(() => {
      wx.showToast({ title: '已记上', icon: 'success' }); this.setData({ sheet: false, busy: false }); this.load();
    }).catch(C.formFail(this, 'serr'));
  },
  onExport() { exportXls({ type: 'ar', kind: 'aging', ownerUnit: this.data.unit }); }
}, C.methods));
