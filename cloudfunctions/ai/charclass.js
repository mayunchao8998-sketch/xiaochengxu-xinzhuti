// -*- coding: utf-8 -*-
// 问717 D8a37f1（审核：错字要通用归一，不为某个词写特判）：同音、形近的字归到同一类，问句和关键词都按类归一后再匹配。
// 表里放的是「字类」（一类字互相会写错），不是词；新增一类即对所有用到的匹配处生效。只给硬拦（denyhard）用，不动路由、不动工具选择。
'use strict';
const GROUPS = ['醒星猩惺', '购够构', '导道', '毛矛', '利力立', '润闰', '存村', '量良', '吨屯', '价家架', '货获', '情请清', '格个', '额颔', '预余', '警惊', '报抱', '赚转', '钱前', '提题', '销消', '计记', '划画', '纹文'];
const MAP = {};
GROUPS.forEach(g => { for (const c of g) if (!(c in MAP)) MAP[c] = g[0]; });
const canon = s => String(s == null ? '' : s).replace(/[一-鿿]/g, c => MAP[c] || c);
const canonRe = re => new RegExp(canon(re.source), re.flags);
module.exports = { canon, canonRe, GROUPS };
