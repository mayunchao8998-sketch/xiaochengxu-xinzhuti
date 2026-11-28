// 问117 更多工具：低频业务工具收在这一页；每格显隐沿用原 wx:if，点了跳原来同样的目标。
const { go } = require('../../utils/go.js');
const { getRole } = require('../../utils/role.js');
const mt = require('../../utils/mineTools.js');
Page({
  data: { lite: false, bill: false, sfc: false, trial: false, report: false, ext: false, owner: false, quote: false, fundV: false },
  onLoad() {
    try { this.setData({ lite: require('../../utils/lite.js').lite() }); } catch (e) {}
    const f = mt.get();
    if (!f) { wx.navigateBack({ fail() {} }); return; }
    const m = mt.moreMode(f);
    this.setData({ bill: !!(m === 'ops' && f.canSaleBill), sfc: !!(m === 'ops' && f.canSfc && !f.bossOnly), trial: !!((m === 'fund' || m === 'ops') && f.canFund), report: !!(m === 'ops' && f.canBossReport), quote: !!(m && f.canQuote), fundV: !!(m === 'sales' && f.canFundView) });   // 问423
  },
  goClimit() { go('navigateTo', '/pages/climit/index', { what: '预付额度页', hard: true }); },   // 问736：业务经理只看
  goSaleBill() {
    if (getRole() === 'sales') { go('navigateTo', '/pages/pickup-tool/index?from=mine', { what: '提货开单页', hard: true }); return; }
    go('switchTab', '/pages/planexport/index', { what: '提货开单页', hard: true });
  },
  goSfc() { go('navigateTo', '/pages/binder/index?sfc=1', { what: '装订清单页', hard: true }); },
  goBinder() { go('navigateTo', '/pages/binder/index', { what: '装订清单页', hard: true }); },
  goMonthTrial() { go('navigateTo', '/pages/monthtrial/index', { what: '月末试结页', hard: true }); },
  goReport() { go('navigateTo', '/pages/report/index', { what: '经营报告' }); },
  goQuote() { go('navigateTo', '/pages/profit/index', { what: '出库定价' }); }   // 问423：同我的页 goQuote
});
