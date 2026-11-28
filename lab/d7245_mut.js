// -*- coding: utf-8 -*-
// d7245 撤修反证
require('./d7200_mut').run('d7245', 'd7245_q1004_handover_same_unit.js', [
  { file: 'cloudfunctions/api/index.js', from: "  if (String(B.orgUnit || '') !== String(A.orgUnit || '')) return fail('接手人要选本单位的人');", to: "", alone: true, why: '交接口撤同单位' },
  { file: 'cloudfunctions/api/index.js', from: " && String(u.orgUnit || '') === String(A.orgUnit || ''); })   // 问1004-33：候选只列同单位", to: "; })", alone: true, why: '候选撤同单位' }
]);
