// -*- coding: utf-8 -*-
// 问799 出处直达单据详情；问800 顶栏范围内渐隐、内容不钻到状态栏胶囊下
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d6194_q785_799_800.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const bad = (c, m) => ok(!c, '反证 ' + m);   // 反证：被破坏的版本必须判红
const A = 'pages/aiask/';
const js = rd(A + 'index.js'), wxml = rd(A + 'index.wxml'), wxss = rd(A + 'index.wxss');

const ver = rd(A + 'x088b_ver.js');
const jump = x => /verOpen\(e\) \{[\s\S]*?route\.js'\)\.open\(\{ bizType: it\.kind === 'plan' \? 'plan' : 'order', bizId: it\.code/.test(x);
ok(jump(js), '799：点出处走中央路由进单据详情（权限由详情页和服务端闸把关）');
bad(jump(js.replace("require('../../utils/route.js').open({ bizType: it.kind", "void ({ bizType: it.kind")), '799：去掉跳转必须判红');
ok(!/verSheet|verSeeOld|引用版本|最新版本/.test(wxml + js.replace(/\/\/[^\n]*/g, '')), '799：出处半屏和版本字样已撤');
ok(/const chip = x => '出处 ' \+ x\.code;/.test(ver) && !/'v' \+/.test(ver.replace(/\/\/[^\n]*/g, '')), '799：胶囊不带版本号');
bad(/'v' \+/.test("const chip = x => '出处 ' + x.code + ' v' + x.v;"), '799：胶囊带 v1 必须判红');
ok(!/按 v\{\{/.test(wxml) && /单据已更正'/.test(ver), '799：更正条和重答钮不出版本号');
// 800
// 问855 二次返工已把 .nav::before 单色渐隐换成 .npw 三片底垫（d6200 逐条守）；这里仍守问800 本意：渐隐底层只在导航栏高度内、在按钮之下（z-index:-1）、不往下伸
const navfade = x => /(^|\n)\.npw\{ position:absolute; left:0; top:0; right:0; height:88%; z-index:-1;/.test(x) && /\.npw\.s1\{ top:88%; height:6%; \}/.test(x) && /\.npw\.s2\{ top:94%; height:6%; \}/.test(x) && /\.nav\.nsc \.npw\.s1\{ opacity:\.7; \}/.test(x) && /\.nav\.nsc \.npw\.s2\{ opacity:\.3; \}/.test(x);
ok(navfade(wxss), '800：顶栏内有自上而下渐隐的底层（只在导航栏高度内、在按钮之下）');
bad(navfade(wxss.replace(/(^|\n)\.npw\{[^\n]*/, '\n')), '800：去掉顶栏渐隐层必须判红');
bad(navfade(wxss.replace('height:88%; z-index:-1;', 'height:88%; bottom:-240rpx; z-index:-1;').replace('.npw.s2{ top:94%; height:6%; }', '.npw.s2{ top:94%; height:300%; }')), '800：往下伸盖按钮必须判红');
bad(navfade(wxss.replace('height:88%; z-index:-1;', 'height:88%; z-index:1;')), '800：渐隐层压到按钮之上必须判红');

console.log(fail ? '❌ d6194 ' + fail + ' 条失败' : '✅ d6194 全部通过（共 ' + pass + ' 条）');
process.exit(fail ? 1 : 0);
