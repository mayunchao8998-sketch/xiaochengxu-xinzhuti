// -*- coding: utf-8 -*-
// d7260 · 问1004-113／问1052-16：问1052-16 把「占用」放回物采拦截词（撤回问1004-113 的放宽）——物采问库存资金占用也不报金额；额度／预付／够不够／还剩同样拦带 tail
// 反证：D7260_MUT=1 把「占用」从物采拦截词里撤掉（回到放宽状态），「占用必须拦」的两条必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D7260_MUT || '';
const F = path.join(__dirname, '..', 'cloudfunctions/ai/postfix.js');
if (MUT) {
  const src = fs.readFileSync(F, 'utf8'), bak = src;
  const m = src.replace('ask: /额度|预付|占用|够不够|还剩|剩余|还能动|已用|够用/,', 'ask: /额度|预付|够不够|还剩|剩余|还能动|已用|够用/,');
  if (m === src) { console.log('反证未生效'); process.exit(2); }
  fs.writeFileSync(F, m);
  try { cp.execFileSync('node', [__filename], { stdio: 'inherit', env: Object.assign({}, process.env, { D7260_MUT: '' }) }); }
  catch (e) { fs.writeFileSync(F, bak); console.log('反证变红（符合预期）'); process.exit(0); }
  fs.writeFileSync(F, bak); console.log('反证没红，断言太松'); process.exit(1);
}
const PF = require('../cloudfunctions/ai/postfix.js');
let pass = 0, fail = 0;
const ok = (n, c, m) => { if (c) pass++; else { fail++; console.log('✗', n, m || ''); } };
const T = '在库压款 123.456 万元，库龄成本 0.45 元/吨/天，在库 25.000 吨。';
const run = (q, t) => PF.profitFix(t, { role: '物采', q, data: {}, today: '2026-11-13' });
let r = run('现在库存资金占用多少？', T);
ok('正1', /这一项看不了/.test(r) && /预付额度只给公司领导和运维/.test(r) && !/123\.456/.test(r), r);
r = run('在库货占用资金多少钱', T);
ok('正2', /这一项看不了/.test(r) && /预付额度只给公司领导和运维/.test(r) && !/123\.456/.test(r), r);
for (const q of ['预付额度还剩多少', '额度够不够', '预付款还能动多少', '库存资金占用多少，额度还剩多少']) {
  r = run(q, '预付额度已用 300.000 万元，还剩 50.000 万元。' + (/占用/.test(q) ? '压款 123.456 万元。' : ''));
  ok('反:' + q, /这一项看不了/.test(r) && /预付额度只给公司领导和运维/.test(r) && !/300\.000|50\.000/.test(r), r);
}
console.log(fail ? 'd7260 未通过：' + fail + ' 项失败，' + pass + ' 项通过' : 'd7260 全部通过：' + pass + ' 项');
process.exit(fail ? 1 : 0);
