// 山晋智能体建议·入口数字（10-04 待办 T07，22 §4/§7.5）：只读后端 tradeList 的 counts.mine，读不到就说读不到，绝不回 0。
// 问796：入口胶囊（any＝true，不分类型）写「N 条建议」，不再借首页签名（待处理／待我决定…）；any＝false 仍给首页签名。
// 返回 { state:'ok', n, role, scopeLabel } | { state:'off' } | { state:'fail' }；调用方按 state 决定出不出数字、出不出入口。
const T = require('./aiTrade.js');
const TB = require('./aiTradeTabs.js');
// 10-04 待办 T07 审核裁定：下列错误码也按关着处理（闻喜库、资料不全、未验手机、未登录、客户公司无效、岗位无效）
const OFF_RE = /OFF|DISABLED|NOT_ENABLED|ROLE_OFF|WENXI_DENIED|PROFILE_INCOMPLETE|PHONE_UNVERIFIED|LOGGED_OUT|GUEST_COMPANY_INVALID|ROLE_INVALID/;

// any＝true：不分类型数全部待办（我的页红点）；否则按首页签口径（库管只数「待核数量」）
function mineCount(any) {
  return T.read('tradeConfig').then(function (c) {
    if (!c || !c.ok) return { state: OFF_RE.test(String((c && c.code) || '')) ? 'off' : 'fail' };
    const role = c.data.role, first = TB.tabsOf(role)[0];
    if (!first) return { state: 'off' };
    const ask = { tab: 'mine', limit: 1 };
    if (first.type && !any) ask.type = first.type;
    return T.read('tradeList', ask).then(function (r) {
      if (!r || !r.ok) return { state: OFF_RE.test(String((r && r.code) || '')) ? 'off' : 'fail', role: role, scopeLabel: c.data.scopeLabel || '' };
      const n = r.data && r.data.counts && r.data.counts.mine;
      if (!Number.isSafeInteger(n) || n < 0) return { state: 'fail', role: role, scopeLabel: c.data.scopeLabel || '' };
      return { state: 'ok', n: n, role: role, label: any ? '条建议' : first.label, scopeLabel: c.data.scopeLabel || '' };
    });
  });
}
module.exports = { mineCount: mineCount };
