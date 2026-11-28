'use strict';
// -*- coding: utf-8 -*-
// 问1082-01 补格：集采、本部没有单时周报先进先出出 0（线上现状，正确）；有单时出期望值由 d7531／d7533 的 6e 钉住
const D = require('./d7535_q1082_book8');
const { F, world, call, api, WHO } = D;
(async () => {
  const rec = F.makeRec('d7575');
  world();
  for (const k of ['jc', 'bb']) {
    const uw = (await call(api, WHO[k].b, { action: 'qUnitWeek' })).data || {};
    const fi = uw.fifo || {};
    rec.chk(k + '-0a', '没有单：周报先进先出出库吨、销售额、成本全 0', '0/0/0', fi.okW + '/' + fi.okSale + '/' + fi.cogs, Number(fi.okW) === 0 && Number(fi.okSale) === 0 && Number(fi.cogs) === 0);
  }
  rec.finish();
})();
