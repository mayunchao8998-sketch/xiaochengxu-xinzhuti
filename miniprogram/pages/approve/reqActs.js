// 修改 / 作废申请的审批动作（2026-09-23 待办 C1，规格-C1 §四）：审批页的申请卡和出库单详情「修改申请待审批」块用同一份。
// host 同 utils/planActs.js 的 hostOf（busy / isBusy / ok / reload）。
// r：{ _id, code, typeText, isVoid, diffs:[{label,from,to}] }
const { call, dropCache, alert, modal } = require('../../utils/api.js');
const { submitFlow } = require('../../utils/submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）

function approveReq(r, host) {
  if (!r || host.isBusy()) return;
  const detail = r.isVoid ? '批准后这张单作废，不再计入库存与资金。'
    : ((r.diffs || []).map(function (d) { return d.label + '：' + d.from + ' → ' + d.to; }).join('\n') || '（无明细）');
  modal({ title: '批准' + (r.typeText || '') + '　' + (r.code || ''), content: detail + '\n\n批准后系统立即应用。', confirmText: '批准', ok: true,
    success: function (m) {
      if (!m.confirm) return;
      host.busy(r._id);
      submitFlow('reviewRequest', { id: r._id, pass: true, seenRev: Number(r.rev) || 0 }).then(function (res) {   // 2026-09-24 第 1-2 批 F12：回传所见版本；老单没 rev 按 0 传（undefined 会被序列化丢掉，服务端当成没带版本拒）
        host.busy(''); dropCache();
        // 2026-09-03 起任一领导签了就落地；pending 分支只为兼容没重新部署的云函数（原 approve 页原样）
        if (res && res.pending) wx.showToast({ title: '已会签 ' + res.signed + '/' + res.total + '，等其他领导', icon: 'none' });
        else host.ok('已批准' + (r.code ? '　' + r.code : ''));
        host.reload();
      }).catch(function (err) { host.busy(''); alert('操作失败', err); });
    } });
}

function denyReq(r, host) {
  if (!r || host.isBusy()) return;
  // 2026-09-23 占位字统一（§85-3）：本文件 placeholder 只写字段名，不写举例 / 样例值 / 必填选填 / 规则说明
  modal({ title: '驳回' + (r.typeText || '') + '　' + (r.code || ''), editable: true, placeholderText: '驳回原因',
    confirmText: '驳回', danger: true,
    success: function (m) {
      if (!m.confirm) return;
      host.busy(r._id);
      submitFlow('reviewRequest', { id: r._id, pass: false, note: m.content || '' }).then(function () {
        host.busy(''); dropCache(); host.ok('已驳回' + (r.code ? '　' + r.code : '')); host.reload();
      }).catch(function (err) { host.busy(''); alert('操作失败', err); });
    } });
}

module.exports = { approveReq: approveReq, denyReq: denyReq };
