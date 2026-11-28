// -*- coding: utf-8 -*-
// d7248 撤修反证：撤掉待办拆账 → 混账组出现，d7248 红
require('./d7200_mut').run('d7248', 'd7248_q1004_todo_by_book.js', [
  { file: 'cloudfunctions/api/index.js', from: "    if (books.length <= 1) return [packOne(who, label, list, hint, go)];\n", to: "    return [packOne(who, label, list, hint, go)];\n", alone: true, why: '链路待办不拆账' },
  { file: 'cloudfunctions/api/index.js', from: "  if (books.length <= 1) return [{ book: '', list: list || [] }];\n", to: "  return [{ book: '', list: list || [] }];\n", alone: true, why: '审批类待办不拆账' }
]);
