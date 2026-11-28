// -*- coding: utf-8 -*-
// d7242 撤修反证
require('./d7200_mut').run('d7242', 'd7242_q1004_shipimport_self_norm.js', [
  { file: 'cloudfunctions/settle/index.js', from: "let wantOwner = String(event.stockOwner || '').trim();\n  if (wantOwner === '贸易分公司') wantOwner = '';", to: "let wantOwner = String(event.stockOwner || '').trim();", why: '撤掉自营归一' }
]);
