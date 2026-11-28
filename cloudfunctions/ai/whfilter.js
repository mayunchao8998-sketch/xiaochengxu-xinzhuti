// -*- coding: utf-8 -*-
'use strict';
// 2026-10-31 问235／237／239：仓库、单位两个「范围」条件的统一认法（程序认，不靠模型）。
//  仓库：问句里的仓库名按核心名匹配订单 warehouse；出库单、直发单不填仓库（出库一律从主库发，空仓库按主库算）。
//  单位：贸易分公司＝自营账（stockOwner 为空）；集采分公司、物资贸易总部＝寄存账（stockOwner＝本单位）。三本账任何地方不相加。
const CONSIGN = require('./orgunits.js').CONSIGN_UNITS.slice();   // 问1004-35
const SELF = '贸易分公司';
const WH_RE = /(\u95fb\u559c[一二三四五六七八九十]?库|\u95fb\u559c承岳库|\u95fb\u559c[^\s，。？?、]{0,3}库)/;
function warehouseFrom(q) { const m = String(q || '').match(WH_RE); return m ? m[1] : ''; }
const core = w => String(w || '').replace(/[库仓]$/, '').replace(/[一二三四五六七八九十]$/, '').trim();
// 订单是否属于该仓库：空条件＝都算；单上写了仓库按核心名包含；出库／直发单没填仓库＝主库
function matchWh(o, wh) {
  if (!wh) return true;
  const c = core(wh); if (!c) return true;
  const w = String((o && o.warehouse) || '');
  if (w) return w.indexOf(c) >= 0;
  return !!o && (o.mode === 'out' || o.mode === 'direct') && '\u95fb\u559c'.indexOf(c) >= 0;
}
// 问句里的单位。返回 '' 或标准全称；「全公司」「各单位」返回 '*'
function unitFrom(q) {
  const t = String(q || '');
  if (/全公司|公司整体|各单位|所有单位|三本账|三个单位/.test(t)) return '*';
  const hit = [];
  if (/集采/.test(t)) hit.push('集采分公司');
  if (/本部|总部|物资贸易总部|建投物贸本部/.test(t)) hit.push('物资贸易总部');
  if (/贸易分公司|自营/.test(t)) hit.push(SELF);
  return hit.length === 1 ? hit[0] : (hit.length > 1 ? '*' : '');
}
// 2026-11-07 问677-集采⑥：「山晋」是自营公司的口语名（单位名表里以「山晋」打头的那家 + 自营），词表取自 orgunits 的单位名常量，不手写；
//   「山晋国贸」是应用名（智能体、小程序），不算点名别家。点名了就当自营账（贸易分公司），让下游单位锁照拒绝处理
const BRAND = (function () { const OU = require('./orgunits.js'); const out = []; OU.ORG_EVER.concat(OU.ORG_UNITS).forEach(n => { const m = /^山晋/.exec(n); if (m && out.indexOf(m[0]) < 0) out.push(m[0]); }); return out; })();
function brandNamed(q) { const t = String(q || '').replace(/山晋国贸(?:的)?(?:智能体|小程序)/g, ''); return BRAND.some(b => t.indexOf(b) >= 0); }
const unitNorm = u => { const t = String(u || '').trim(); if (!t) return ''; if (t === '*' || /全公司|全部|各单位/.test(t)) return '*'; return unitFrom(t) || (brandNamed(t) ? SELF : ''); };
// 订单是否属于该账：贸易分公司＝自营（stockOwner 空）；寄存单位＝stockOwner 等于该单位
function matchUnit(o, u) {
  if (!u || u === '*') return true;
  const so = String((o && o.stockOwner) || '');
  return u === SELF ? !so : so === u;
}
const isConsign = u => CONSIGN.indexOf(u) >= 0;
module.exports = { brandNamed, warehouseFrom, matchWh, unitFrom, unitNorm, matchUnit, isConsign, SELF, CONSIGN, core };
