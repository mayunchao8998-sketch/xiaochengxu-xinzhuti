// 问117 我的页工具精简：「更多工具」「AI 与提醒设置」两个二级页的显隐判定与旗标交接，全项目一份。
// 旗标由 pages/mine/index.js 的 roleFlags（本机视角）算出，进「我的」页时存一份，二级页读同一份，不另算岗位。
let cur = null;

// 更多工具里装什么，按岗位分：运维本人视角（各岗入口叠在一起，格数最多）收开销售结算单、收发存报表、装订清单、月末试结、外部寄存；
// 公司领导（有预付额度）收月末试结＋外部寄存；业务经理收外部寄存；运维本人视角另收经营报告（问812：月度回顾已移进设置半屏）（10-29 用户令运维全部功能可用，业务格仍 ≤ 6）；其余岗位不收，外部寄存直接上格。
function moreMode(f) {
  f = f || {};
  if (f.isBoss && !f.bossOnly) return 'ops';
  if (f.canFund) return 'fund';
  if (f.canSaleBill) return 'sales';
  return '';
}

// 「更多工具」格本身的显隐＝其下子项任一可见
function layout(f) {
  f = f || {};
  const m = moreMode(f);
  return {
    moreMode: m,
    showMore: m === 'ops' ? !!(f.canSaleBill || f.canSfc || f.canFund || f.canBossReport || f.canQuote) : m === 'fund' ? !!(f.canFund || f.canQuote) : (m === 'sales' ? !!(f.canFundView || f.canQuote) : false)   // 问423：出库定价收进来；有出库定价的岗位寄存货回主格
  };
}

// 「AI 与提醒设置」三组，行的条件沿用原业务工具格的 wx:if
function aiRows(f) {
  f = f || {};
  return {
    set: !!(f.canAiSet || f.isAdmin), mem: !!f.canAiMem, grant: !!f.canAiMem, pref: !!f.canPref,
    remind: !!f.canAiMem, cfg: !!f.canRemindCfg,
    qc: !!f.isAdmin, gate: !!f.isAdmin, perm: !!f.isAdmin
  };
}
function aiAny(f) { const r = aiRows(f); return Object.keys(r).some(k => r[k]); }

function set(f) { cur = Object.assign({}, f || {}); }
function get() { return cur; }

module.exports = { moreMode, layout, aiRows, aiAny, set, get };
