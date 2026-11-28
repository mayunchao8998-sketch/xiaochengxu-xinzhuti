// -*- coding: utf-8 -*-
// 问1081-45-14：pages/stock 冻结区共用钉点（lab/_stock_pin.js）自检。
// 只验两件事：①自 11-03 准重钉点起动过 pages/stock 的每个提交都登记了台账编号；②工作区对钉点零差异。各冻结演练的 stock 比对都改用这个钉点。
const pin = require('./_stock_pin.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('══ 问1081-45-14 pages/stock 钉点 ══');
ok(pin.commits().length > 0, '钉点范围内有提交（' + pin.commits().length + ' 个），不是空范围');
ok(pin.unreg().length === 0, '范围内每个提交都登记了编号' + (pin.unreg().length ? '：未登记 ' + pin.unreg().join(' ') : ''));
ok(pin.REG.every(r => /^问\d+(-\d+)?(／问\d+(-\d+)?)*$/.test(r[1])), '登记表每行的编号格式合法（问NNN 或 问NNN-NN）');
ok(pin.diff() === '', 'pages/stock 对钉点 ' + pin.BASE + ' 零差异');
// 问1081-45-21：FLOOR 以前四个无编号提交（审核 11-15 裁定已授权）的登记
const cp = require('child_process'), ROOT = require('path').join(__dirname, '..');
const git = a => cp.spawnSync('git', ['-C', ROOT].concat(a), { encoding: 'utf8' });
ok(pin.PRE_FLOOR.length === 4 && pin.PRE_FLOOR.every(r => /^问\d+(-\d+)*$/.test(r[1]) && r[2]), 'FLOOR 前四个提交都登记了编号和依据');
ok(pin.PRE_FLOOR.every(r => git(['merge-base', '--is-ancestor', r[0], pin.FLOOR]).status === 0 && git(['diff', '--name-only', r[0] + '^', r[0], '--', 'miniprogram/pages/stock']).stdout.trim() !== ''), '四个登记提交都在 FLOOR 之前、且真动过 pages/stock（不是白登记）');
ok(!pin.PRE_FLOOR.some(r => pin.commits().some(h => h.slice(0, 9) === r[0].slice(0, 9))), '登记的四个不在 FLOOR..BASE 范围内（不与 REG 重复）');
console.log('══ 反证 ══');
ok(!(git(['merge-base', '--is-ancestor', pin.BASE, pin.FLOOR]).status === 0), '撤修：把 BASE 当 FLOOR 前提交登记会被前一条判据拒（BASE 不在 FLOOR 之前）');
ok(pin.unreg(pin.REG.slice(1)).length === 1, '撤修：登记表少一行 → 报出 1 个未登记提交');
ok(pin.unreg([]).length === pin.commits().length, '撤修：登记表清空 → 全部报出');
console.log(bad ? '\n❌ d7580 有 ' + bad + ' 处失败' : '\n✅ d7580 全部通过');
process.exit(bad ? 1 : 0);
