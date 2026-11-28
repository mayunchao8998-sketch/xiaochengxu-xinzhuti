// -*- coding: utf-8 -*-
// d8241 · 问1305-11 A：aitrade explain／ask 出口（共用 explain.render）拦「模型在 {fN} 占位符之外自己写数」。
//   1 对照：只用占位符的合格输出放行并代入
//   2 占位符外各种写法的数字一律拒（阿拉伯、全角、中文、大写、圈号、百分号、分数、半、倍数说法）
//   3 summary 与 points 各自都拦；占位符拼接、空格占位、未知占位都拒
//   4 explain.js、ask.js 都经 render，没有第二条出口（源码核）
// 撤修 D8241_MUT=nonum（去掉数字闸）→ 2、3 红；D8241_MUT=nobei（去掉倍数词）→ 倍数项红。末行「共 N 项，通过 M，失败 K」。
'use strict';
const path = require('path'), fs = require('fs');
const FN = path.join(__dirname, '..', 'cloudfunctions', 'aitrade');
const MUT = process.env.D8241_MUT || '';
if (MUT) {
  const rd = fs.readFileSync; let hit = false;
  const T = { nonum: ["if (NUM_RE.test(raw) || NUM_RE.test(raw.normalize('NFKC')) || NUM_RE.test(nb))", "if (false)"], nobei: ['倍', '〇倍'] };
  fs.readFileSync = function (f, ...r) { const t = rd.call(this, f, ...r);
    if (String(f) !== path.join(FN, 'explain.js') || typeof t !== 'string') return t;
    const m = T[MUT]; if (!m) { console.log('未知撤修'); process.exit(3); }
    if (t.indexOf(m[0]) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); }
    hit = true; return MUT === 'nobei' ? t.replace(/(const NUM_RE = [^\n]*?)倍/, '$1') : t.replace(m[0], m[1]); };
  process.on('exit', () => { if (!hit) console.log('撤修没生效'); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const E = require(path.join(FN, 'explain.js'));
const v = { facts: [{ key: 'f1', display: '20.000 吨' }], scenarios: [{ facts: [{ key: 'f2', display: '600,000.00 元' }] }] };
const R = (s, pts) => E.render({ summary: s, points: pts || [] }, v, 'boss');
ok(!!R('库存 {f1}，毛利 {f2}', [{ text: '看 {f1}', refs: ['f1'] }]) && R('库存 {f1}').summary === '库存 20.000 吨', '1 对照：只用占位符放行并代入');
const bad = ['库存 30 吨', '库存３０吨', '库存约三百吨', '涨了百分之十', '涨价10%', '库存①吨', '库存一半', '1,200 吨', '库存 {f1}0', '约二十吨', '库存肆拾吨', '利润翻倍', '是去年的两倍', '涨了一倍'];
bad.forEach(s => ok(R(s) === null, '2 summary 里占位符外数字拒：' + s));
bad.slice(0, 5).forEach(s => ok(R('库存 {f1}', [{ text: s, refs: [] }]) === null, '3 points 里拒：' + s));
ok(R('库存 { f1 }') === null && R('库存 {f9}') === null && R('库存 {{f1}}') === null, '3 空格占位、未知占位、套括号都拒');
const src = n => fs.readFileSync(path.join(FN, n), 'utf-8');
ok(/explain\.js|render\(/.test(src('explain.js')) && /explainMod\.render\(/.test(src('ask.js')) && /render\(/.test(src('explain.js')), '4 ask 经 explainMod.render；explain 自带 render');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
