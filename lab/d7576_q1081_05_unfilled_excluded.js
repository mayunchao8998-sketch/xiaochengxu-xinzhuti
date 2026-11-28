'use strict';
// -*- coding: utf-8 -*-
// 问1081-05 反证：出库单闻喜库没填数（wxStatus 空、pending）不计入库存与毛利；填了（done／kconfirm／recheck／wbConfirmed）才计。入库、直发、订正单不看 wxStatus
const MIRRORS = ['shared', 'miniprogram/utils', 'cloudfunctions/api', 'cloudfunctions/export', 'cloudfunctions/dailyExportMail', 'cloudfunctions/ai', 'cloudfunctions/settle'];
const path = require('path');
const costOf = it => { const a = Number(it.costAmount || 0); return { amount: a, priced: a > 0, settled: it.settled === true }; };
let n = 0, bad = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✅ ' + m); };
MIRRORS.forEach(m => {
  const F = require(path.join(__dirname, '..', m, 'fifo.js'));
  const IN = { _id: 'I', code: 'I', mode: 'in', date: '2026-10-01', items: [{ spec: 'Φ16×9000', weight: 10, costAmount: 30000, settled: true }] };   // 入库没有 wxStatus，照算
  const run = (x, opt) => { const o = Object.assign({ _id: 'O', code: 'O', mode: 'out', date: '2026-10-05', items: [{ spec: 'Φ16×9000', weight: 4, saleAmount: 16000 }] }, x); const R = F.fifoBuild([IN, o], costOf, opt); return { outs: (R.outs || []).length, s: F.fifoSum(R) }; };
  [[{}, '未带 wxStatus'], [{ wxStatus: '' }, '空串'], [{ wxStatus: 'pending' }, 'pending']].forEach(([x, t]) => {
    ['', 'booking'].forEach(att => { const r = run(x, att ? { attribution: att } : undefined); ok(r.outs === 0 && r.s.quantityMilli === 0, m + ' ' + (att || '默认') + '：出库' + t + ' 不计入（出库行 ' + r.outs + '、吨 ' + r.s.quantityMilli + '）'); });
  });
  [[{ wxStatus: 'done' }, 'done'], [{ wxStatus: 'kconfirm' }, 'kconfirm'], [{ wxStatus: 'recheck' }, 'recheck'], [{ wbConfirmed: true }, 'wbConfirmed']].forEach(([x, t]) => {
    ['', 'booking'].forEach(att => { const r = run(x, att ? { attribution: att } : undefined); ok(r.s.quantityMilli === 4000, m + ' ' + (att || '默认') + '：出库 ' + t + ' 计入 4 吨（得 ' + r.s.quantityMilli + '）'); });
  });
  const rd = F.fifoBuild([IN, { _id: 'D', code: 'D', mode: 'direct', date: '2026-10-05', items: [{ spec: 'Φ16×9000', weight: 2, saleAmount: 8000 }] }], costOf);
  ok((rd.direct || []).length === 1, m + '：直发单不看 wxStatus，照计');
});
console.log('\nd7576 共 ' + n + ' 项：过 ' + (n - bad) + '、不过 ' + bad + '、没验 0');
process.exit(bad ? 1 : 0);
