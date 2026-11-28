// -*- coding: utf-8 -*-
// d7202 · 问1004 aitrade 缺陷2／3：空单位老领导不算公司领导（范围键与 auth 一致、不收自营公司级提醒）（d7168 转绿验收＋撤修反证）
require('./d7200_mut').run('d7202', 'd7168_q1004_aitrade_isfullunit_red.js',
  [{ file: 'cloudfunctions/aitrade/recipients.js', from: "!(isFullUnit(u.orgUnit) && String(u.orgUnit || '') !== '')", to: "!isFullUnit(u.orgUnit)" }]);
