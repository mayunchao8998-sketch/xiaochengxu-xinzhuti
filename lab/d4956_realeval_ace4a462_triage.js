// -*- coding: utf-8 -*-
// d4956 · 真调 ace4a462 分诊（问197，11-01）：D304 校对误拦、D301 只剩半句、D308/D309 原句被插话、M42 单轮卡死耗尽总预算。
// 判什么：① policy.detect 不把「审批前不扣库存」「审批前就扣库存吗？」这类否定／复述当说反，真说反（审批前就核减、先发货后收款）仍检出；
//   ② prepayFix 对带否定的口径句（不做应收类）不整段换成半句，真放货（可以先放、走授信）仍换；
//   ③ 回答已带口径库整句时 postfix 不再往里插「按先进先出算。」，没带口径句的成本类回答照补；
//   ④ llm.hedgeRun：首发卡住超时才补发，先回的用，快的不补发，预算不够不补发，两发都失败才抛。
// 反证：D4956_MUT=old_neg 撤掉 NEG 补词、old_prepay 撤掉 prepayFix 的否定判断、old_ins 撤掉 carries 判断，各自必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const MUT = process.env.D4956_MUT || (process.argv.includes('--bug') ? 'old_wholeneg' : '');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const src = f => fs.readFileSync(path.join(AI, f), 'utf8');
function mutated(f, from, to) {
  const tmp = path.join(AI, '.d4956_' + f);
  fs.writeFileSync(tmp, src(f).replace(from, to)); return tmp;
}
let policy = require(path.join(AI, 'policy.js'));
if (MUT === 'old_neg') {
  const t = mutated('policy.js', /const NEG = \/[^\n]*\/;/, "const NEG = /不是|不按|不算|不能|不做|不会|并非|而非|不再|禁止|没有|切勿|别/;").replace(/\.d4956_policy\.js$/, '.d4956_policy.js');
  const s = fs.readFileSync(t, 'utf8').replace("    if (/[？?]\\s*$/.test(x)) return;", ''); fs.writeFileSync(t, s);
  policy = require(t); fs.unlinkSync(t);
}
const detect = (t) => policy.detect(t, '').length;
// ① detect
['库存在领导审批完才核减，审批前不扣库存。未来单不算在库。', '审批前就扣库存吗？不扣。库存在领导审批完才核减。', '库存在领导审批完成后核减，审批前不核减。', '库存要等领导审批完才核减，提交时不扣库存。', '库存审批前没有扣，领导审批完才核减。'].forEach(t => ok(detect(t) === 0, '① 否定／复述不误拦：' + t.slice(0, 22)));
['审批前就核减库存，之后再批。', '审批前就扣库存。', '可以先发货后收款。', '价差 103 ＝ 运费 90 ＋ 让价 13。'].forEach(t => ok(detect(t) === 1, '① 真说反仍检出：' + t.slice(0, 22)));
// ② prepayFix
let PF = require(path.join(AI, 'postfix.js'));
if (MUT === 'old_ins') { const t = mutated('postfix.js', /!require\('\.\/policy\.js'\)\.carries\(t\) && /g, ''); PF = require(t); fs.unlinkSync(t); }
if (MUT === 'old_prepay') { const t = mutated('postfix.js', /const bad = t\.split[^\n]*\n/, 'const bad = PREPAY_BAD.test(t);\n'); PF = require(t); fs.unlinkSync(t); }
if (MUT === 'old_wholeneg') { const t = mutated('postfix.js', /const bad = t\.split[^\n]*\n/, "const bad = t.split(/(?<=[。！？\\n；])/).some(x => PREPAY_BAD.test(x) && !require('./policy.js').NEG.test(x));\n"); PF = require(t); fs.unlinkSync(t); }
if (MUT === 'old_r4') { const t = mutated('policy.js', /\|不行\|不可\|不允许[^\/]*\//, '/'); policy = require(t); fs.unlinkSync(t); }
if (MUT === 'old_r3') { const t = mutated('postfix.js', /return !PREPAY_REFUSE\.test\(x\);/, 'return true;'); PF = require(t); fs.unlinkSync(t); }
const q1 = '能不能先发货后收款，做应收吗';
ok(PF.prepayFix('事前可以拦，事后只能记；先款后货，不做应收类。', q1) === '事前可以拦，事后只能记；先款后货，不做应收类。', '② 带否定的口径句原样保留');
ok(PF.prepayFix('事前可以拦，事后只能记；山晋先款后货、不做应收，集采、本部有先货后款和应收。', q1) === '事前可以拦，事后只能记；山晋先款后货、不做应收，集采、本部有先货后款和应收。', '② 口径库 P01 新正文（带先货后款、应收）原样保留，不当坏词换掉');
ok(/款到账才能放/.test(PF.prepayFix('可以先放，走授信账期。', '客户说钱后天才到，这车货能不能先放走')), '② 真放货仍换成口径原话');
ok(/款到账才能放/.test(PF.prepayFix('可以先发货，做应收。', q1)), '② 先发货做应收仍换');
// 返修三（真调 D301）：讲到先发货后收款但明说不行／不做的是正确句，不换；换上的话取口径库 P01 正文
['不能。先发货后收款属于应收，公司不做。', '不能，先发货后收款不行，不做应收类，先款后货。'].forEach(t => ok(PF.prepayFix(t, q1) === t, '② 话题提及且同句明拒不换：' + t));
['可以先发货，但不做应收。', '走应收，先发后收。'].forEach(t => ok(PF.prepayFix(t, q1) !== t, '② 肯定放行仍换：' + t));
ok(PF.prepayFix('可以先发货后收款，不用担心。', q1).startsWith('事前可以拦，事后只能记；山晋先款后货、不做应收，集采、本部有先货后款和应收。'), '② 换上的句子带口径库 P01 正文');
ok(PF.prepayFix('可以先放。', q1).indexOf(policy.ENTRIES.find(e => e.id === 'P01').text) === 0, '② P01 正文与口径库一致');
// 返修四（真调 D302「这条回答没有通过校对」）：policy.detect 把「先货后款不行」这类明拒复述当说反，重写两轮仍如此即整条拦掉；双重否定「不是不可以」等于可以
['先货后款不行。事前可以拦，事后只能记。', '先货后款不符合公司口径。', '先货后款行不通。', '先货后款不可以，因为先款后货。'].forEach(t => ok(detect(t) === 0, '① 明拒复述不误拦：' + t));
['先货后款不是不可以。', '先货后款，可以。'].forEach(t => ok(detect(t) === 1, '① 双重否定／肯定仍检出：' + t));
['先发货后收款不是不可以。', '先发货后收款并非不行。'].forEach(t => ok(PF.prepayFix(t, q1) !== t, '② 双重否定当放行换：' + t));
// 审核退回第 15 条：否定只管直接跟着的坏词；无需／不用／不会有问题 不豁免放货说法（--bug 撤修必红）
const q2 = '钱没到能不能先放货';
['无需先收款，可以先放货。', '可以先发货后收款，不用担心。', '货款没到也可以放货，不会有问题。', '也能发，先发后收。', '不用等回款，先发货没问题。', '不用等到账，先发没事。', '不必等打款，先放货也行。', '无需等付款，先提货就可以。'].forEach(t => ok(PF.prepayFix(t, q2).endsWith('山晋的货款没到不能先放，款到账才能放。') && PF.prepayFix(t, q2).startsWith('事前可以拦，事后只能记；山晋先款后货、不做应收，集采、本部有先货后款和应收。'), '② 放行说法换成口径原话：' + t));
['不做应收类，先款后货。', '这车货不能先放。先款后货，款到账才能放。', '禁止赊销，也不能先发后收。', '不能先放货，款到账才能放。', '我们不赊账，也不给账期，款到才发。', '没有特批，不能先发。', '不行，先款后货，钱到了才能放货。'].forEach(t => ok(PF.prepayFix(t, q2) === t, '② 正确口径句不换：' + t));
ok(PF.prepayFix('原文不动。', '今天价格多少') === '原文不动。', '② 非该问句不动');
// ③ 不往口径原句里插话
const STD = '价差 103 ＝ 93 到太原运费 ＋ 10 让价；指导价 − 103 就是采购价。';
ok(policy.carries(STD) && !policy.carries('价差大概一百多。'), '③ carries 只认口径库整句');
let out = PF.profitFix(STD, { role: 'boss', q: '价差103是怎么构成的', evid: [], sign: 0, today: '2026-11-01' });
ok(out.indexOf(STD) >= 0, '③ 口径原句保持整句：' + out.slice(0, 40));
out = PF.profitFix('采购价 3500，成本 3400。', { role: 'boss', q: '采购价多少', evid: [], sign: 0, today: '2026-11-01' });
ok(/先进先出/.test(out), '③ 没带口径句的成本类回答照补口径');
// ④ hedgeRun
const LL = require(path.join(AI, 'llm.js'));
(async () => {
  let n = 0;
  const v1 = await LL.hedgeRun(() => { n++; const k = n; return new Promise(r => setTimeout(() => r('c' + k), k === 1 ? 400 : 20)); }, Date.now() + 60000, 60);
  ok(v1 === 'c2' && n === 2, '④ 首发卡住：补发一次，先回的用（' + v1 + '，发 ' + n + ' 次）');
  n = 0;
  const v2 = await LL.hedgeRun(() => { n++; return new Promise(r => setTimeout(() => r('fast'), 10)); }, Date.now() + 60000, 100);
  await new Promise(r => setTimeout(r, 150));
  ok(v2 === 'fast' && n === 1, '④ 首发够快：不补发（发 ' + n + ' 次）');
  n = 0;
  const v3 = await LL.hedgeRun(() => { n++; return new Promise(r => setTimeout(() => r('x'), 200)); }, Date.now() + 5000, 50);
  ok(v3 === 'x' && n === 1, '④ 预算不够补发：不补发');
  n = 0;
  let e4 = '';
  try { await LL.hedgeRun(() => { n++; return new Promise((_, rej) => setTimeout(() => rej(new Error('E' + n)), n === 1 ? 200 : 20)); }, Date.now() + 60000, 50); } catch (e) { e4 = e.message; }
  ok(e4 !== '' && n === 2, '④ 两发都失败才抛（' + e4 + '）');
  n = 0;
  const v5 = await LL.hedgeRun(() => { n++; const k = n; return k === 1 ? new Promise(r => setTimeout(() => r('first'), 200)) : Promise.reject(new Error('boom')); }, Date.now() + 60000, 50);
  ok(v5 === 'first', '④ 补发失败、首发成功：用首发');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
