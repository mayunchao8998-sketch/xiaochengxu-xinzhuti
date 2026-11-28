// 老账号补资料提醒（2026-09-23 待办 0.7，规格 docs/规格-老账号补资料提醒-20260923.md）
//
// 老账号缺公司/所属单位不锁号、照常用（orgProfileBlocked 假），只提醒：
//   · 常驻提示条 bar()：内部四岗挂「我的」用户卡下，客户挂现货页最上面；四态互斥
//   · 限频弹窗 maybeAsk()：只在第一个页签页弹；首次立即弹，之后同一台设备最多每 3 天一次；
//     有待审不弹；被驳回的那条单独弹一次（不受 3 天限制），带驳回原因；补齐了永远不弹
// 新注册被锁的人不走这里，app.js 直接 reLaunch 去补。
const { call, modal } = require('./api.js');
const { submitFlow } = require('./submitFlow.js');   // 2026-09-24 C2 F11：写动作走三态（提交编号、连点、结果未明、提交时）
const { go } = require('./go.js');

const ASK_DAYS = 3;                      // 弹窗间隔（天）。要调就改这一个数（审核 2026-09-23 定 3 天）
const FIX_URL = '/pages/register/index?mode=edit&org=1';

function isGuest(me) { return !!me && me.role === 'guest'; }
function todoText(me) {
  return isGuest(me) && !me.company ? '还没填公司全称，批之前不能提计划' : '还没选所属单位，选好后领导批一下';   // 2026-10-03 审核 1640 乙：客户公司已填、缺的是单位，同内部岗
}
// 申请里「改成什么」：只列真变了的项（内部岗的公司名是服务端固定的，不算他改的）
// 2026-09-23 返修 W1：内部岗公司为空的老账号，diffs 里会带「公司全称 空 → 山西建投…」——那不是他填的，内部岗一律不列
function toText(diffs, me) {
  return (diffs || []).filter(function (x) { return x && x.from !== x.to && (isGuest(me) || x.label !== '公司全称'); })
    .map(function (x) { return x.label + ' ' + x.to; }).join('；');
}

// 提示条：me = 服务端 me；d = myProfileReq 的返回 { req, rejected }
// 返回 null 表示不显示；否则 { state, text, act: 'cancel'|'go'|'redo', actText, id }
function bar(me, d) {
  const q = d && d.req;
  if (q) {
    if (q.type === 'org') return { state: 'pending', text: '资料补全等领导批：' + (toText(q.diffs, me) || (isGuest(me) ? '公司全称' : '所属单位')), act: 'cancel', actText: '撤回', id: q._id };
    // 改姓名那条（2026-09-18 规格②），原样保留
    return { state: 'pending', text: '资料修改待审批：' + (q.diffs || []).map(function (x) { return x.label + ' ' + x.from + ' → ' + x.to; }).join('；'), act: 'cancel', actText: '撤回', id: q._id };
  }
  if (!me || !me.needsOrgProfile) return null;
  const rj = d && d.rejected;
  if (rj) return { state: 'rejected', text: '没通过：' + (rj.reviewNote || '领导没写原因'), act: 'redo', actText: '重新填 ›', id: rj._id };
  return { state: 'todo', text: todoText(me), act: 'go', actText: '去补全 ›' };
}

// 问092-7 R10：当前页挂了所属单位半屏（宿主页有 openOrgSheet，内部四岗才返回 true）就在原页升起；否则（客户岗、没挂的页）照旧整页跳。
function goFix() {
  const pgs = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  const pg = pgs[pgs.length - 1];
  if (pg && typeof pg.openOrgSheet === 'function' && pg.openOrgSheet()) return;
  go('navigateTo', FIX_URL, { what: '补全资料', hard: true });
}

let _cancelBusy = false;
function cancelReq(id, onDone) {
  if (!id) return;
  modal({
    title: '撤回申请',
    content: '撤回后资料保持原样，之后可以重新提。',
    confirmText: '撤回',
    success: function (m) {
      if (!m.confirm) return;
      if (_cancelBusy) return;   // 防连点：上一次撤回还在路上
      _cancelBusy = true;
      submitFlow('cancelRequest', { id: id })
        .then(function () { _cancelBusy = false; wx.showToast({ title: '已撤回', icon: 'success' }); onDone && onDone(); })
        .catch(function (err) { _cancelBusy = false; require('./api.js').alert('没能撤回', err); });
    }
  });
}

function get(k) { try { return wx.getStorageSync(k); } catch (e) { return ''; } }
function set(k, v) { try { wx.setStorageSync(k, v); } catch (e) { /* 存不下最坏多弹一次 */ } }

let _busy = false;
// 弹窗：调用方保证只在第一个页签页、不在表单/弹层中途调（app.js 页面守卫里按 route 判）
function maybeAsk(me, now) {
  if (_busy || !me || !me.needsOrgProfile || me.orgProfileBlocked) return Promise.resolve('skip');
  _busy = true;
  const t = now || Date.now();
  return call('myProfileReq').then(function (d) {
    if (d && d.req) return 'pending';                         // 已经补了、在等批：再催就是骚扰
    const rj = d && d.rejected;
    if (rj && get('orgAskRej') !== rj._id) {                  // 每条驳回只弹一次，不受 3 天限制
      set('orgAskRej', rj._id); set('orgAskAt', t);
      modal({ title: '资料没通过', content: '没通过的原因：' + (rj.reviewNote || '领导没写原因') + '。改好后再提一次。',
        confirmText: '重新填', cancelText: '稍后', success: function (m) { if (m.confirm) goFix(); } });
      return 'rejected';
    }
    const last = Number(get('orgAskAt') || 0);
    if (last && t - last < ASK_DAYS * 86400000) return 'wait';
    set('orgAskAt', t);
    // 2026-09-23 返修 W2：还有没处理的驳回（弹过一次了），3 天后再弹仍用驳回那套话——他选过、被驳了，不是「还没选」
    if (rj) {
      modal({ title: '资料没通过', content: '没通过的原因：' + (rj.reviewNote || '领导没写原因') + '。改好后再提一次。',
        confirmText: '重新填', cancelText: '稍后', success: function (m) { if (m.confirm) goFix(); } });
      return 'rejected';
    }
    const guest = isGuest(me);
    modal({
      title: guest ? '补一下公司全称' : '补一下所属单位',
      content: guest ? '你的账号还没填公司全称。填好后领导批一下，批之前不能提计划。'
        : '你的账号还没选所属单位。选好后领导批一下，期间照常使用。',
      confirmText: '去补全', cancelText: '稍后',
      success: function (m) { if (m.confirm) goFix(); }
    });
    return 'asked';
  }).catch(function () { return 'error'; }).then(function (r) { _busy = false; return r; });
}

module.exports = { ASK_DAYS, FIX_URL, bar, maybeAsk, goFix, cancelReq, todoText };
