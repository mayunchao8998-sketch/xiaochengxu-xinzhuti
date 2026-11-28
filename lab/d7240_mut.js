// -*- coding: utf-8 -*-
// d7240 撤修反证
require('./d7200_mut').run('d7240', 'd7240_q1004_keeper_no_worth.js', [
  { file: 'cloudfunctions/api/index.js', from: "const wb = worthBlocked(me) ? null : await ownerWorthBySpec(owners[i].name);", to: "const wb = await ownerWorthBySpec(owners[i].name);", alone: true, why: '汇总撤' },
  { file: 'cloudfunctions/api/index.js', from: "const wb = worthBlocked(me) ? null : await ownerWorthBySpec(want);", to: "const wb = await ownerWorthBySpec(want);", alone: true, why: '单家撤' }
]);
