// d2165 · 2026-10-16 AI 优化 R2：polish 只收紧——①开场整句「我来看看／我查一下／我帮您查一下」只删开头整句，正文同词不动；
//   ②数被涂成「—」后，开头「对，／没错，／是的，」一起去掉（没涂就不动）；③称呼「亲」只去称呼，不去「亲自」「亲戚」
// REVERT=open／affirm／qin／wire：对应断言必须变红
'use strict';
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const K = require('./d1900_common'); const { ok } = K;
const REV = process.env.REVERT;
const rep = [];
if (REV === 'open') rep.push({ from: '((让)?我(来|帮您|帮你)?(查一下|查查|查询一下|看看|看一下)(吧|哈)?(?=[。！!，,])|', to: '(' });
if (REV === 'affirm') rep.push({ from: "return t.indexOf('—') >= 0 ?", to: 'return false ?' });
if (REV === 'qin') rep.push({ from: "    .replace(/(^|[。！？\\n])亲(?![一-龥])/g, '$1')", to: '' });
const st = K.load('cloudfunctions/ai/style.js', rep.length ? { replace: rep } : undefined);
let idx = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
if (REV === 'wire') idx = idx.replace("stripAffirmOpen(asst.blankNumbers(", "(asst.blankNumbers(");
const P = t => st.polish(t, { role: 'sales' }, 'q');
console.log('\n【d2165】polish 收紧' + (REV ? '（撤修：' + REV + '）' : ''));
ok('o1', P('好的，我来看看。Φ18×9000 在库 98 吨。') === 'Φ18×9000 在库 98 吨。', '「好的，我来看看。」整句去掉');
ok('o2', P('我帮您查一下，Φ18 在库 98 吨') === 'Φ18 在库 98 吨', '「我帮您查一下，」去掉');
ok('o3', P('我查一下。98 吨。') === '98 吨。', '「我查一下。」去掉');
ok('o4', P('Φ18 我查一下的结果是 98 吨。') === 'Φ18 我查一下的结果是 98 吨。', '正文里的同词不动');
ok('o5', P('我查一下的结果是 98 吨。').indexOf('结果是 98 吨') >= 0, '开头但不是整句开场（「我查一下的结果…」）不误删实质');
ok('a1', st.stripAffirmOpen('对，库里还有 — 吨。') === '库里还有 — 吨。', '涂了「—」：开头「对，」去掉');
ok('a2', st.stripAffirmOpen('没错，— 吨') === '— 吨' && st.stripAffirmOpen('是的，— 吨') === '— 吨', '「没错，」「是的，」也去掉');
ok('a3', st.stripAffirmOpen('对，库里 98 吨。') === '对，库里 98 吨。', '没涂「—」：不动');
ok('a4', /stripAffirmOpen\(asst\.blankNumbers\(/.test(idx), 'index.js 核数涂数处接了 stripAffirmOpen');
ok('q1', P('亲Φ18×9000 在库 98 吨。') === 'Φ18×9000 在库 98 吨。', '称呼「亲」去掉');
ok('q2', P('亲～98 吨哦') === '98 吨', '「亲～」去掉');
ok('q3', P('亲自去看了，98 吨。') === '亲自去看了，98 吨。' && P('可以让亲戚来，98 吨。').indexOf('亲戚') >= 0, '「亲自」「亲戚」不动');
K.done('d2165');
