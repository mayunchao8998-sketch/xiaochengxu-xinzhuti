// -*- coding: utf-8 -*-
// d7244 撤修反证
require('./d7200_mut').run('d7244', 'd7244_q1004_todo_old_unit.js', [
  { file: 'cloudfunctions/api/index.js', from: "if (me.role === 'sales' && String(me.orgUnit || '') === '贸易分公司') { orders = orders.filter(function (o) { return String(o.stockOwner || '') !== '集采分公司'; });", to: "if (false) { orders = orders.filter(function (o) { return String(o.stockOwner || '') !== '集采分公司'; });", alone: true, why: '待办撤过滤' }
]);
