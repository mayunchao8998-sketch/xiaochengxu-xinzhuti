// -*- coding: utf-8 -*-
// d7241 撤修反证
require('./d7200_mut').run('d7241', 'd7241_q1004_evidence_self_only.js', [
  { file: 'cloudfunctions/dailyExportMail/evidence.js', from: "if (OU.isConsignUnit(order.stockOwner)) return [];", to: "", why: '撤掉集采、本部过滤' }
]);
