// k08 审计打码按形状（5dq 补 ②）：把 api 里的 maskOid / OID_SHAPE / oidShape / oidDeep 原文抠出来单测——28 位真形状 openid 放进各种拼接、嵌套、数组
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SRC = fs.readFileSync(path.join(__dirname, '../../cloudfunctions/api/index.js'), 'utf8');
const PSRC = fs.readFileSync(path.join(__dirname, '../../cloudfunctions/api/proj.js'), 'utf8');   // 2026-10-23 问092-18：maskOid 搬进了 proj.js
const grab = re => { const r = re.exec(/function maskOid\b/.test(re.source) ? PSRC : SRC); if (!r) throw new Error('抠不到 ' + re); return r[0]; };
const code = [grab(/function maskOid\(o\)[^\n]*\n/), grab(/const OID_SHAPE = [^\n]*\n/), grab(/function oidShape\(s, set\) \{[\s\S]*?\n\}\n/), grab(/function oidDeep\(v, set\) \{[\s\S]*?\n\}\n/)].join('');
const M = new Function(code + '; return { maskOid, oidShape, oidDeep };')();
let pass = 0, bad = 0; const reds = [];
const ok = (c, m, x) => { if (c) { pass++; console.log('  PASS ' + m); } else { bad++; reds.push(m); console.log('  FAIL ' + m + (x ? '\n       ' + x : '')); } };
const CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
const mk = () => 'o' + Array.from(crypto.randomBytes(27)).map(b => CH[b % 64]).join('');
const O = mk(), O2 = mk();
const leak = v => JSON.stringify(v).indexOf(O) >= 0 || JSON.stringify(v).indexOf(O2) >= 0;
const cases = [
  ['整串', O], ['冒号拼接 wd:<oid>:r1', 'wd:' + O + ':r1'], ['中文夹着', '联系' + O + '号'], ['前缀字母 x<oid>', 'x' + O], ['前缀 o <oid>（29 位）', 'o' + O],
  ['后缀字母 <oid>abc', O + 'abc'], ['后缀下划线 <oid>_1', O + '_1'], ['后缀连字符 <oid>-2026', O + '-2026'], ['两个直连 <oid><oid2>', O + O2],
  ['逗号分隔', O + ',' + O2], ['URL 参数 ?openid=<oid>&x=1', '?openid=' + O + '&x=1'], ['JSON 串里', JSON.stringify({ a: O })],
  ['深层嵌套', { a: { b: [{ c: [[{ d: O }]] }] } }], ['数组', [O, O2]], ['对象数组', [{ oid: O, from: 'unbind' }]],
  ['键名是 openid', { [O]: 1 }], ['Date 旁边', { at: new Date(), who: O }], ['大写 O 开头（不是微信形状，记下）', 'O' + O.slice(1)],
];
for (const [n, v] of cases) {
  const out = M.oidDeep(v, []);
  const l = (n === '大写 O 开头（不是微信形状，记下）') ? JSON.stringify(out).indexOf('O' + O.slice(1)) >= 0 : leak(out);
  if (n.indexOf('记下') >= 0) { console.log('    ' + n + '：' + (l ? '原样' : '打了')); continue; }
  ok(!l, '形状一道：' + n + ' → ' + JSON.stringify(out).slice(0, 90));
}
// 第二道（涉及集合）兜底：集合里有这个 openid 时再看
for (const [n, v] of cases.filter(c => /后缀|直连|键名/.test(c[0]))) {
  const out = M.oidDeep(v, [O, O2]);
  ok(!leak(out), '两道合起来（openid 在涉及集合里）：' + n + ' → ' + JSON.stringify(out).slice(0, 90));
}
console.log('\nk08 断言 ' + (pass + bad) + '：过 ' + pass + '，红 ' + bad); reds.forEach((m, i) => console.log('  红' + (i + 1) + '. ' + m));
process.exit(bad ? 1 : 0);
