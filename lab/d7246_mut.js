// -*- coding: utf-8 -*-
// d7245 撤修反证
require('./d7200_mut').run('d7246', 'd7246_q1004_reregister_clear_lists.js', [
  { file: 'cloudfunctions/api/index.js', from: "    upd.bookAll = _.remove(); upd.planUnits = _.remove(); upd.unitStockReadUnits = _.remove(); upd.unitStockSubmitUnits = _.remove();\n", to: "", alone: true, why: '重申不清名单' },
  { file: 'cloudfunctions/api/index.js', from: "removedBy: me._openid, bookAll: _.remove(), planUnits: _.remove(), unitStockReadUnits: _.remove(), unitStockSubmitUnits: _.remove() } });", to: "removedBy: me._openid } });", alone: true, why: '移除不收名单' }
]);
