// -*- coding: utf-8 -*-
// d7200 · 问1004 W2-D2：单位变更申请不得提权到别本账（d7107 转绿验收＋撤修反证）
require('./d7200_mut').run('d7200', 'd7107_q1004_org_profile_escalate_red.js',
  [{ file: 'cloudfunctions/api/index.js', from: "!bookCanOf(me) && orgUnit !== String(me.orgUnit || '')", to: "false" }]);
