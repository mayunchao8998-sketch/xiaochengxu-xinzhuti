// d3023 · 问088-L022：守则里不留 Markdown 粗体（**），避免模型照着输出星号；守则总长只许变短、不许变长。
// 反证 D3023_MUT=1：把「」换回 ** 再测，必须变红。末行「共 N 项，通过 M，失败 K」。
const fs = require('fs'), path = require('path');
const { asst } = require('./d2050_common');
const MUT = process.env.D3023_MUT || '';
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
// 改前各岗位 agentSystem 字数（8190574a 实测）
const BEFORE = { boss: 4449, admin: 4265, biz: 4196, guest: 4520, keeper: 4281, buyer: 4196, finance: 4196, sales: 4334 };
let A = asst;
if (MUT) {
  const { load } = require('./load');
  const reps = [['「不许说出被挡的是什么」', '**不许说出被挡的是什么**'], ['「直接回答」', '**直接回答**'], ['「本公司系统里的数据」', '**本公司系统里的数据**'], ['「实时价格」', '**实时价格**']];
  A = load('cloudfunctions/ai/assistant.js', { replace: reps.map(r => ({ from: r[0], to: r[1] })) });
}
for (const r of Object.keys(BEFORE)) {
  const s = A.agentSystem({ role: r, name: '测', unit: '' });
  ok(s.indexOf('**') < 0, r + ' 守则不含 **');
  ok(s.length <= BEFORE[r], r + ' 守则字数 ' + s.length + ' ≤ 改前 ' + BEFORE[r]);
}
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
