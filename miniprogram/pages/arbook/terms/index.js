// -*- coding: utf-8 -*-
// 问499 提计划页「付款条件」半屏：账期天数、起算、利率单位、利率、逾期利率。
// 从提计划页经本地存储 ar_terms_out 取当前值，确定后写回 ar_terms_back 并返回，计划页 onShow 取走。服务端仍是最终判定。
const AP = require('../arlib.js');
const DAYS3 = [15, 30, 60];
Page({
  data: { dayList: DAYS3, startList: AP.STARTS, unitList: AP.RATE_UNITS, rateList: AP.RATES.day, days: '30', dayCustom: false, startBy: 'ship', unit: 'day', rate: '0.5', rateCustom: false, free: false, over: '', err: '' },
  onLoad() {
    let t = null; try { t = wx.getStorageSync('ar_terms_out'); } catch (e) {}
    if (!t || !t.days) return;
    const u = t.rateUnit === 'year' ? 'year' : 'day', list = AP.RATES[u], free = Number(t.rate) === 0 && t.rate != null;
    const rate = free ? String(list[0]) : String(t.rate == null ? 0.5 : t.rate);
    this.setData({ days: String(t.days), dayCustom: DAYS3.indexOf(Number(t.days)) < 0, startBy: t.startBy || 'ship', unit: u, rateList: list, free: free, rate: rate, rateCustom: !free && list.map(String).indexOf(rate) < 0,
      over: t.overdueRate != null && (free || t.overdueRate !== t.rate) ? String(t.overdueRate) : '' });
  },
  close() { wx.navigateBack({ fail: () => wx.showToast({ title: '没能返回，请重试', icon: 'none' }) }); },
  noop() {},
  setDays(e) { this.setData({ days: String(e.currentTarget.dataset.v), dayCustom: false, err: '' }); },
  openDays() { this.setData({ dayCustom: true, err: '' }); },
  setStart(e) { this.setData({ startBy: e.currentTarget.dataset.v }); },
  toggleFree() { this.setData({ free: !this.data.free, err: '' }); },
  setUnit(e) { const u = e.currentTarget.dataset.v === 'year' ? 'year' : 'day'; if (u === this.data.unit) return; this.setData({ unit: u, rateList: AP.RATES[u], rate: String(AP.RATES[u][0]), rateCustom: false, over: '', err: '' }); },
  setRate(e) { this.setData({ rate: String(e.currentTarget.dataset.v), rateCustom: false, err: '' }); },
  openRate() { this.setData({ rateCustom: true, err: '' }); },
  onDays(e) { this.setData({ days: String(e.detail.value || '').replace(/\D/g, '').slice(0, 3), err: '' }); },
  onRate(e) { this.setData({ rate: String(e.detail.value || '').replace(/[^\d.]/g, '').slice(0, 5), err: '' }); },
  onOver(e) { this.setData({ over: String(e.detail.value || '').replace(/[^\d.]/g, '').slice(0, 5), err: '' }); },
  submit() {
    const D = this.data, raw = { days: D.days, startBy: D.startBy, rateUnit: D.unit, rate: D.free ? '0' : D.rate, overdueRate: D.over };
    if (D.free && D.over === '') { this.setData({ err: D.unit === 'year' ? '免息只免账期内利息，请填写逾期年化' : '免息只免账期内利息，请填写逾期日息' }); return; }
    if (!D.free && D.rate === '') { this.setData({ err: '请填写利率' }); return; }
    const bad = AP.checkTerms(raw);
    if (bad) { this.setData({ err: bad }); return; }
    try { wx.setStorageSync('ar_terms_back', AP.packTerms(raw)); } catch (e) {}
    this.close();
  }
});
