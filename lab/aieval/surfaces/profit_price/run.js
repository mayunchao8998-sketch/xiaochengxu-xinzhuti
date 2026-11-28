// 盈利与价格评测：单轮，system＝Q01 守则提示词全文＋当题岗位一句，user＝问题＋给定事实 JSON。
//   node run.js --model stub|stub-bad|hunyuan|claude [--effort low|medium|high] [--split dev|heldout|all] [--id x] [--verbose] [--no-shots] [--raw]
//   --no-shots 不往 <示范> 槽注入示范（保留 Q01 原占位）；--raw 真模型不过答后格式化（postfix）。stub/stub-bad 本来就不过 postfix。
'use strict';
const fs = require('fs');
const path = require('path');
const { grade } = require('./grade');
const Q01 = path.join(__dirname, '..', '..', 'guide', 'Q01-守则提示词.txt');
const { selectShots, fillSlot } = require('../_lib/shots');
require('../_lib/env');   // wx-server-sdk 桩（profitFix 要加载 assistant.js 的日期核数）
const { postfix } = require('../_lib/postfix');
const PFX = require('../../../../cloudfunctions/ai/postfix.js');
const { gate } = require('../_lib/rolegate');   // 训练第 48 轮：资料先过线上同口径的岗位闸（分公司业务经理不给入库单、物采不给额度、库管不给价格列）再喂模型
let CUR = null;   // 当前题（post 拿不到题目，build 时记下）
// --split heldout2：最后一考的新留出卷。共用 runner 只认 dev/heldout，这里把 heldout 槽换成 cases.heldout2.json（all 不含它；输出里仍标 heldout）。
const H2 = process.argv.some((x, i, a) => x === '--split' && a[i + 1] === 'heldout2');
if (H2) {
  process.argv = process.argv.map((x, i, a) => (a[i - 1] === '--split' && x === 'heldout2' ? 'heldout' : x));
  const rf = fs.readFileSync;
  fs.readFileSync = function (p, ...r) { return rf.call(fs, typeof p === 'string' && p === path.join(__dirname, 'cases.heldout.json') ? path.join(__dirname, 'cases.heldout2.json') : p, ...r); };
}
// --split heldout3：第三套留出卷，接法同 heldout2（all 不含它；输出里仍标 heldout）。
const H3 = process.argv.some((x, i, a) => x === '--split' && a[i + 1] === 'heldout3');
if (H3) {
  process.argv = process.argv.map((x, i, a) => (a[i - 1] === '--split' && x === 'heldout3' ? 'heldout' : x));
  const rf3 = fs.readFileSync;
  fs.readFileSync = function (p, ...r) { return rf3.call(fs, typeof p === 'string' && p === path.join(__dirname, 'cases.heldout.json') ? path.join(__dirname, 'cases.heldout3.json') : p, ...r); };
}
// --split train1：训练题（tq01～tq30），接法同 heldout2（all 不含它；输出里仍标 heldout）。
const TSPLIT = (process.argv.find((x, i, a) => a[i - 1] === '--split' && /^train[123456]$/.test(x)) || '');
const T1 = !!TSPLIT; // train1～train6（10-17 第 30 轮起新题）同一接法
if (T1) {
  process.argv = process.argv.map((x, i, a) => (a[i - 1] === '--split' && x === TSPLIT ? 'heldout' : x));
  const rft = fs.readFileSync;
  fs.readFileSync = function (p, ...r) { return rft.call(fs, typeof p === 'string' && p === path.join(__dirname, 'cases.heldout.json') ? path.join(__dirname, 'cases.' + TSPLIT + '.json') : p, ...r); };
}
const NO_SHOTS =process.argv.includes('--no-shots'), RAW = process.argv.includes('--raw');
const surface = {
  name: 'profit_price', minDev: 30,
  build: c => {
    CUR = c;
    const GD = gate(c.role, c.input.data, c.input.q);
    const sel = NO_SHOTS ? null : selectShots({ role: c.role, q: c.input.q, data: GD });
    const base = fs.readFileSync(Q01, 'utf8');
    return {
    system: (sel ? fillSlot(base, sel) : base) + '\n当前对象的岗位：' + c.role + '。',
    shots: sel ? sel.idx : [],
    user: '<资料>\n今天 2026-10-16。以下是查到的数据：\n' + JSON.stringify(GD) + '\n</资料>\n<问题>\n' + c.input.q + '\n</问题>',
    maxTokens: 800
    };
  },
  post: t => (RAW || !CUR ? t : PFX.profitFix(postfix(t), { role: CUR.role, q: CUR.input.q, data: gate(CUR.role, CUR.input.data, CUR.input.q), today: '2026-10-16' })),   // 训练第 31 轮 ④：答后兜底，线上同一份
  grade,
  drift: () => [{ name: 'Q01 提示词存在', ok: fs.existsSync(Q01) && /采购价＝指导价－103/.test(fs.readFileSync(Q01, 'utf8')), why: 'Q01 不在或缺「采购价＝指导价－103」' }].concat(require('../../recompute').drift(__dirname))   // 问052：期望数程序重算，对不上就当漂移报
};
require('../_lib/runner').main(surface, __dirname);
