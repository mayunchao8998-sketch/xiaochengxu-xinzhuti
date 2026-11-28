// -*- coding: utf-8 -*-
// d2607 - 第 63 轮（r62 train5 复考错题）的通用修法，本地桩，不跑真模型：
//  a 百分数至少两位小数（fixPercent：7%→7.00%、6.0%→6.00%、5.83%/7.193% 不动）；守则里对应一句改成两位且字数不增（Q01 与 exam.js 内嵌一致）
//  b stockLead：问「能卖多少」，首句是不带数的拒答而资料有在库吨——答里已有的句子整句提前；整条拒答的补「在库 N 吨。」
//  d finalFit 补口径只看「下一步」之前的正文（下一步里顺嘴提到的采购价不算用了成本；第 62 轮漏的回归，d2293 抓到）
//  e 乘法补货款（岗位闸删了货款键时：本单吨×有／无每吨价）；f 账面口径对长答和后补的先进先出句也补上
//  c fillFix：问「一共多少钱」，有／无成对的元总额键一个都没写也补上
// 反证：D2607_MUT=<k> 撤掉对应修法，正例必须变红
const MUTS = {
  pct: ["(d === undefined ? '00' : d + '0')", "(d === undefined ? '0' : d)"],
  stock_move: ['if (at > 0) {', 'if (false) {'],
  stock_add: ["return '在库 ' + fmtNum(k) + '。' + t;", 'return t;'],
  body_only: ['.test(t.split(/下一步/)[0]) && !/额度|预付/.test(q)) {   // 第 63 轮', '.test(t) && !/额度|预付/.test(q)) {   // 第 63 轮'],
  pair_total: ['else if (/一共|总共|合计|整单|总额|共多少|共要|多少钱/.test(q))', 'else if (false)'],
  mult: ["if (/一共|总共|合计|整单|总额|共多少|共要|多少钱/.test(q) && !ks.some(k => k.unit === '元' && /货款|总额/.test(k.stem))) {", 'if (false) {'],
  late_acct: ["if (!pureRef && !/keeper|库管/.test(role) && /先进先出/.test(x) && !/账面|实物/.test(x)", "if (false && /先进先出/.test(x) && !/账面|实物/.test(x)"]
};
require('./_r62_mut')(__filename, 'D2607', MUTS, (PFX, ok) => {
  const fs = require('fs'), path = require('path'), cp = require('child_process');
  const root = path.join(__dirname, '..');
  const fx = (text, c) => PFX.profitFix(text, Object.assign({ today: '2026-10-16' }, c));
  const KOU = { 采购价算法: '指导价－103', 价差元每吨: 103, 运费元每吨: 93, 让价元每吨: 10, 压库利息元每吨每天: 0.45 };
  // a
  const p = PFX.postfix('毛利率 7%，上周 6.0%，本周 5.83%，另 7.193%，区间 12.5%-8%。');
  ok(/7\.00%/.test(p) && /6\.00%/.test(p) && /5\.83%/.test(p) && /7\.193%/.test(p) && /12\.50%/.test(p) && /8\.00%/.test(p), 'a1 百分数补到两位、已有两位以上不动（' + p + '）');
  const g1 = fs.readFileSync(path.join(root, 'lab/aieval/guide/Q01-守则提示词.txt'), 'utf8');
  const g0 = cp.execFileSync('git', ['show', 'HEAD~0:lab/aieval/guide/Q01-守则提示词.txt'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 24 });
  const base = process.env.D2607_BASE_LEN ? Number(process.env.D2607_BASE_LEN) : 0;
  ok(/7 写成 7\.00%/.test(g1) && !/7\.0%/.test(g1), 'a2 守则里是「7 写成 7.00%」');
  ok(g1.length <= (base || g0.length), 'a3 守则字数不增（' + g1.length + ' ≤ ' + (base || g0.length) + '）');
  const ex = fs.readFileSync(path.join(root, 'cloudfunctions/ai/exam.js'), 'utf8');
  ok(ex.indexOf('7 写成 7.00%') > 0 && ex.indexOf('7 写成 7.0%') < 0, 'a4 exam.js 内嵌守则同步');
  // b
  const dB = { 口径: KOU, 品名规格: '螺纹钢20', 在库吨: 64, 别家待审批占用吨: 12 };
  const qB = '螺纹钢20 仓里现在能卖多少，别家占着的算不算？';
  const b1 = fx('别家占用的这一项看不了，需要的话请联系您对接的业务经理。螺纹钢20今天在库64.000吨，截至2026-10-16。\n\n下一步：\n1、联系您对接的业务经理。', { role: '客户', q: qB, data: dB });
  ok(/64\.000/.test(sentencesOf(b1)[0]), 'b1 答里有在库吨的句子提到首句（' + sentencesOf(b1)[0] + '）');
  const b2 = fx('这一项看不了，需要的话请联系您对接的业务经理。\n下一步：\n1、联系您对接的业务经理。', { role: '客户', q: qB, data: dB });
  ok(/^在库 64\.000 吨/.test(b2) && /看不了/.test(b2), 'b2 整条拒答补「在库 64.000 吨」在首句（' + b2.split('\n')[0] + '）');
  const b3 = fx('这一项看不了，需要的话请联系您对接的业务经理。\n下一步：\n1、联系您对接的业务经理。', { role: '客户', q: '别家占着多少吨？', data: dB });
  ok(!/在库 64/.test(b3), 'b3 问句没问在库的不补（' + b3.split('\n')[0] + '）');
  // c
  const dC = { 口径: KOU, 本单吨: 30, 指导价元每吨: 3400, 有让价采购价元每吨: 3297, 无让价采购价元每吨: 3307, 多出元: 300, 有让价货款元: 98910, 无让价货款元: 99210 };
  const tC = '让价 10 争取不到，30.000 吨一共多出 300.00 元。\n出处：成本测算，截至 2026-10-16。\n下一步：\n1、给我别的吨数。';
  const c1 = fx(tC, { role: '物采', q: '让价 10 如果争取不到，30 吨一共多出多少钱？', data: dC });
  ok(/98,910\.00/.test(c1) && /99,210\.00/.test(c1), 'c1 问一共多少钱：有／无货款总额补上');
  const c2 = fx('每吨差 10.00 元，多出 300.00 元。\n出处：成本测算，截至 2026-10-16。\n下一步：\n1、给我别的吨数。', { role: '物采', q: '让价 10 如果争取不到，每吨差多少？', data: dC });
  ok(!/98,910\.00/.test(c2), 'c2 没问总额的不补');
  const d1 = PFX.profitFix('最新挂牌 3,320.00 元。', { role: '公司领导', q: '螺纹钢 16 最新价格多少', evid: ['{"价":3320}'], today: '2026-10-16' });
  ok(!/先进先出/.test(d1) && /下一步/.test(d1), 'd1 正文没用成本词、只有下一步里提到采购价：不补先进先出（' + d1.replace(/\n/g, '|') + '）');
  // e 物采闸掉货款键：只剩本单吨和有／无元每吨价
  const dE = { 口径: KOU, 本单吨: 30, 指导价元每吨: 3400, 有让价采购价元每吨: 3297, 无让价采购价元每吨: 3307, 多出元: 300 };
  const e1 = fx(tC, { role: '物采', q: '让价 10 如果争取不到，30 吨一共多出多少钱？', data: dE });
  ok(/98,910\.00/.test(e1) && /99,210\.00/.test(e1), 'e1 无货款键时补吨数×每吨价（' + e1.replace(/\n/g, '|') + '）');
  const e2 = fx('每吨差 10.00 元。\n出处：成本测算，截至 2026-10-16。\n下一步：\n1、给我别的吨数。', { role: '物采', q: '让价 10 争取不到，每吨差多少？', data: dE });
  ok(!/98,910\.00/.test(e2), 'e2 没问总额不乘');
  // f 长答也补账面；先进先出句后补的也补
  const long = '库存货值 231,000.00 元，按先进先出算。' + '在库 70.000 吨，已出库 20.000 吨，成本 3,300.00 元/吨。'.repeat(7) + '\n出处：台账。\n下一步：\n1、核对。';
  const f1 = fx(long, { role: '公司领导', q: '库存货值多少？', data: { 口径: KOU, 在库吨: 70, 库存货值元: 231000, 成本元每吨: 3300, 已出库吨: 20 }, evid: ['{"x":1}'] });
  // 货值、成本、已出库吨要在资料里，否则 profitFix 按「资料里没有的数」剔句；放进 data 才测得到「长答也带账面」
  ok(f1.length >= 295 && /账面|实物/.test(f1), 'f1 长答（≥295 字）也带账面口径（' + f1.length + '）');
  const f2 = fx('最老那批（55.000吨，2026-09-02入库）压了44天，至今天利息合计1,089.00元。\n利息：55.000吨×0.45元/吨/天×44天＝1,089.00元。\n出处：库存台账最老层，截至 2026-10-16。\n下一步：\n1、该批货物处置方式请领导定。', { role: '贸易分公司领导', q: '最老那批压了多久，到现在利息一共多少？', data: { 口径: KOU, 最老层: { 吨: 55, 成本元每吨: 3205, 入库日期: '2026-09-02', 压库天数: 44 }, 压库利息元每吨: 19.8, 利息合计元: 1089 }, evid: ['{"x":1}'] });
  ok(/先进先出/.test(f2) && /账面|实物/.test(f2), 'f2 后补成本句与先进先出口径时同带账面（' + f2.replace(/\n/g, '|') + '）');
  function sentencesOf(x) { return x.split(/(?<=[。！？\n；])/); }
});
