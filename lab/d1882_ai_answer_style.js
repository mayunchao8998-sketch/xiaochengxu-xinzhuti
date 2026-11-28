// d1882 · 2026-10-15 C08～C13 回答方式（设计 docs/设计/编号预览-20261015/C）
// 钉住：开头无客套、结尾无寒暄、无感叹号／表情／网络腔、数字一个不动；选项行最多 3 项只留一个推荐；
//   领导问盈亏：风险句挪到第一句，固定三选项「看卖还是压｜知道亏，照出｜先不出」不带推荐；非领导不加；无亏损证据不乱加；
//   提示词带 S1～S8；欢迎页建议按岗位（库管无价、物采不碰售价、客户只有帮提计划、闻喜库没有）
// 用法：node lab/d1882_ai_answer_style.js
const path = require('path');
const S = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'style.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const nums = t => (String(t).match(/\d[\d,.]*/g) || []).join('|');
const boss = { role: 'boss' }, sales = { role: 'sales' };
console.log('\n【d1882】C08～C13 回答方式');
// C08 第一句就是答案
const a1 = S.polish('您好！经查询，三级螺纹 25 现有 58.4 吨。如还有其他问题，请随时告诉我。', sales, '三级螺纹 25 还剩几吨');
ok(a1 === '三级螺纹 25 现有 58.4 吨。', 'C08 去开场与结尾寒暄：' + a1);
ok(nums(a1) === '25|58.4', 'C08 数字不动');
const a2 = S.polish('好的，没问题！本周待开票 3 单。希望以上信息对您有帮助。', sales, '待开票几单');
ok(/^本周待开票 3 单/.test(a2) && !/希望|好的|！/.test(a2), 'C08 好的／希望对您有帮助 都去掉：' + a2);
const keep = S.polish('库存 58.4 吨。太棒的是这批没有压库。', sales, '库存');
ok(/没有压库/.test(keep), 'C08 内容句里带词不误删：' + keep);
// C12 平实语气
const a3 = S.polish('哎呀～亲，今天一共 4 车要出哦！😊 加油！', sales, '今天几车');
ok(!/[！!😊～亲哦]/u.test(a3) && /4 车/.test(a3), 'C12 无感叹号、表情、网络腔：' + a3);
ok(nums(a3) === '4', 'C12 数字不动');
ok(!/[\p{Extended_Pictographic}]/u.test(S.polish('完成了✅，共 2 张。', sales, 'x')), 'C12 去表情');
// C11 选项
const o1 = S.polish('建议先对账。\n选项：先对账（推荐）｜先开票（推荐）｜先放着｜再等等', sales, '先做哪个');
const ol = o1.split('\n').filter(l => /^选项/.test(l))[0] || '';
ok(ol.split('｜').length === 3 && (ol.match(/推荐/g) || []).length === 1, 'C11 选项最多 3 项且只留一个推荐：' + ol);
ok(S.polish('只有一项\n选项：甲', sales, 'x').indexOf('选项') < 0, 'C11 少于 2 项的选项行删掉');
// C13 盈亏风险放第一句（领导）
const loss = '库存 12 吨，毛利正常。第一批 125 吨亏 9,350 元，按 910 全卖。\n其余两批不亏。';
const r1 = S.polish(loss, boss, '这批压库怎么办，亏多少');
ok(/^有亏损风险：|^[^。\n]*风险/.test(r1.split('\n')[0]) && /9,350/.test(r1.split('\n')[0]), 'C13 风险句在第一行：' + r1.split('\n')[0]);
ok(r1.split('\n').pop() === '选项：看卖还是压｜知道亏，照出｜先不出', 'C13 三选项固定、末行');
ok(!/推荐/.test(r1), 'C13 不标推荐');
ok(nums(r1).split('|').sort().join() === nums(loss).split('|').sort().join(), 'C13 数字一个不多一个不少：' + nums(r1));
const r2 = S.polish(loss, sales, '这批压库怎么办，亏多少');
ok(!/看卖还是压/.test(r2), 'C13 非领导不加风险句与三选项');
const r3 = S.polish('本月毛利 56 万，各批均有盈余。', boss, '本月毛利多少');
ok(!/看卖还是压|有亏损风险/.test(r3), 'C13 没有亏损证据不乱加');
const r4 = S.polish('有亏损风险：按 910 全卖亏 9,350 元。\n选项：看卖还是压（推荐）｜知道亏，照出｜先不出', boss, '亏多少');
ok(!/推荐/.test(r4), 'C13 模型自带的推荐也摘掉');
// 提示词
const rule = S.styleRules(boss), rule2 = S.styleRules(sales);
ok(/S1\./.test(rule) && /S7\./.test(rule) && /S8\./.test(rule), '提示词：领导带 S1～S8');
ok(/S7\./.test(rule2) && !/S8\./.test(rule2), '提示词：非领导没有 S8');
ok(/第一句就是答案/.test(rule) && /不用感叹号/.test(rule), '提示词：第一句是答案、不用感叹号');
// C04 欢迎页建议按岗位
const lab = r => S.suggestFor({ role: r }).map(x => x.label);
ok(lab('guest').length >= 3 && lab('guest').every(t => !/计划|毛利|额度|进价/.test(t)), 'C04 客户只有直答问句、不带功能入口（问942）：' + lab('guest'));
ok(S.suggestFor({ role: 'wenxi' }).length === 0, 'C04 闻喜库没有');
ok(lab('keeper').every(t => !/价|毛利|额度|元/.test(t)), 'C04 库管不带价：' + lab('keeper'));
ok(lab('purchase').every(t => !/售价|客户|毛利/.test(t)), 'C04 物采不碰客户售价：' + lab('purchase'));
['boss', 'admin', 'sales', 'keeper', 'purchase'].forEach(r => ok(lab(r).length >= 3, 'C04 ' + r + ' 待问问题不少于 3 条'));
console.log('\n' + (bad ? '❌ 失败 ' + bad : '✅ 全部通过'));
process.exit(bad ? 1 : 0);
