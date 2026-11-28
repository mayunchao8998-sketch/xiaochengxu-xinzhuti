// -*- coding: utf-8 -*-
// d3474 · 2026-10-24 m1024-l6 问088 补 L343：压缩此轮之前／之后：半屏里可填「重点保留什么」，选填，截 40 字并转义，随 histPack 带到云端
// 末行「共 N 项，通过 M，失败 K」。每组都带撤修反证：把落地代码改回去（字符串替换后重载），对应判据必须变红。
const fs = require('fs'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram', 'pages', 'aiask'), CF = path.join(ROOT, 'cloudfunctions', 'ai');
const rd = p => fs.readFileSync(p, 'utf8');
const load = (src, req) => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, req || require); return m.exports; };


const X = load(rd(path.join(MP, 'hist', 'sess', 'x1024_l6.js')));
const wxml = rd(path.join(MP, 'hist', 'sess', 'index.wxml')), js = rd(path.join(MP, 'hist', 'sess', 'index.js'));
ok(/压缩此轮之前/.test(wxml) && /压缩此轮之后/.test(wxml) && !/压缩此条/.test(wxml), '1 菜单写「压缩此轮之前／之后」，不再写「此条」');
ok(/placeholder="重点保留什么"/.test(wxml) && /取消/.test(wxml) && />压缩</.test(wxml), '2 半屏有「重点保留什么」输入、取消、压缩');
ok(/focus: X6\.cleanFocus\(/.test(js), '3 页面把重点交给 histPack');
ok(X.cleanFocus('  留下 <b>价格</b>\n\t【数量】  ') === '留下 b 价格 /b 数量', '4 前端清尖括号、方括号、折空白');
ok(X.cleanFocus('字'.repeat(80)).length === 40, '5 前端截 40 字');
ok(X.cleanFocus(null) === '' && X.cleanFocus(undefined) === '', '6 留空＝空串（选填）');
const CF_ = path.join(CF, 'history.js');
const rq = m => m.charAt(0) === '.' ? require(path.join(CF, m)) : require(m);
const H = load(rd(CF_), rq);
ok(H.focusOf('<script>x</script>').indexOf('<') < 0 && H.focusOf('a'.repeat(99)).length <= 40, '7 服务端 focusOf 再清再截一次');
ok(H.sumOf([{ q: 'q', text: 'a' }], '盘螺价格').focus === '盘螺价格', '8 摘要里存下重点');
ok(H.sumOf([{ q: 'q', text: 'a' }], '').focus === undefined, '9 不填重点时摘要里没有 focus 字段');
const hx = rd(path.join(CF, 'histx.js')), idx = rd(path.join(CF, 'index.js'));
ok(/focus/.test(hx) && /focus:?\s*e\.focus|e && e\.focus|e\.focus/.test(idx), '10 histx.pack 收 focus，入口把 e.focus 交下去');
// 撤修反证
const bad = load(rd(CF_).replace("clip(String(v == null ? '' : v).replace(/[\\u0000-\\u001f\\u007f<>【】]/g, ' ')", "clip(String(v == null ? '' : v)"), rq);
ok(bad.focusOf('<s>').indexOf('<') >= 0, '11 撤修反证：服务端不转义时，第 7 项会变红');
const bad2 = load(rd(path.join(MP, 'hist', 'sess', 'x1024_l6.js')).replace('.slice(0, FOCUS_MAX)', ''));
ok(bad2.cleanFocus('字'.repeat(80)).length === 80, '12 撤修反证：不截长时，第 5 项会变红');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
