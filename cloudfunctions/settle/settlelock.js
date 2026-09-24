// 结算锁死线（马超 2026-09-11：「结算可以申请修改，是从今天之前的不可以修改锁死」）
// 北京时间 2026-09-11 00:00 之前结算的单永久闭环；之后结算的可以走申请修改/撤销结算。
// 「什么时候结算的」认单据日志里结算那一步的真实时间（结算日期字段可手填、可能往前填），
// 找不到结算日志的一律按锁死处理。
// **与 cloudfunctions/api/index.js 的 settleFrozen 逐字同口径，改一处必须改另一处。**
const SETTLE_LOCK_BEFORE = Date.parse('2026-09-17T16:00:00Z');   // 2026-09-17 上线封账：北京 9-18 00:00（与云函数同步）
const SALE_ACT = /销售结算/;
const BUY_ACT = /采购人工结算|结算回填|由结算单补录/;
const SALE_UNDO = /撤销销售结算/;
const BUY_UNDO = /撤销采购结算|批准撤销结算/;

function settleMoment(o, re, undo) {
  // 认「最后一次撤销之后」的第一条结算日志：封账前结过的行，封账后再补结别的行（又写一条结算日志）不能把整单解封；
  // 撤销后重结的，按重结那次算。日志时间可能被序列化成字符串或 {$date}，都认。
  const at = function (l) { const v = l && l.t && l.t.$date !== undefined ? l.t.$date : (l && l.t); return new Date(v).getTime() || 0; };
  const logs = (o && o.logs) || [];
  let lastUndo = 0, t = 0;
  logs.forEach(function (l) { const act = String((l && l.act) || ''); if (undo.test(act)) lastUndo = Math.max(lastUndo, at(l)); });
  logs.forEach(function (l) {
    const act = String((l && l.act) || '');
    if (!re.test(act) || /撤销/.test(act)) return;
    const v = at(l);
    if (v && v >= lastUndo && (!t || v < t)) t = v;
  });
  return t;
}

function settleFrozen(o) {
  if (!o) return false;
  if (o.saleSettleStatus === 'settled') {
    let t = settleMoment(o, SALE_ACT, SALE_UNDO);
    if (!t && o.mode === 'direct' && o.createTime) t = new Date(o.createTime).getTime() || 0;
    if (!t || t < SETTLE_LOCK_BEFORE) return true;
  }
  if ((o.items || []).some(function (x) { return x && x.settled === true; })) {
    const t = settleMoment(o, BUY_ACT, BUY_UNDO);
    if (!t || t < SETTLE_LOCK_BEFORE) return true;
  }
  return false;
}

// 封账日的中文写法（「2026 年 9 月 18 日」）：界面上凡是要说这个日子的一律取这里，
// 别在 wxml 里写死——过了那天写死的话就成了错话（2026-09-18 走查五）。
function lockDayText() {
  const b = new Date(SETTLE_LOCK_BEFORE + 8 * 3600000);   // 锁死线就是北京时间当天 00:00
  return b.getUTCFullYear() + ' 年 ' + (b.getUTCMonth() + 1) + ' 月 ' + b.getUTCDate() + ' 日';
}

module.exports = { settleFrozen: settleFrozen, SETTLE_LOCK_BEFORE: SETTLE_LOCK_BEFORE, lockDayText: lockDayText };
