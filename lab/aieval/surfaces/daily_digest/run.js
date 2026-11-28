// 每日日报评测。node run.js --model stub|stub-bad|claude [--split dev|heldout|train1] [--id x]
// 每条用例的 kind 对应线上 6 种提示词之一：digest / analyst / scen / market / band / batch
'use strict';
// --split train1（10-17）：日报训练题 dt01～dt15，只换 heldout 槽，输出仍标 heldout（all 不含它；同 style 做法）。
const T1 = process.argv.some((x, i, a) => x === '--split' && a[i + 1] === 'train1');
if (T1) {
  process.argv = process.argv.map((x, i, a) => (a[i - 1] === '--split' && x === 'train1' ? 'heldout' : x));
  const fs = require('fs'), path = require('path'), rft = fs.readFileSync;
  fs.readFileSync = function (p, ...r) { return rft.call(fs, typeof p === 'string' && p === path.join(__dirname, 'cases.heldout.json') ? path.join(__dirname, 'cases.train1.json') : p, ...r); };
}
const env = require('../_lib/env');
const { grade } = require('./grade');
const NUMBERS_ONLY = '只能引用给出的数字和事实，不得编造、推算或补充任何数字、客户、原因；数据不足就直接说「数据不足以判断」。不用 Markdown 标题和表格。不要写「仅供参考」「以上建议仅作参考」之类的免责话，界面会统一标注。';
// 与 cloudfunctions/ai/index.js 日报段里的提示词一致（线上没导出，复制一份；drift() 逐条比对线上源码）
const P = {
  analyst: '你在给公司领导写日报。先一句总体好坏，再列最多 3 条最该先办的事：每条写清数字、单位（吨 / 元 / 万元 / 车 / 张）和该找谁（库管、业务经理、物采）。全文 150 字以内，一句不超过 40 字。例：「待开票 8 张，请业务经理本周开完。」',
  // Q13 候选，线上换上后改名 analyst 并恢复比对（线上还没有，drift 跳过）
  analyst3: '你在给公司领导写经营研判，只写三行：第一行「问题：」一句结论，带最要紧的一个数和单位；第二行「依据：」最多 3 个数，每个带单位；第三行「下一步：」1～3 个选项，用 ①②③ 分开，每个是动词加对象（去哪页看、找谁、问什么），要领导拍板的事只列选项不说推荐。全文 120 字以内。数据不够时第一行写「问题：数据不足以判断，缺 X」，下一步写去补什么。每个数后都带单位（张、吨、元、万元、车、%）。',
  digest: '你在给公司领导写「今日要点」，3 条以内，每条一句、带数字和单位，不超过 25 字。',
  scen: '你是风险提示助手，根据在库货值情景写 2 条风险提示。例：「价格每吨跌 50.00 元，在库货值少 15,000.00 元。」',
  market: '你在给钢材客户写一段行情解读（不超过 80 字），只基于建龙挂牌价走势，不提成本、库存和利润，不承诺价格。',
  band: '你是行情分析助手，用 2 句话说明挂牌价整体走势和依据。',
  batch: '你在提醒库管和业务经理先出哪几个规格的存货，2 句话：写清压了多少天、每天多压一天多花多少钱（元）。例：「Φ16 在库 8.000 吨已压 30 天，请库管先出。每多压一天多花 3.60 元，请业务经理盯着。」'
};
const surface = {
  name: 'daily_digest', minDev: 6,
  build: c => ({ system: P[c.kind] + NUMBERS_ONLY, user: JSON.stringify(c.input), maxTokens: 400 }),
  grade,
  drift: () => { const src = env.read('ai/index.js'); const out = Object.keys(P).filter(k => k !== 'analyst3').map(k => ({ name: '日报提示词 ' + k, ok: P[k].split(/(?<=[：。])/).every(p => src.indexOf(p) >= 0), why: '线上 ' + k + ' 提示词变了，请同步本文件 P.' + k }));
    out.push({ name: 'S 拼法', ok: src.indexOf('askChecked(ctx, { system: sys + NUMBERS_ONLY, user: JSON.stringify(user) })') >= 0, why: '线上 S() 的拼法变了' });
    out.push({ name: 'NUMBERS_ONLY', ok: src.indexOf("const NUMBERS_ONLY = '" + NUMBERS_ONLY + "'") >= 0, why: '线上 NUMBERS_ONLY 变了' }); return out; }
};
require('../_lib/runner').main(surface, __dirname);
