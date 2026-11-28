// 问1004-35 前端半：集采／本部两本账的单位名与界面简称，全项目一份。
// 单位名一律取自 utils/orgunits.js 的 CONSIGN_UNITS（不在业务文件里手写）；界面简称「集采／本部」只在这里定义一次
// （orgunits.ORG_SHORT 里物资贸易总部的简称是「总部」，界面一直写「本部」，两者不是一回事，所以这里单列）。
const OU = require('./orgunits.js');
const UNITS = OU.CONSIGN_UNITS.slice(), [CS, HQ] = UNITS;   // [集采分公司, 物资贸易总部（界面叫「本部」）]
const TRADE_UNIT = '贸易分公司';   // 同 api twobooks.TRADE_UNIT
const SHORT = { [CS]: '集采', [HQ]: '本部' };
// 问1004-128：列表／详情里的单位显示名（本部叫「物贸本部」），wxs 里不许手写单位名，由页面 data.nm 传进去；key 取 HQ 常量，不手写
const DISPLAY = { [HQ]: '物贸本部' };
// 问1226：导出图／单据抬头用的「我方全称」：自营账＝山晋国际贸易（海南）有限公司（取自 orgunits.ORG_ALIAS，不在业务文件手写），集采／本部账＝单位名本身
const SELF_FULL = Object.keys(OU.ORG_ALIAS).filter(function (k) { return /有限公司$/.test(k); })[0] || '';
function short(u) { return SHORT[u] || String(u || ''); }

// 问1025／问1026／问1232：这个人能看、能办哪几本账（岗位＋单位），全项目一份，口径逐格同服务端 api bookKeysOf／bookCanOf（前端只是兜底，服务端仍是硬闸）。'self'＝自营。
//   运维（代办时按被代办人判）、公司领导单位（TOP_UNIT）的领导、用户档 bookAll 名单认定的领导（杨晓锋）＝三本；
//   贸易分公司的四岗（领导不在名单上的也算）＝自营＋本部两本，分开不合计，集采不给；
//   没填单位的老库管＝三本（问1004-119，同 api keeperBookDenied）；没填单位的老领导不再当三本档（问499）；
//   集采分公司、本部的人（含领导）＝只本单位那一本，不画条；其余＝self。
//   bookAll 随 me 下发（publicUser 整份用户档），代办时随代办记录带（proxy.toRows）。
const TRADE_ROLES = ['boss', 'purchase', 'keeper', 'sales'];   // 同 api twobooks.TRADE_ROLES
function effMe(me) {   // 运维代办：服务端 me 已换成被代办人，前端同样换，别拿运维本人的三本画条
  if (!me) return me;
  let p = null; try { p = require('./proxy.js').get(); } catch (e) {}
  if (me.role === 'admin') return p ? { role: p.role, orgUnit: p.unit, bookAll: p.bookAll === true } : me;
  if (me.bookAll !== undefined) return me;
  // 调用方只传了岗位＋单位（看板页冻结、不带 bookAll）：同岗同单位时，从代办记录／本机用户档补 bookAll（名单认定的领导，杨晓锋）
  let q = p; if (!q) { try { q = require('./user.js').peekMe(); } catch (e) {} }
  const qu = q && (q.unit !== undefined ? q.unit : q.orgUnit);
  return q && q.role === me.role && String(qu || '') === String(me.orgUnit || '') ? { role: me.role, orgUnit: me.orgUnit, bookAll: q.bookAll === true } : me;
}
function booksFor(me0) {
  const me = effMe(me0), { role: r, orgUnit } = me || {}, u = String(orgUnit || '');
  if (r === 'admin') return ['self', CS, HQ];
  if (r === 'boss' && (u === OU.TOP_UNIT || (me && me.bookAll === true))) return ['self', CS, HQ];
  if (r === 'keeper' && !u) return ['self', CS, HQ];   // 问1004-119：没填单位的老库管三本账通行，同 api keeperBookDenied；问1085：仓储物流等已撤单位不再算共用库管
  if (TRADE_ROLES.indexOf(String(r || '')) >= 0 && u === TRADE_UNIT) return ['self', HQ];
  return ['self'];
}
// 问1015／问1018 出库页的出货单位显示名与色调：空＝自营（贸易分公司，a）、本部（b）、集采（c）；全项目一份，业务文件不手写单位名
function outUnit(stockOwner) {
  const u = String(stockOwner || '');
  if (!u) return { name: '贸易分公司', tone: 'a' };
  if (u === HQ) return { name: DISPLAY[HQ], tone: 'b' };
  return { name: u, tone: 'c' };
}
// 问1123：导出类半屏的「账」分段项（自营／集采／本部），按 booksFor 收窄；只有一本账时返回 []（不画分段、不传 unit，同现状）。
//   unit＝export 云函数认的 event.unit（山晋自营／集采分公司／物资贸易总部）；book＝api 读接口认的 e.book（self／单位名）。
const SELF_UNIT = '山晋自营';
function pickItems(me) {
  const ks = booksFor(me);
  if (ks.length < 2) return [];
  return ks.map((k, i) => k === 'self' ? { i: i, label: '自营', unit: SELF_UNIT, book: 'self' } : { i: i, label: SHORT[k], unit: k, book: k });
}
// 问1299-06：出入库单当前看哪本账的单位名（三本账都开）。运维：代办单位优先，否则跟当前所选账；贸易分公司物采：选了本部才是本部，其余自营；集采、本部物采：本单位；别的岗不给（空）
function ioUnitOf(me0, as, cur) {
  const me = me0 || null; if (!me) return '';
  const pick = k => (k === CS || k === HQ) ? k : SELF_UNIT;
  if (me.role === 'admin') return as && as.unit ? pick(as.unit) : pick(cur);
  if (me.role !== 'purchase') return '';
  const u = String(me.orgUnit || '');
  if (u === CS || u === HQ) return u;
  return u === TRADE_UNIT && cur === HQ ? HQ : SELF_UNIT;
}
module.exports = { ioUnitOf, pickItems, SELF_UNIT, SELF_FULL, UNITS, CS, HQ, SHORT, DISPLAY, short, booksFor, outUnit };
