// -*- coding: utf-8 -*-
// 问871：麦克风授权闸。问AI 两处按住说话（输入条话筒 recStart、对话态 cdVoiceStart）共用。
// 以前：授权失败 complete 里什么都不做、轻点静默取消、隐私指引没接，用户看到的只是「点了没反应」。
// ensure(done)：已授权 → done()；被拒过 → 弹「去设置」；没问过 → wx.authorize（隐私指引没同意时由 onNeedPrivacyAuthorization 的原生弹窗接）。
const HINT_HOLD = '按住说话';

function toast(t) { try { wx.showToast({ title: t, icon: 'none' }); } catch (e) {} }

function goSetting() {
  wx.showModal({ title: '麦克风未开启', content: '', confirmText: '去设置', success: r => { if (r && r.confirm && wx.openSetting) wx.openSetting(); } });
}

function ensure(done) {
  if (!wx.getSetting) { done(); return; }
  wx.getSetting({
    success: s => {
      const a = s && s.authSetting ? s.authSetting['scope.record'] : undefined;
      if (a === true) { done(); return; }
      if (a === false) { goSetting(); return; }
      wx.authorize({
        scope: 'scope.record',
        success: () => toast('已开启，再按住说话'),
        fail: err => {
          if (/privacy/i.test(String(err && err.errMsg || ''))) return;   // 隐私指引未同意：onNeedPrivacyAuthorization 已弹原生提示
          goSetting();
        }
      });
    },
    fail: () => toast('当前不能语音输入')
  });
}

// 隐私保护指引：未同意时微信回调这里。问871 撤半屏（问AI 外观 11-13 冻结，不加新半屏）：用原生弹窗提示、去设置；回调按不同意放回，调用方不挂住
let _reg = false;
function watchPrivacy() {
  if (_reg || !wx.onNeedPrivacyAuthorization) return;
  _reg = true;
  wx.onNeedPrivacyAuthorization(resolve => {
    resolve({ event: 'disagree' });
    wx.showModal({ title: '需先同意隐私保护指引', content: '', confirmText: '去设置', success: r => { if (r && r.confirm && wx.openSetting) wx.openSetting(); } });
  });
}

// 问871 撤半屏后只剩全局注册一次的原生弹窗，页面卸载无需解除；pages/aiask onUnload 仍调用，补一个空函数，免得卸载页面时抛 TypeError
function unwatchPrivacy() {}

module.exports = { ensure, goSetting, watchPrivacy, unwatchPrivacy, toast, HINT_HOLD };
