const b1 = require('./data.js');
module.exports = { title: 'x', intro: '', rows: [['库管', '', 'keeper', [['stock', '看板 + 问AI'], ['list', '流水']]]],
  keeper: { todo: 3, stock: { ...b1.keeper.stock, ai: true, scroll: 600 }, list: { ...b1.keeper.list } } };
