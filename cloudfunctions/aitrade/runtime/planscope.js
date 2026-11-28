// 生成文件，禁止手改：正本 cloudfunctions/api/planscope.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 319a18ab50bf7bb7141c2962a57abc8f82880b59ff277842ee0f27d5538f5b80
// 问499 复查10／问532 计划按单位送：唯一判据，各云函数各放一份逐字相同的副本（preflight 钉死）
// 用户 11-03 原话「不要集采的计划和贸易计划不同领导还能收到」。
//   领导看／批的计划范围＝本人 orgUnit ∪ 用户档 planUnits（只有服务端／控制台能写，同 bookAll 一类，客户端写不到；不按姓名特判）；
//   公司领导单位的领导、运维看全部；贸易分公司（自营账）的领导还看全部自营计划（没有货主的计划归自营账）；没填单位的领导没有范围（不再当公司领导）。
//   planUnitsOf 返回 null＝全部，数组＝可看的单位名；planSeeOk(me, unit, p) 是单张计划的判据（unit＝计划归属单位，同 planUnit）。
const OU = require('./orgunits.js');
const SELF_BOOK_UNIT = '贸易分公司';
// 问543-4：业务经理、物采、库管也按单位隔开（原来非领导一律全看，集采库管能搜到贸易计划）——
//   集采、本部的人只看本单位；寄存单位以外的库管看全部（问543-④补）；其余人看本人单位∪planUnits∪寄存货读／提授权单位（unitStockReadUnits／unitStockSubmitUnits，只有服务端写）∪全部自营计划。
//   运维照旧全看；客户等其他岗位不在这里收（各有本身的判据）
const STAFF = ['sales', 'purchase', 'keeper'];
function addTo(out, xs) { (Array.isArray(xs) ? xs : []).forEach(function (x) { x = String(x || ''); if (x && out.indexOf(x) < 0) out.push(x); }); }
function planUnitsOf(me) {
  if (!me) return [];
  if (me.role === 'admin') return null;
  if (STAFF.indexOf(me.role) >= 0) {
    const su = OU.canonUnit(me.orgUnit);   // 问1085-10：海南山晋归一成贸易分公司
    if (OU.isConsignUnit(su)) return [su];
    if (me.role === 'keeper') {   // 问543-④补（问452 用户原话「库管用的一个」）：共用库管（没填单位的老账号）看三家计划；寄存单位库管只看本单位
      if (su === '') return null;   // 没填单位的老账号本次不动（问1085）
      if (su !== SELF_BOOK_UNIT) { const eo = [SELF_BOOK_UNIT]; addTo(eo, me.unitStockReadUnits); addTo(eo, me.unitStockSubmitUnits); return eo; }   // 问1085：已撤单位（仓储物流等）的库管不再是共用库管，只剩自营计划＋运维明发授权的单位
      // 问1004-68（问1018 口径）：注册到贸易分公司的库管碰贸易（自营）和本部，不碰集采；运维明发的寄存授权（提／读）是对那一本账的放行
      const ku = [SELF_BOOK_UNIT]; OU.CONSIGN_UNITS.forEach(function (c) { if (c !== OU.CS_UNIT) addTo(ku, [c]); });
      addTo(ku, me.unitStockReadUnits); addTo(ku, me.unitStockSubmitUnits);
      return ku;
    }
    const so = su ? [su] : [];
    addTo(so, me.planUnits); addTo(so, me.unitStockReadUnits); addTo(so, me.unitStockSubmitUnits); addTo(so, [SELF_BOOK_UNIT]);
    return so;
  }
  if (me.role !== 'boss') return null;
  const u = String(me.orgUnit || '');
  if (u === OU.TOP_UNIT) return null;
  const out = u ? [u] : [];
  (Array.isArray(me.planUnits) ? me.planUnits : []).forEach(function (x) { x = String(x || ''); if (x && out.indexOf(x) < 0) out.push(x); });
  return out;
}
function planSeeOk(me, unit, p) {
  const ps = planUnitsOf(me);
  if (!ps) return true;
  if (ps.indexOf(String(unit || '')) >= 0) return true;
  return selfBook(p) && ps.indexOf(SELF_BOOK_UNIT) >= 0;
}
// 问746（用户 11-07 原话「杨晓峰可以看集采的所有东西」「但他不用批集采的，集采的计划也不会到他那里去」）：
//   「看」与「批」分两个口径——planViewUnitsOf／planViewOk 是「看」（读、搜、列表历史档）：用户档 bookAll 名单认定的领导同公司领导看全部；
//   planUnitsOf／planSeeOk 仍是「批」（审批人、待批队列、推送、待办、动作）：本人 orgUnit ∪ planUnits，不加集采，不按姓名特判。
function planViewUnitsOf(me) {
  if (me && me.role === 'boss' && me.bookAll === true) return null;
  return planUnitsOf(me);
}
function planViewOk(me, unit, p) {
  const ps = planViewUnitsOf(me);
  if (!ps) return true;
  if (ps.indexOf(String(unit || '')) >= 0) return true;
  return selfBook(p) && ps.indexOf(SELF_BOOK_UNIT) >= 0;
}
// 自营（贸易分公司账）的唯一定义：没有对接单位，货主为空或是内部公司本身（问543-7：日报待办、AI 扫单同用这一条）
function selfBook(p) { return !!p && !String(p.stockHost || '') && (!p.stockOwner || p.stockOwner === OU.INTERNAL_COMPANY); }
module.exports = { planUnitsOf: planUnitsOf, planSeeOk: planSeeOk, planViewUnitsOf: planViewUnitsOf, planViewOk: planViewOk, selfBook: selfBook, SELF_BOOK_UNIT: SELF_BOOK_UNIT };
