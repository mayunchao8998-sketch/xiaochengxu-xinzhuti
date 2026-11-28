// -*- coding: utf-8 -*-
// 问088 L363：看不到的数据块不留空，给锁形占位＋能看的岗位名。判据以服务端岗位名单为准（assistant INTENTS.credit.roles，
// 同 metrics.js credit_limit），岗位名取 policy.ROLE_NAME；前端只画，不另写名单。库存货值业务经理能看，不在此处加锁。
const ROLE_NAME = require('./policy.js').ROLE_NAME;
function whoOf(asst) {
  const rs = (asst && asst.INTENTS && asst.INTENTS.credit && asst.INTENTS.credit.roles) || [];
  return rs.map(r => ROLE_NAME[r]).filter(Boolean);
}
// 预付额度、可用现金只给 INTENTS.credit 名单；名单外的业务经理（建投物贸，贸易分公司不动）看不到才给占位。问736 起名单含 sales，此函数对业务经理恒为假（判据仍读名单，不写死）
function needLock(me, asst) {
  const rs = (asst && asst.INTENTS && asst.INTENTS.credit && asst.INTENTS.credit.roles) || [];
  return !!(me && me.role === 'sales' && rs.length && rs.indexOf(me.role) < 0 && String(me.orgUnit || '') !== '贸易分公司');
}
// 「我的数」预付额度卡（锁形）
function mineCard(me, asst) {
  return needLock(me, asst) ? { key: 'credit', title: '预付额度', main: null, cells: [], lock: whoOf(asst) } : null;
}
// 回答数格：出了库存数格（在库）的回答，业务经理在可用现金那一格看到锁形
function cashCell(me, asst, cells) {
  const l = Array.isArray(cells) ? cells : [];
  if (!needLock(me, asst) || !l.some(c => c && c.k === '在库（吨）') || l.length >= 3) return l;
  return l.concat([{ k: '可用现金（万元）', v: '', lock: whoOf(asst) }]);
}
module.exports = { whoOf, needLock, mineCard, cashCell };
