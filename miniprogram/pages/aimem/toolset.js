// 问117 AI 与提醒设置：原「我的」页业务工具格里的设置类入口收在这一页，分 AI、提醒、运维三组（问205-65：提醒三处并一页两段、AI 记忆开关并入「AI 记住的」管理半屏）；
// 每行显隐沿用原 wx:if（旗标取自「我的」页本机视角那一份），点了跳原来同样的目标。
const { go } = require('../../utils/go.js');
const mt = require('../../utils/mineTools.js');
Page({
  data: { lite: false, r: {}, g1: false, g2: false, g3: false },
  onLoad() {
    try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {}
    const f = mt.get();
    if (!f) { wx.navigateBack({ fail() {} }); return; }
    const r = mt.aiRows(f);
    this.setData({ r: r, g1: r.set || r.mem || r.grant || r.pref, g2: r.remind || r.cfg, g3: r.qc || r.perm });
  },
  goAiSet() { require('../../utils/aiTradeNav.js').toSettings(); },
  goAiMem() { go('navigateTo', '/pages/aimem/index', { what: 'AI 记住的' }); },
  goAiGrant() { go('navigateTo', '/pages/aigrant/index', { what: 'AI 授权' }); },
  goPref() { go('navigateTo', '/pages/aimem/pref', { what: '偏好' }); },
  goAiRemind() { go('navigateTo', '/pages/aimem/remind', { what: '提醒' }); },
  goAiQc() { go('navigateTo', '/pages/aiqc/index', { what: 'AI 质检' }); },
  goAiPerm() { go('navigateTo', '/pages/aimem/perm', { what: 'AI 权限' }); }
});
