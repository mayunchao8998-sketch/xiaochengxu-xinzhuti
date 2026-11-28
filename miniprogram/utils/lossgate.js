// 2026-10-16 G08 亏损单领导确认（前端只管弹窗与重发；放不放行由服务端定，绕过前端直接调云函数一样被拦）。
//   · 业务经理结算／开单算下来账面亏：服务端不放行，送公司领导，这里只告知「已送领导确认」，没有放行按钮。
//   · 领导自己操作：服务端回 needLossConfirm＋loss，这里弹一次「知道亏，照出」，点了带 confirmLossFen（账面盈亏分）重发；金额变了服务端再拦，再弹一次。
const { modal } = require('./api.js');
const submitFlow = require('./submitFlow.js').submitFlow;

function lossBody(loss) { return (loss && loss.text) ? String(loss.text) : '这单账面亏损'; }
// 宿主页放了 <loss-confirm id="lossConfirm"> 就弹数格确认卡（ctx.sec 卡头、ctx.leftText 左键）；没放的页退回系统弹窗。resolve：true＝知道亏，照出；false＝取消；'left'＝点了左键（ctx.leftText 给了才会出现）
function hostCard() {
  try {
    const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    const pg = pages && pages.length ? pages[pages.length - 1] : null;
    const c = pg && typeof pg.selectComponent === 'function' ? pg.selectComponent('#lossConfirm') : null;
    return c && typeof c.open === 'function' ? c : null;
  } catch (e) { return null; }
}
let _lossNote = '';   // 问088 L366：这一次确认附的备注（纯文本），点「知道亏，照出」后随重发带 confirmNote
function askConfirm(loss, changed, ctx) {
  _lossNote = '';
  const card = (ctx && ctx.card) ? ((ctx.host && typeof ctx.host.card === 'function' && ctx.host.card()) || hostCard()) : null;   // 2026-10-16 G08 遗留：先问发起动作的模块/页自己（pg-approve 内嵌卡），再退回当前页
  // 2026-10-24 G08 帧③：ctx.dialog 走居中小弹层「这单账面亏 X 元」
  if (card) return card.open({ loss: loss, changed: changed, sec: ctx.sec || '', leftText: ctx.leftText || '取消', dialog: ctx.dialog === true }).then(function (v) { _lossNote = (v === 'ok' && typeof card.getNote === 'function') ? String(card.getNote() || '') : ''; return v === 'ok' ? true : (v === 'left' && ctx.leftText ? 'left' : false); });
  return new Promise(function (resolve) {
    modal({ title: changed ? '账面盈亏变了，再确认一次' : '这单亏损', content: lossBody(loss), confirmText: '知道亏，照出', cancelText: '取消',
      success: function (m) { resolve(!!(m && m.confirm)); }, fail: function () { resolve(false); } });
  });
}
function tellPending(loss) {
  modal({ title: '已送领导确认', content: lossBody(loss) + '\n领导确认后这单才出账。', showCancel: false, confirmText: '知道了' });
}
// 写动作入口：返回 Promise；resolve 里 lossPending（已送领导）、lossCancelled（领导取消）是「没出账」，调用方据此不往下导出
function lossSubmit(action, data, ctx) {
  return submitFlow(action, data).then(function (res) {
    if (res && res.lossPending) { tellPending(res.loss); return res; }
    if (res && Array.isArray(res.lossPending) && res.lossPending.length) { tellPending(res.lossPending[0] && res.lossPending[0].loss); return res; }
    return res;
  }, function (err) {
    if (err && err.needLossConfirm && err.loss && err.loss.unit) {
      return askConfirm(err.loss, !!err.lossChanged, ctx).then(function (yes) {
        if (yes === 'left') return { lossCancelled: true, lossLeft: true };
        if (!yes) return { lossCancelled: true };
        return lossSubmit(action, Object.assign({}, data, { confirmLoss: true }, _lossNote ? { confirmNote: _lossNote } : {}), ctx);
      });
    }
    if (err && err.needLossConfirm && err.loss && Number.isFinite(Number(err.loss.bookFen))) {
      return askConfirm(err.loss, !!err.lossChanged, ctx).then(function (yes) {
        if (yes === 'left') return { lossCancelled: true, lossLeft: true };
        if (!yes) return { lossCancelled: true };
        return lossSubmit(action, Object.assign({}, data, { confirmLossFen: Number(err.loss.bookFen) }, _lossNote ? { confirmNote: _lossNote } : {}), ctx);
      });
    }
    return Promise.reject(err);
  });
}
module.exports = { lossSubmit, askConfirm, tellPending };
