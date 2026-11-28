// 问1226-02：日报邮件的账本（三家各自一封、各自数据、各自抬头）。
// 单位全称一律取自 orgunits.js，不在业务文件里手写；每封信只含本账本的数据，收件人各配各的。
const OU = require('./orgunits.js');
const SELF_FULL = Object.keys(OU.ORG_ALIAS).filter(function (k) { return /有限公司$/.test(k); })[0] || '';
const BOOKS = {
  self: { key: 'self', owner: '', org: SELF_FULL, tag: '山晋', toEnv: 'MAIL_TO', reportEnv: 'REPORT_TO' },
  cs: { key: 'cs', owner: OU.CONSIGN_UNITS[0], org: OU.CONSIGN_UNITS[0], tag: '集采', toEnv: 'MAIL_TO_CS', reportEnv: 'REPORT_TO_CS' },
  hq: { key: 'hq', owner: OU.CONSIGN_UNITS[1], org: OU.CONSIGN_UNITS[1], tag: '本部', toEnv: 'MAIL_TO_HQ', reportEnv: 'REPORT_TO_HQ' },
};
let cur = BOOKS.self;
function set(key) { cur = BOOKS[key] || BOOKS.self; return cur; }
function get() { return cur; }
function owned(o) { return !!o && String(o.stockOwner || '') === cur.owner; }
// 问1305-07：单位寄存货按单位归账本——集采、本部各归本单位，自营账本只留这两家以外的单位（三家各自一本账）
function unitOwned(u) { const x = String(u || ''), o = cur.owner; return o === '' ? OU.CONSIGN_UNITS.indexOf(x) < 0 : x === o; }
// 云库 where 片段：自营＝没有 stockOwner 或为空；其他账本＝等于本单位名
function ownerWhere(_) {
  return cur.owner === '' ? _.or([{ stockOwner: _.exists(false) }, { stockOwner: _.in(['', null]) }]) : { stockOwner: cur.owner };
}
module.exports = { BOOKS, set, get, owned, unitOwned, ownerWhere };
