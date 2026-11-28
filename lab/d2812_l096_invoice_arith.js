// d2812 · 问088-L096 发票算术校验：进项票 税额／(价税合计−税额) 必须落在合法税率上，销项票税率必须是合法税率，对不上标低置信（不改值）。
// 纯函数演练（doc.normalize），不调模型。反证 D2812_MUT=1 去掉校验，对应项必须变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
const { load } = require('./load');
const MUT = process.env.D2812_MUT || '';
const doc = load('cloudfunctions/ai/doc.js', MUT ? { replace: [{ from: 'if (RATE_CHECK) {', to: 'if (false) {' }] } : undefined);
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const nm = (k, o) => doc.normalize(k, o);
const low = (k, o) => nm(k, o).low;
// 进项票
ok(low('inInvoice', { no: '12345678', date: '2026-10-01', inc: 11300, tax: 1300 }).length === 0, '进项 13% 对得上：不标低置信');
ok(low('inInvoice', { no: '12345678', date: '2026-10-01', inc: 10900, tax: 900 }).length === 0, '进项 9% 对得上：不标低置信');
ok(low('inInvoice', { no: '12345678', date: '2026-10-01', inc: 11300, tax: 1500 }).indexOf('tax') >= 0, '进项税额对不上任何税率：标 tax 低置信');
ok(low('inInvoice', { no: '12345678', date: '2026-10-01', inc: 11300, tax: 1500 }).indexOf('inc') >= 0, '进项税额对不上任何税率：价税合计也标低置信（两个数谁错不知道）');
ok(nm('inInvoice', { no: '12345678', date: '2026-10-01', inc: 11300, tax: 1500 }).tax === 1500, '只标不改：原值保留');
ok(low('inInvoice', { no: '12345678', date: '2026-10-01', inc: 11300 }).indexOf('tax') >= 0, '进项缺税额：本来就标 tax（原行为不变）');
// 销项票
ok(low('saleInvoice', { no: '12345678', date: '2026-10-01', inc: 11300, taxRate: 0.13, buyer: '甲' }).length === 0, '销项 13% 合法：不标');
ok(low('saleInvoice', { no: '12345678', date: '2026-10-01', inc: 11300, taxRate: 0.17, buyer: '甲' }).indexOf('taxRate') >= 0, '销项 17% 不是现行税率：标 taxRate 低置信');
ok(low('saleInvoice', { no: '12345678', date: '2026-10-01', inc: 11300, taxRate: 0.4, buyer: '甲' }).indexOf('taxRate') >= 0, '销项 40% 离谱：标 taxRate 低置信');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
