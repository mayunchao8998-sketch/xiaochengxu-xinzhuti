// -*- coding: utf-8 -*-
// d4806 问235-④：只说对象词时接上文的仓库／单位／时间；reQueryNote 前后一样不写
const C = require('../cloudfunctions/ai/carry219.js');
const { asst: A } = require('./d2050_common');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const wh = '闻喜库';
const h = [{ role: 'user', content: '我说的是' + wh + '，截止到目前，一共出了多少货' }];
const r1 = C.rewrite('入库', h); console.log(r1);
ok(r1.indexOf(wh) >= 0 && /入库/.test(r1) && /截止/.test(r1), '「入库」接上文仓库和时间');
const r2 = C.rewrite('入库', [{ role: 'user', content: '你好呀你好' }]); ok(r2 === '入库', '上文没范围不动');
ok(C.rewrite('入库', []) === '入库', '无历史不动');
ok(C.rewrite('入库', [{ role: 'user', content: wh + '入库多少车？' }]).indexOf(wh) >= 0, '上文有仓库也接');
const outs = [{ tool: 'getOutbound', args: { from: '2026-10-01', to: '2026-10-31' }, result: { text: 'x', data: {} } }, { tool: 'getOutbound', args: { start: '2026-10-01', end: '2026-10-31' }, result: { text: 'x', data: {} } }];
ok(A.reQueryNote(outs, '共出 5 吨。') === '共出 5 吨。', '前后区间一样不写改查');
const outs2 = [outs[0], { tool: 'getOutbound', args: { from: '2026-09-01', to: '2026-09-30' }, result: { text: 'x', data: {} } }];
ok(/改查/.test(A.reQueryNote(outs2, '共出 5 吨。')), '区间真不同照写');
console.log(bad ? 'FAIL ' + bad : '全部通过'); process.exit(bad ? 1 : 0);
