// d8045 · 问1196-01 H05：金额「同一问再答一遍」不再调混元，改程序对账（SC.moneyReconcile）。
// 做法：纯函数断言＋源码钉点＋端到端 d3098（含 反证：第二次模型加回、不对账、对账恒一致、不看开关、不限岗位 各自必红）。末行「共 N 项，通过 M，失败 K」。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const SC = require('../cloudfunctions/ai/selfcheck.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
ok(SC.moneyReconcile('毛利 12.500 万元，挂牌 3,320.00 元', ['{"gp":125000,"p":3320}']).same, '1 金额都在工具结果里（万元折元、千分位）：一致');
ok(SC.moneyReconcile('毛利 12.500 万元', ['{"gpWan":12.5}']).same && SC.moneyReconcile('挂牌 33.2 元', ['{"fen":3320}']).same, '2 工具里是万元或分也认');
const bad = SC.moneyReconcile('毛利 13.000 万元，挂牌 3320 元', ['{"gp":125000,"p":3320}']);
ok(!bad.same && bad.onlyA.join() === '130000' && bad.onlyB.length === 0 && bad.n === 2, '3 对不上的金额进 onlyA，onlyB 恒空，n 为答里金额个数');
ok(SC.moneyReconcile('挂牌 3330 元', ['{"p":3320}']).same && !SC.moneyReconcile('挂牌 3331 元', ['{"p":3320}']).same, '4 容差 10 元：差 10 算一致、差 11 算不一致');
ok(SC.moneyReconcile('报价 3000 元', [], ).onlyA.length === 1 && SC.moneyReconcile('没有金额', ['x']).same, '5 工具结果空时有金额必对不上；答里没金额必一致');
ok(typeof SC.dualCompare === 'function' && typeof SC.dualBudgetOk === 'function' && SC.DUAL_NOTE.indexOf('对不上') >= 0, '6 旧探针（dualCompare／dualBudgetOk／DUAL_NOTE）保留');
ok(!/res6/.test(src) && /const cmp = SC\.moneyReconcile\(text, outs\.map\(o => o\.result\)\.concat\(\[q\]\)\);/.test(src), '7 钉点：双跑段无第二次模型调用，用程序对账');
const r = cp.spawnSync('perl', ['-e', 'alarm 280; exec @ARGV', 'node', path.join(__dirname, 'd3098_l141_dual_money.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8' });
ok(r.status === 0 && /d3098 ✅ 全过/.test(r.stdout) && !/❌/.test(r.stdout), '8 端到端 d3098：对账、不调第二次模型、各反证全红');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
