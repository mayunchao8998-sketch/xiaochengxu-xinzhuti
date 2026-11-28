// -*- coding: utf-8 -*-
// d7405 撤修反证（问1052-13）：两页各撤回整元，d7404 必须转红
require('./d7200_mut').run('d7405', 'd7404_q1052_13_plan_amt2.js', [
  { file: 'miniprogram/pages/plan/index.js', from: "sumAmt: priced > 0 ? amt2(amtC) : ''", to: "sumAmt: priced > 0 ? PLPL.amtText(amtC) : ''" },
  { file: 'miniprogram/pages/add-tool/logic-plan.js', from: "amt: cpriced > 0 ? amt2(camtC) : ''", to: "amt: cpriced > 0 ? PLPL.amtText(camtC) : ''" }
]);
