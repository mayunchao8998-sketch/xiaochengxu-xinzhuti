// -*- coding: utf-8 -*-
// d7394 · 问1029-02 撤修反证：把批准落地的校验撤回「只认单位表里有」，d7393 必须红
require('./d7200_mut').run('d7394', 'd7393_q625_org_approve_live_unit.js',
  [{ file: 'cloudfunctions/api/index.js', from: "(REG_UNITS.indexOf(orgUnit) < 0 || orgUnit === WUMAO_UNIT)) return fail('所属单位已失效", to: "ORG_UNITS.indexOf(orgUnit) < 0) return fail('所属单位已失效" }]);
