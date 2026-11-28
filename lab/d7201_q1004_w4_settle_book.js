// -*- coding: utf-8 -*-
// d7201 · 问1004 W4-1／W4-2：invoiceOverdue、shipParse 按本账范围（d7131 转绿验收＋两条撤修反证各自必红）
require('./d7200_mut').run('d7201', 'd7131_q1004_settle_overdue_dup_red.js', [
  { file: 'cloudfunctions/settle/index.js', from: "'invoiceUnapply', 'invoiceOverdue', 'shipParse']", to: "'invoiceUnapply']", alone: true, why: 'invoiceOverdue／shipParse 不算本账范围' },
  { file: 'cloudfunctions/settle/index.js', from: "const _keepP = _role === 'admin' ? null :", to: "const _keepP = null; const _unusedP =", alone: true, why: 'shipParse 查重不收口' }]);
