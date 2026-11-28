// -*- coding: utf-8 -*-
// d7242 · 问1004-30：发货表导入 stockOwner 传「贸易分公司」＝自营，落单 stockOwner 必须为空（不被当成寄存单）；运维、贸易物采都归一（导入本是物采的活）
'use strict';
const K = require('./d7190_q1014_common');
const { TR, PUR, ok, SPEC, rid, S } = K;
const { st } = K.load();
(async () => {
  console.log('\n【d7242】导入选贸易分公司落自营');
  K.seedBase();
  const who = [['FAKE_admin', '运维'], [PUR[''], '贸易物采']];
  let n = 0;
  for (const [w, nm] of who) {
    const tk = 'FH-N30-' + (++n);
    const r = await st(w, { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: TR, rows: [{ ticketNo: tk, date: '2026-09-18', grade: 'HRB400E', spec: SPEC, pieces: 4, weight: 9.009, truck: 'FAKE_车N' + n, contractNo: '', handler: '', recvAddr: '', shipTime: '' }], reqId: rid('ship') });
    const o = (S.orders || []).find(x => String(x.ticketNo || '') === tk || String(x.truck || '').indexOf('FAKE_车N' + n) >= 0);
    ok(r && r.ok !== false && !!o, nm + ' 导入成功并落单（' + String((r && (r.msg || r.thrown)) || 'ok').slice(0, 40) + '）');
    ok(!!o && !o.stockOwner, nm + ' 落单 stockOwner 为空＝自营（实 ' + JSON.stringify(o && o.stockOwner) + '）');
  }
  K.finish('d7242');
})();
