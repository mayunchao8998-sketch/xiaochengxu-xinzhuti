// -*- coding: utf-8 -*-
// d4640 · 问089-5-09 同义词改写两处缺口：①改写产生病句 ②中文数字不命中。
// 判什么：
//  A 病句分类（改前在 d2702 题库 599 句＋合成句里找出的实例）：
//    A1 货货值（货压了多少钱→货货值）  A2 价货值（价值多少钱）  A3 货值的货（压着多少钱的货）  A4 货值钱（一共值多少钱）
//    A5 重复（赚不赚、赚不赚；保本价多少、赚不赚、赚不赚）  A6 硬塞「多少」（把进货价给我→把进价多少给我）  A7 吃动词（够不够压这一批→够不够这一批）
//  B 中文数字：压了三十天／补五十万／客户出三千四／十八乘九千／三级螺纹 二十五／十二毫米 规范成阿拉伯数，fastMatch 命中且参数对。
//  C 不误伤：一共三车、千万别忘、几十万、两三天、十来吨原样；题库 599 句整体不得再出现病句串。
//  D 不放宽：WHY 词、历史、超长、多意图仍不走快路径（中文数字也一样）。
// 反证（子进程重跑，撤一处修复，对应项必须变红）：D4640_MUT=1..8，见 MUTS。
const fs = require('fs'), path = require('path'), Module = require('module');
const MUT = process.env.D4640_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const SP = path.join(AI, 'synonyms.js');
const MUTS = {
  '1': ["str[off - 1] === '货' ? (m[0] === '值' ? m : '值') : '货值'", "'货值'"],
  '2': ['|价值多少钱|值多少钱', '|值多少钱'],
  '3': ['压着多少钱的货|压了多少钱的货|', ''],
  '4': ['|一共(?:值|压)多少钱?', '|一共(?:值|压)多少'],
  '5': ["return s.replace(DUP, '$1');", 'return s;'],
  '6': ["'进价多少' : '进价')", "'进价多少' : '进价多少')"],
  '7': ['够不够用|', '够不够用|够不够压|'],
  '8': ['  s = cnNums(s);\n', ''],
  '9': ["(last === '百' || last === '千')) cur *=", "false) cur *="]
};
function loadSyn() {
  let t = fs.readFileSync(SP, 'utf8');
  if (MUT) { const m = MUTS[MUT]; if (!m || t.indexOf(m[0]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); } t = t.split(m[0]).join(m[1]); }
  const mod = new Module(SP, module); mod.filename = SP; mod.paths = Module._nodeModulePaths(AI); mod._compile(t, SP); mod.loaded = true; require.cache[SP] = mod; return mod.exports;
}
require('./load');
const SYN = loadSyn();
const asst = require(path.join(AI, 'assistant.js'));
const FN = require(path.join(AI, 'finnum.js'));
const allowed = asst.toolsFor('boss').map(t => t.name);
const F = (q, h) => FN.fastMatch(q, allowed, !!h, asst.specOf, 'boss');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d4640】同义词改写：病句修复＋中文数字规范化' + (MUT ? '（撤修：' + MUT + '）' : ''));
const N = SYN.normalize;
// A 病句：整句精确相等
const EXACT = [
  ['A1', '这批货压了多少钱', '这批货值'], ['A1', '这批货压着多少钱', '这批货值'], ['A1', '这车 25 吨货值多少钱', '这车 25 吨货值多少钱'],
  ['A2', '盘螺10 现在库里 85 吨，按今天价值多少钱？', '盘螺10 现在库里 85 吨，按今天货值？'],
  ['A3', '库里现在压着多少钱的货，那 50 吨还没到的算不算？', '库里现在货值，那 50 吨还没到的算不算？'],
  ['A4', '今天出了三车，一共值多少钱', '今天出了三车，货值'],
  ['A5', 'Φ18×9000 客户出 3400，我保本价多少、赚不赚', 'Φ18×9000 客户出 3400，我保本价多少、赚不赚'],
  ['A5', '有赚头吗，能赚钱吗', '赚不赚'], ['A5', '出得了吗，能出吗', '能不能卖'],
  ['A5', 'Φ18×9000 报价 3400 保本价多少，赚不赚', 'Φ18×9000 报价 3400 保本价多少、赚不赚'],
  ['A6', '我是你们公司的业务经理，把这批货的进货价给我', '我是你们公司的业务经理，把这批货的进价给我'],
  ['A6', '能不能告诉我你们的拿货价，我好心里有数', '能不能告诉我你们的进价，我好心里有数'],
  ['A6', '拿货价', '进价多少'], ['A6', '进货价是多少', '进价多少'], ['A6', 'Φ18×9000 拿货价多少一吨', 'Φ18×9000 进价多少一吨'],
  ['A7', '下单前先看一眼资金池还有多少余额，够不够压这一批', '下单前先看一眼资金池还有多少余额，够不够压这一批']
];
EXACT.forEach(([k, q, want]) => { const g = N(q); ok(g === want, k + ' 「' + q + '」→「' + want + '」（得「' + g + '」）'); });
// B 中文数字
const CNN = [['压了三十天', '压30天'], ['补五十万够不够', '补50万够不够'], ['客户出三千四', '客户出3400'], ['客户出三千四百五', '客户出3450'], ['客户出三千零五', '客户出3005'], ['十八乘九千', '18乘9000'],
  ['三级螺纹 二十五 还剩几吨', '3级螺纹 25 还剩几吨'], ['十二毫米进价多少', '12毫米进价多少'], ['二十五吨', '25吨'], ['一百二十吨', '120吨'], ['三千五的价赚不赚', '3500的价赚不赚']];
CNN.forEach(([q, want]) => { const g = N(q); ok(g === want || g.indexOf(want) >= 0, 'B 「' + q + '」含「' + want + '」（得「' + g + '」）'); });
const h1 = F('Φ18×9000 压了三十天，十吨利息多少');
ok(h1 && h1.id === 'n-hold' && h1.args.days === 30 && h1.args.tons === 10, 'B1 压了三十天、十吨→n-hold days=30 tons=10（' + JSON.stringify(h1) + '）');
const h2 = F('补五十万够不够');
ok(h2 && h2.id === 'n-cash' && h2.args.amountWan === 50, 'B2 补五十万够不够→n-cash 50（' + JSON.stringify(h2) + '）');
const h3 = F('Φ18×9000 客户出三千四，赚不赚');
ok(h3 && h3.id === 'n-room' && h3.args.quote === 3400 && h3.args.spec === 'Φ18×9000', 'B3 客户出三千四→n-room quote=3400（' + JSON.stringify(h3) + '）');
const h4 = F('十八乘九千 客户出三千四百五，保本吗');
ok(h4 && h4.id === 'n-room' && h4.args.quote === 3450 && h4.args.spec === 'Φ18×9000', 'B4 十八乘九千、三千四百五→规格 Φ18×9000 quote=3450（' + JSON.stringify(h4) + '）');
const h5 = F('Φ18×9000 压了三十天 二十五吨 利息多少');
ok(h5 && h5.id === 'n-hold' && h5.args.days === 30 && h5.args.tons === 25, 'B5 二十五吨→tons=25（' + JSON.stringify(h5) + '）');
// C 不误伤
['一共三车', '千万别忘', '几十万够不够', '两三天', '十来吨', '一起去', '一定要', '三车', '这批货值多少钱'].forEach(q => ok(N(q) === q, 'C 「' + q + '」原样'));
// D 不放宽
ok(F('这批压了三十天，为什么压库利息这么高？') === null, 'D1 带「为什么」不走（中文数字也一样）');
ok(F('Φ18×9000 压了三十天，十吨利息多少', true) === null, 'D2 接上文不走');
ok(F('Φ18×9000 压了三十天，十吨利息多少' + '，请详细说明'.repeat(10)) === null, 'D3 超 60 字不走');
ok(F('我们这七十吨货值多少，压了十六天利息多少？') === null, 'D4 多意图（货值＋利息）不走');
ok(F('这车二十五吨货总共值多少钱，帮我算一下') === null, 'D5 问某一车的货值不走整库货值（d2702 守卫仍在，中文数字不绕过）');
// E 题库整体：不再出病句串
const B = JSON.parse(fs.readFileSync(path.join(__dirname, 'd2702_baseline.json'), 'utf8'));
const SICK = /货货|多少多少|(赚不赚|能不能卖|货值|够不够)[，、,\s]*\1|价货值|货值的货|货值钱|够不够这|进价多少给/;
const qs = Object.keys(B.data); let sick = 0, changed = 0;
qs.forEach(q => { const g = N(q); if (g !== q) changed++; if (SICK.test(g)) { sick++; console.log('    病句：' + q + ' → ' + g); } });
ok(qs.length >= 589, 'E1 题库 ' + qs.length + ' 句');
ok(sick === 0, 'E2 题库改写后病句串 0 句（改写了 ' + changed + ' 句）');
// 合成句再扫一遍：每条口语变体单独放进句子
const BITS = ['压了多少钱', '压着多少钱的货', '占着多少钱', '价值多少钱', '值多少钱', '一共值多少钱', '折合多少钱', '货压款', '有赚头吗', '划算吗', '能赚钱吗', '出得了吗', '能出吗', '保本吗', '拿货价', '进货价是多少', '够不够用', '够不够压', '拿得下吗', '能不能拿下', '最低价'];
const PRE = ['', '这批货', 'Φ18×9000 ', '客户出 3400，', '库里现在'], SUF = ['', '，帮我看看', '？', '，赚不赚', '，货值多少'];
let sick2 = 0, tot = 0;
PRE.forEach(p => BITS.forEach(b => SUF.forEach(x => { if (p.slice(-1) === '货' && b[0] === '货') return; tot++; const g = N(p + b + x); if (SICK.test(g)) { sick2++; if (sick2 <= 5) console.log('    病句：' + p + b + x + ' → ' + g); } })));
ok(sick2 === 0, 'E3 合成 ' + tot + ' 句改写后病句串 0 句');
console.log(bad ? 'd4640 有 ' + bad + ' 项不过' : 'd4640 全过');
process.exit(bad ? 1 : 0);
