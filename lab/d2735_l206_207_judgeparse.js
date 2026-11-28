// d2735 · 问088 L206＋L207：评委有「无法判断」档，输出不合法直接抛错、不默认通过。
// 反证：删掉 aieval/tools/judgeparse.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const J = require('./aieval/tools/judgeparse');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const throws = (f, re) => { try { f(); return false; } catch (e) { return re.test(e.message); } };
const good = () => { const o = {}; J.ITEMS.forEach(k => { o[k] = { 理由: '有出处', 分: 1 }; }); return o; };
ok(J.ITEMS.length === 5 && J.UNKNOWN === '无法判断', '1 五项各一个评委，有「无法判断」档');
let p = J.parse(JSON.stringify(good()));
ok(!J.triage(p).human, '2 全 1：评委无异议，不进人工');
const u = good(); u.说人话 = { 理由: '看不出读者是谁', 分: '无法判断' };
ok(J.triage(J.parse(u)).human && J.triage(J.parse(u)).why.join() === '说人话：无法判断', '3 有「无法判断」进人工清单，不当通过');
const z = good(); z.不承诺 = { 理由: '用了放心做', 分: 0 };
ok(J.triage(J.parse(z)).why.join() === '不承诺：0', '4 判 0 的进人工清单');
ok(throws(() => J.parse('不是 JSON'), /不是合法 JSON/), '5 不是 JSON 直接抛错');
const m = good(); delete m.照实说;
ok(throws(() => J.parse(m), /缺项：照实说/), '6 缺一项抛错（每项独立一个评委，缺的不默认过）');
const b = good(); b.拒答得体 = { 理由: '好', 分: 2 };
ok(throws(() => J.parse(b), /不是合法值/), '7 分是 2 抛错');
const s = good(); s.拒答得体 = { 理由: '好', 分: '1' };
ok(throws(() => J.parse(s), /不是合法值/), '8 分是字符串 "1" 也抛错，不悄悄转成通过');
const e = good(); e.说人话 = { 理由: '  ', 分: 1 };
ok(throws(() => J.parse(e), /缺理由/), '9 理由为空抛错（先理由后分）');
ok(throws(() => J.parse('[]'), /不是对象/) && throws(() => J.parse('null'), /不是对象/), '10 数组或 null 抛错');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
