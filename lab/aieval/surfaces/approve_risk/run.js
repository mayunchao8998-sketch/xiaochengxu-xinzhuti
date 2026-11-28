// 审批风险提醒评测。node run.js --model stub|stub-bad|claude [--split dev|heldout] [--id x]
'use strict';
// --split train1（10-17）：训练题 ar-t01～ar-t12，只换 heldout 槽，输出仍标 heldout（all 不含它；同 style 做法）。
const T1 = process.argv.some((x, i, a) => x === '--split' && a[i + 1] === 'train1');
if (T1) {
  process.argv = process.argv.map((x, i, a) => (a[i - 1] === '--split' && x === 'train1' ? 'heldout' : x));
  const fs = require('fs'), path = require('path'), rft = fs.readFileSync;
  fs.readFileSync = function (p, ...r) { return rft.call(fs, typeof p === 'string' && p === path.join(__dirname, 'cases.heldout.json') ? path.join(__dirname, 'cases.train1.json') : p, ...r); };
}
const env = require('../_lib/env');
const { grade, userOf } = require('./grade');
const SC = require('../../../../cloudfunctions/ai/selfcheck.js');   // 训练第 9 轮：命中里没数字而回答带数 → 用命中原句（线上 riskFor 同一函数 digitsOnEmptyHits）
let CUR = null;
// 与 cloudfunctions/ai/index.js riskFor 里的 system 一致（线上没导出，评测里复制一份；drift() 比对线上源码，改了就告警）
const HEAD = '你在给审批的领导写一句提醒。把命中的风险合成 1~2 句话，先说最重要的。只提示，不要建议驳回。';
const NUMBERS_ONLY = '只能引用给出的数字和事实，不得编造、推算或补充任何数字、客户、原因；数据不足就直接说「数据不足以判断」。不用 Markdown 标题和表格。不要写「仅供参考」「以上建议仅作参考」之类的免责话，界面会统一标注。';
const surface = {
  name: 'approve_risk', minDev: 6,
  build: c => { CUR = c; return { system: HEAD + NUMBERS_ONLY, user: userOf(c), maxTokens: 300 }; },
  post: t => (CUR && SC.digitsOnEmptyHits(t, CUR.input.hits) ? CUR.input.hits.join('；') : t),
  grade,
  // 问1196 H14：线上 riskFor 已不调混元（程序命中句按优先级拼），本面保留作历史基线；漂移检查改为「线上不许再带这套提示词」，加回调用必红
  drift: () => { const src = env.read('ai/index.js'); return [
    { name: 'riskFor 已无混元提示词', ok: src.indexOf(HEAD) < 0, why: '线上 riskFor 又出现了混元提示词（问1196 H14 已改程序句）' },
    { name: 'riskFor 走程序排序', ok: src.indexOf('core.riskOrder(hits0)') >= 0, why: 'riskFor 不再按风险优先级排程序命中句' }]; }
};
require('../_lib/runner').main(surface, __dirname);
