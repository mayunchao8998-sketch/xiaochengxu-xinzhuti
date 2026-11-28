// 计划的动作（2026-09-23 待办 C1，规格-C1 §三之1）：同一笔计划只有**一套**动作函数。
// 审批列表卡、业务经理计划页、我的计划卡、计划详情钉底栏都 require 这一份——卡上留的那一颗高频动作和详情里点的是同一个函数。
// 按钮显不显由服务端下发的 acts（权限状态表）定，这里只管「点了之后怎么问、怎么调、办完怎么收」。
//
// host：调用方页面给的四个口子
//   busy(id)   —— 置忙 / 清忙（id 为空串 = 清）；isBusy() 在忙就不响应
//   ok(text)   —— 办完的回执（页面的 okSign 对勾）
//   reload(text) —— 办完就地刷新（详情：留在本页显示新状态；列表：卡就地变新状态，text 是回执）
// 失败一律弹原话，不静默。
const { call, dropCache, alert, askNotice, modal } = require('./api.js');
const { submitFlow } = require('./submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const LG = require('./lossgate.js');   // G08 亏损单领导确认：批准遇账面亏弹「知道亏，照出」


function w3(p) { return Number(p.w !== undefined ? p.w : (p.totalWeight || p.weight || 0)).toFixed(3); }
function codeOf(p) { return String(p.schemeCode || p.code || ''); }
function finish(host, text) { host.busy(''); dropCache(); host.ok(text); host.reload(text); }   // reload 拿到回执：列表卡据此就地显示真实结果（批准被拦转退回时不能写成「已批准」）
function failed(host, title) { return function (err) { host.busy(''); alert(title, err); }; }
function reason(title, ph, confirmText, cb, danger) {
  // 2026-09-23 占位字统一（§85-3）：本文件 placeholder 只写字段名，不写举例 / 样例值 / 必填选填 / 规则说明
  modal({ title: title, editable: true, placeholderText: ph, confirmText: confirmText || '提交', danger: !!danger,
    success: function (m) {
      if (!m.confirm) return;
      const note = String((m.content === undefined ? '' : m.content) || '').trim();
      if (note.length < 2) { wx.showToast({ title: '要写原因', icon: 'none' }); return; }
      cb(note);
    } });
}
function confirmAction(host, options, success) {
  const opt = Object.assign({}, options || {}), done = success || opt.success;
  delete opt.success;
  if (host && typeof host.confirm === 'function') return host.confirm(opt, done);
  return modal(Object.assign({}, opt, { success: done }));
}

// 领导 · 批准（规格 §2.2：确认弹窗保留，标题写「批准 单号 · 吨数？」，不写解释句——1.16）
// p：_id / schemeCode / w|totalWeight / lockMode / mode / noQuoteN / badN / credit / amt（先货后款时弹窗写进应收多少）；opts.rows：列表卡原来会把补齐的行一起送回（详情不传，服务端用计划上的行）
function approve(p, host, opts) {
  if (!p || host.isBusy()) return;
  if (p.noQuoteN) { modal({ title: p.noQuoteN + ' 行没有单价', content: '没有单价批不了。驳回让业务经理把报价填上再报。', showCancel: false, confirmText: '知道了' }); return; }
  if (p.badN) { wx.showToast({ title: '规格或吨数不全', icon: 'none' }); return; }
  // 2026-09-23 待办 C1 返修（审核）：D24「批准后按未回款建单，X 元进应收」是动作前的后果警示（1.16 §72 续已回补），
  // 列表卡上那一句随小票拿掉了——挪进确认弹窗（列表、详情同一个弹窗），先货后款的单批之前一定看得到
  const warn = [];
  if (p.lockMode) warn.push('锁货单：锁定货物与价格，暂不出提货申请单');
  if (p.credit && p.amt) warn.push('批准后按未回款建单，' + p.amt + ' 元进应收');   // C1 小尾巴：没有金额（缺报价）时这句不出——缺报价闸本来就拦住批准
  const gt = p.gross || (p.pl && p.pl.fifo && p.pl.grossText) || '';   // 问108-10：本单 FIFO 毛利、批准后余预付（服务端只给公司领导与运维），弹窗里直接看到
  if (gt) warn.unshift('本单 FIFO 毛利 ' + gt + ' 元');
  if (p.ppLeft) warn.splice(gt ? 1 : 0, 0, '批准后余预付 ' + p.ppLeft + ' 元');
  confirmAction(host, { title: '批准 ' + codeOf(p) + '　' + w3(p) + ' 吨？', content: warn.join('\n'), confirmText: '批准',
    success: function (m) {
      if (!m.confirm) return;
      host.busy(p._id);
      const args = { id: p._id, pass: true, seenRev: Number(p.rev) || 0 };   // 2026-09-24 第 1-2 批 F12：回传所见版本；老单没 rev 按 0 传（undefined 会被序列化丢掉，服务端当成没带版本拒）
      if (opts && opts.rows) args.rows = opts.rows;
      if (opts && opts.chosen) args.chosen = opts.chosen;   // 2026-11-08 问774b：领导选用的方案（profit／breakeven），服务端写 decision.chosen
      askNotice().then(function () { return LG.lossSubmit('reviewPlan', args, { card: true, host: host, sec: codeOf(p) + (p.customerName ? '　' + p.customerName : '') + '　' + w3(p) + ' 吨', leftText: '驳回' }); }).then(function (d) {
        if (d && d.lossCancelled) { host.busy(''); if (d.lossLeft) reject(p, host); return; }   // 确认卡左键「驳回」＝走原驳回流程（要写原因）
        finish(host, '已批准' + ((d && (d.code || (Array.isArray(d.codes) ? d.codes.join('、') : ''))) ? '　' + (d.code || d.codes.join('、')) : ''));
      }).catch(function (err) {
        host.busy('');
        // B4：批的那一刻库存被别人扣了——弹和原来一样的「库存不够，批不了 → 退回」（规格 §2.3 第二条）
        const msg = String((err && (err.message || err.errMsg)) || err || '');
        // 2026-09-27 第 79 条 §3.1（审核 5dx 定文案）：和别的单同时批、批后核超了——不走退回，「没批」，知道了就刷新
        if (msg.indexOf('刷新再批') >= 0) { modal({ title: '没批', content: codeOf(p) + '｜库存超了，可能两张都退回｜刷新再批', showCancel: false, confirmText: '知道了', success: function () { dropCache(); host.reload(''); } }); return; }
        // 79 §3.1：四项有一项证明不了，服务端已自动开运维核实件
        if (msg.indexOf('在等运维核实') >= 0) { modal({ title: '已转运维核实', content: '审批计划｜结果未明｜等运维核实', showCancel: false, confirmText: '知道了', success: function () { dropCache(); host.reload(''); } }); return; }
        if (msg.indexOf('库存不够') >= 0 && p.mode !== 'direct') { offerReturn(p, host, msg); return; }
        alert('批准失败', err);
      });
    } });
}

// B4 退回（服务端按此刻库存重算差额写进原因；领导可补一句）
function doReturn(p, host, extra) {
  host.busy(p._id);
  askNotice().then(function () { return submitFlow('reviewPlan', { id: p._id, pass: false, returnShort: true, note: String(extra || '').trim(), seenRev: Number(p.rev) || 0 }); })   // 2026-09-24 F12：老单没 rev 按 0 传（undefined 会被序列化丢掉，服务端当成没带版本拒）
    .then(function () { finish(host, '已退回'); }).catch(failed(host, '退回失败'));
}
// 被拦之后：先把差多少给领导看（能反悔），再问要不要补一句（两个按钮都退回）——原 planapprove.offerReturn 原样
function offerReturn(p, host, msg) {
  modal({ title: '库存不够，批不了', content: msg + '\n\n退回给提交人改吨数重提？差多少系统会自动写进退回原因。',
    confirmText: '退回', cancelText: '先不动',
    success: function (m) {
      if (!m.confirm) return;
      modal({ title: '要补一句吗（选填）', editable: true, placeholderText: '说明',
        confirmText: '退回', cancelText: '不补，退回', success: function (m2) { doReturn(p, host, m2.confirm ? m2.content : ''); } });
    } });
}
// 详情页已经算出缺口（横幅上写着差多少）：主按钮「退回改吨数」→ 一次确认（可补一句）= 2 下（规格 §2.3 第一条、步数表）
function returnShort(p, host) {
  if (!p || host.isBusy()) return;
  modal({ title: '退回 ' + codeOf(p) + ' 改吨数？', editable: true, placeholderText: '说明',
    confirmText: '退回', cancelText: '先不动',
    success: function (m) { if (m.confirm) doReturn(p, host, m.content); } });
}

// 领导 · 驳回（原因必填，原弹窗）
function reject(p, host) {
  if (!p || host.isBusy()) return;
  if (host && typeof host.confirm === 'function') {
    const submit = function (note) {
      host.busy(p._id);
      askNotice().then(function () { return submitFlow('reviewPlan', { id: p._id, pass: false, note: note, seenRev: Number(p.rev) || 0 }); })
        .then(function () { finish(host, '已驳回'); }).catch(failed(host, '退回失败'));
    };
    return confirmAction(host, { title: '驳回原因', editable: true, placeholderText: '驳回原因', confirmText: '驳回', danger: true }, function (m) {
      if (!m.confirm) return;
      const note = String((m.content === undefined ? '' : m.content) || '').trim();
      if (note.length < 2) { wx.showToast({ title: '要写原因', icon: 'none' }); return; }
      submit(note);
    });
  }
  reason('驳回原因', '驳回原因', '驳回', function (note) {
    host.busy(p._id);
    askNotice().then(function () { return submitFlow('reviewPlan', { id: p._id, pass: false, note: note, seenRev: Number(p.rev) || 0 }); })   // 2026-09-24 F12：老单没 rev 按 0 传（undefined 会被序列化丢掉，服务端当成没带版本拒）
      .then(function () { finish(host, '已驳回'); }).catch(failed(host, '驳回失败'));
  }, true);
}

// 领导 · 撤回申请：同意 / 不同意（原 planapprove.passWithdraw / denyWithdraw）。w：{ _id(申请), code, reason, exported }
function passWithdraw(w, host) {
  if (!w || host.isBusy()) return;
  modal({ title: '批准撤回 ' + (w.code || '') + '？',
    content: w.exported ? '提货申请单已经出了，批准后连同提货申请单一起作废' : '批准后这张计划作废，货退回库存',
    danger: true, confirmText: '批准撤回',
    success: function (m) {
      if (!m.confirm) return;
      host.busy(w._id);
      submitFlow('reviewRequest', { id: w._id, pass: true, note: '', seenRev: Number(w.rev) || 0 }).then(function () { finish(host, '已同意撤回'); }).catch(failed(host, '没能批准'));   // 2026-09-24 F12：老单没 rev 按 0 传（undefined 会被序列化丢掉，服务端当成没带版本拒）
    } });
}
function denyWithdraw(w, host) {
  if (!w || host.isBusy()) return;
  reason('不同意撤回', '原因', '提交', function (note) {
    host.busy(w._id);
    submitFlow('reviewRequest', { id: w._id, pass: false, note: note }).then(function () { finish(host, '已回复不同意'); }).catch(failed(host, '没能提交'));
  });
}

// 业务经理 · 确认报领导（原 salesplan.claim 的载荷，一个字段不少）。raw：服务端给的原始计划
function confirmPayload(r) {
  const trucks = Array.isArray(r.trucks) ? r.trucks : [];
  const rowOf = function (x) {
    return { cat: x.cat, spec: x.spec, grade: x.grade || '', weight: Number(x.weight) || 0, pieces: Number(x.pieces) || 0,
      quotePrice: Number(x.quotePrice) || 0, weightType: x.weightType || '', factory: x.factory || '',
      reachDate: x.reachDate || '', note: x.note || '', projectName: x.projectName || '', address: x.address || '' };
  };
  return { planId: r._id,
    trucks: trucks.map(function (t) { return { truckNo: t.truckNo || '', driver: t.driver || '', driverPhone: t.driverPhone || '', driverIdNo: t.driverIdNo || '', rows: (t.rows || []).map(rowOf) }; }),
    rows: trucks.length ? [] : (r.rows || []).map(rowOf),
    customerName: r.customerName || '', projectName: r.projectName || '', address: r.address || '',
    contactor: r.contactor || '', contactorPhone: r.contactorPhone || '',
    salesManager: r.salesManager || '', channel: r.channel || 'external', payMode: r.payMode || 'prepay',
    planDate: r.planDate || '', delivery: r.delivery || 'self', region: r.region || '', freight: Number(r.freight) || 0,
    lockMode: !!r.lockMode };
}
// 报价没填齐（有吨数的行没单价）→ 主按钮变「填报价再报」
function quoteMissing(r) {
  const rows = Array.isArray(r.trucks) && r.trucks.length ? [].concat.apply([], r.trucks.map(function (t) { return t.rows || []; })) : (r.rows || []);
  return rows.some(function (x) { return (Number(x.weight) || 0) > 0 && !((Number(x.quotePrice) || 0) > 0); });
}
function confirm(raw, host) {
  if (!raw || host.isBusy()) return;
  modal({ title: '确认报领导　' + codeOf(raw) + '？', content: '', confirmText: '报领导',
    success: function (m) {
      if (!m.confirm) return;
      host.busy(raw._id);
      askNotice().then(function () { return submitFlow('confirmPlan', confirmPayload(raw)); })
        .then(function () { finish(host, '已提交' + (codeOf(raw) ? '　' + codeOf(raw) : '') + '，等领导审批'); }).catch(failed(host, '确认失败'));
    } });
}
function fillQuote(raw) {
  const url = '/pages/plan/index?edit=' + raw._id + '&mode=confirm&from=detail';
  require('./go.js').go('navigateTo', url, { what: '提计划页', hard: true });   // 2026-09-24 C13-6：走 go.js（失败两档提示、栈满 redirectTo）
}
// 业务经理 · 退回客户（原因必填）
function rejectCustomer(p, host) {
  if (!p || host.isBusy()) return;
  reason('退回客户', '退回原因', '退回', function (note) {
    host.busy(p._id);
    submitFlow('rejectCustomerPlan', { planId: p._id, note: note }).then(function () { finish(host, '已退回客户'); }).catch(failed(host, '退回失败'));
  }, true);
}

// 客户 · 撤回（业务经理确认前）
function cancelMine(p, host) {
  if (!p || host.isBusy()) return;
  modal({ title: '撤回 ' + codeOf(p) + '？', content: '撤回后这条计划作废', confirmText: '撤回', danger: true,
    success: function (m) {
      if (!m.confirm) return;
      host.busy(p._id);
      submitFlow('cancelMyPlan', { planId: p._id, reason: '客户撤回', seenRev: Number(p.rev) || 0 }).then(function () { finish(host, '已撤回'); }).catch(failed(host, '撤回失败'));   // 2026-09-24 F12：老单没 rev 按 0 传（undefined 会被序列化丢掉，服务端当成没带版本拒）
    } });
}
// 客户 / 业务经理 · 申请撤回（确认之后，领导批）
function applyWithdraw(p, host) {
  if (!p || host.isBusy()) return;
  reason('申请撤回', '撤回原因', '提交申请', function (note) {
    host.busy(p._id);
    submitFlow('applyPlanWithdraw', { planId: p._id, reason: note }).then(function () { finish(host, require('./stview.js').doneLine('已申请撤回', p.schemeCode || '', 'request', { status: 'pending' })); }).catch(failed(host, '没能提交'));   // 2026-09-24 F11 话术（设计复核 202，审核定）④
  }, true);
}
// 撤回「撤回申请」这条申请本身。rid：申请 id
function cancelWithdrawReq(rid, host) {
  if (!rid || host.isBusy()) return;
  modal({ title: '撤回这条撤回申请？', content: '', confirmText: '撤回',
    success: function (m) {
      if (!m.confirm) return;
      host.busy(rid);
      submitFlow('cancelRequest', { id: rid }).then(function () { finish(host, '已撤回申请'); }).catch(failed(host, '没能撤回'));
    } });
}
// 客户 / 业务经理 · 去提货（锁货单出提货申请单）。2026-09-23 C1 返修（审核）：叫法统一成规格用词「去提货」——
// 详情钉底栏、我的计划卡、提计划页、提货页四处同一个名字、同一个函数、同一个确认框
function issuePickup(p, host) {
  if (!p || host.isBusy()) return;
  modal({ title: '去提货' + (codeOf(p) ? '　' + codeOf(p) : '') + '？', content: '锁的货和价原样转成提货申请单，锁的价直接带进结算', confirmText: '去提货',
    success: function (m) {
      if (!m.confirm) return;
      host.busy(p._id);
      submitFlow('issuePickup', { id: p._id }).then(function () { finish(host, require('./stview.js').doneLine('已出提货申请单', p.schemeCode || '', 'plan', { status: 'approved', exported: false })); }).catch(function (err) {   // 2026-09-24 F11 话术（设计复核 202，审核定）④
        host.busy('');
        alert('还不能去提货', err);   // 2026-09-24 F11：走 alert，结果未明时换「还没确认是否提交上」
      });
    } });
}
// 问734 · 补价：待定价的锁货单由提交人或对应业务经理补单价（半屏在宿主页：host.openPriceSheet）；提交后进「待确认价」，库存不再动
function fillPrice(p, host) {
  if (!p || host.isBusy()) return;
  if (typeof host.openPriceSheet === 'function') host.openPriceSheet(p);
}
function submitPrice(p, prices, host) {
  if (!p || host.isBusy()) return;
  host.busy(p._id);
  askNotice().then(function () { return submitFlow('fillPlanPrice', { planId: p._id, prices: prices, seenRev: Number(p.rev) || 0 }); })
    .then(function () { finish(host, '已补价，等领导确认价'); }).catch(failed(host, '补价失败'));
}
// 领导 · 确认价：只确认价，不再核库存；账面亏走亏损单确认（和批准同一张确认卡）；不通过＝价清空退回待定价
function confirmPrice(p, host) {
  if (!p || host.isBusy()) return;
  confirmAction(host, { title: '确认价 ' + codeOf(p) + '　' + w3(p) + ' 吨？', content: '库存已按审批核减，这里不再动', confirmText: '确认价',
    success: function (m) {
      if (!m.confirm) return;
      host.busy(p._id);
      const args = { planId: p._id, pass: true, seenRev: Number(p.rev) || 0 };
      askNotice().then(function () { return LG.lossSubmit('confirmPlanPrice', args, { card: true, host: host, sec: codeOf(p) + (p.customerName ? '　' + p.customerName : '') + '　' + w3(p) + ' 吨', leftText: '驳回' }); }).then(function (d) {
        if (d && d.lossCancelled) { host.busy(''); if (d.lossLeft) rejectPrice(p, host); return; }
        finish(host, '已确认价');
      }).catch(failed(host, '确认价失败'));
    } });
}
function rejectPrice(p, host) {
  if (!p || host.isBusy()) return;
  confirmAction(host, { title: '驳回价 ' + codeOf(p) + '？', confirmText: '驳回', danger: true, success: function (m) {
    if (!m.confirm) return;
    host.busy(p._id);
    askNotice().then(function () { return submitFlow('confirmPlanPrice', { planId: p._id, pass: false, seenRev: Number(p.rev) || 0 }); })
      .then(function () { finish(host, '已驳回价，退回补价'); }).catch(failed(host, '驳回失败'));
  } });
}
// 提交人 · 改了重提（进提计划页，改完回详情）
function resubmit(p) {
  const url = '/pages/plan/index?edit=' + p._id + '&mode=resubmit&from=detail';
  require('./go.js').go('navigateTo', url, { what: '提计划页', hard: true });   // 2026-09-24 C13-6：走 go.js（失败两档提示、栈满 redirectTo）
}

// 页面给 host 的常用写法：busyId 放在 data 里、okSign 是页面方法、load 刷新
function hostOf(page, reload) {
  return {
    busy: function (id) { page.setData({ busyId: id || '' }); },
    isBusy: function () { return !!page.data.busyId; },
    ok: function (t) { if (page.okSign) page.okSign(t); else wx.showToast({ title: t, icon: 'success' }); },
    reload: reload || function () { page.load(); },
    // 2026-10-16 G08 遗留：槽内模块（pg-approve）里的确认卡宿主页 selectComponent 取不到，由模块自己（page）取
    card: function () { try { const c = page && typeof page.selectComponent === 'function' ? page.selectComponent('#lossConfirm') : null; return c && typeof c.open === 'function' ? c : null; } catch (e) { return null; } }
  };
}

module.exports = { approve: approve, returnShort: returnShort, offerReturn: offerReturn, reject: reject,
  passWithdraw: passWithdraw, denyWithdraw: denyWithdraw, confirm: confirm, confirmPayload: confirmPayload, quoteMissing: quoteMissing,
  fillQuote: fillQuote, rejectCustomer: rejectCustomer, cancelMine: cancelMine, applyWithdraw: applyWithdraw,
  cancelWithdrawReq: cancelWithdrawReq, issuePickup: issuePickup, fillPrice: fillPrice, submitPrice: submitPrice, confirmPrice: confirmPrice, rejectPrice: rejectPrice, resubmit: resubmit, hostOf: hostOf };
