// -*- coding: utf-8 -*-
// 问499 应收四页共用：单位、页签、导出、读取失败。预览：docs 问451-应收（记账／对账／催收三枚胶囊，右上「导出」）。
const AP = require('./arlib.js');
const { call, alert } = require('../../utils/api.js');
const KEY = 'ar_unit';
const TABS = { ledger: '记账', statement: '对账', collect: '催收' };

function lastUnit() { try { const u = wx.getStorageSync(KEY); if (AP.AR_UNITS.indexOf(u) >= 0) return u; } catch (e) {} return AP.AR_UNITS[0]; }
function saveUnit(u) { try { wx.setStorageSync(KEY, u); } catch (e) {} }
function qs(o) { return Object.keys(o).filter(k => o[k] !== '' && o[k] != null).map(k => k + '=' + encodeURIComponent(o[k])).join('&'); }

// 单位：先试记住的，权限不够（另一家才有权看）就换另一家；两家都不行 → 返回 null
function pickUnitFor(want, fetcher) {
  const order = [want].concat(AP.AR_UNITS.filter(u => u !== want));
  const next = i => i >= order.length ? Promise.resolve(null)
    : fetcher(order[i]).then(d => ({ unit: order[i], data: d }), err => (i + 1 < order.length && /无权限|不存在/.test(String((err && err.message) || err))) ? next(i + 1) : Promise.reject(err));
  return next(0);
}

// 混进每页 Page 的方法
const methods = {
  onTabTap(e) {
    const t = e.currentTarget.dataset.t; if (t === this.data.tab) return;
    wx.redirectTo({ url: '/pages/arbook/' + t + '/index?' + qs({ unit: this.data.unit, ck: this.data.ck || '' }), fail: () => wx.showToast({ title: '没能打开，请重试', icon: 'none' }) });
  },
  onUnitTap() {
    wx.showActionSheet({ itemList: AP.AR_UNITS, success: r => { const u = AP.AR_UNITS[r.tapIndex]; if (u && u !== this.data.unit) { saveUnit(u); this.setData({ unit: u, ck: '' }, () => this.load()); } } });
  },
  onBackFail() { wx.showToast({ title: '没能打开，请重试', icon: 'none' }); }
};

function errText(err) { const m = String((err && (err.message || err.errMsg)) || err || ''); return /无权限|不存在/.test(m) ? '无权限或不存在' : (m || '读取失败'); }
// 问589 d772（B）：三页提交共用的错误处理——弹层字照写；结果未明另走共用三条出路（表单类，附「填的内容都还在」）
function formFail(page, field) { return function (err) { const o = { busy: false }; o[field] = errText(err); page.setData(o); if (err && err.unknown) alert('', err, { form: true }); }; }
module.exports = { AP, call, TABS, lastUnit, saveUnit, qs, pickUnitFor, methods, errText, formFail };
