// -*- coding: utf-8 -*-
// 问966（审核裁 3）：全局熔断按优先级停——先停客户，再停业务经理／库管／物采，领导档（含分公司和科室领导、集采和本部领导）最后停，运维不停。
// 每档的停线是全局日上限的比例；用量到了该档的线，该档这次提问被拦（同「全局熔断」的话），更高的档继续用到 100%。
'use strict';
const STOP_AT = { guest: 0.7, sales: 0.8, keeper: 0.8, purchase: 0.8, boss: 1, consignBoss: 1, top: 1, admin: Infinity };
function stopAt(tier) { return Object.prototype.hasOwnProperty.call(STOP_AT, tier) ? STOP_AT[tier] : 0.8; }   // 没列的岗位按低档
// allTok：今天全库已用 token（不含自己预留）；cap：全局日上限
function blocked(tier, allTok, cap) { const f = stopAt(tier); return f !== Infinity && Number(allTok) >= Number(cap) * f; }
module.exports = { STOP_AT, stopAt, blocked };
