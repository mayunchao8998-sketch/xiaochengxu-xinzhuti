// d925 V2 甲乙全局件静态核：入库页 A 版（根 .v2、无 bglow、悬浮坞、.lite 帧）、身份卡不重复机构、冻结面零差异、无黄色/手机号
require('./rep_gate');
const fs = require('fs'), cp = require('child_process'), path = require('path');
const R = path.join(__dirname, '..'), rd = p => fs.readFileSync(path.join(R, p), 'utf8');
const MUT = process.env.D925_MUT;           // 变异：删掉某个必备片段，应变红
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗ ' + m); } };
// 10-05 修件 依据：6ce32366 把入库页全局段 .page.v2 收窄成 .page.v7（止住全站泄漏），入库页根仍带 v7＋v2；下面坞的三条断言选择器随之改 .page.v7，内容不变
let wx = rd('miniprogram/pages/add/index.wxml'), ss = rd("miniprogram/app.wxss");
if (MUT === 'dock') ss = ss.rg(/\.page\.v7\.lite \.dock/g, '.zz');
if (MUT === 'bglow') wx = wx.rg('page v2', 'class="page v2"><view class="bglow"></view><view class="x');
ok(/class="(?:v\d+ )?page v2 /.test(wx), '入库页根带 .v2');
ok(!/class="bglow"/.test(wx), '入库页无 bglow');
ok(/class="dock"/.test(wx) && /\.page\.v7 \.dock\{position:fixed/.test(ss), '提交坞悬浮');
ok(/\.page\.v7\.lite[^{]*\.dock/.test(ss), '.lite 帧覆盖坞');
ok(/先拍一张凭证才能交/.test(wx) && /\.page\.v7 \.dock \.save\.off\{opacity:\.5/.test(ss), '补录未拍凭证文案与 .50');
ok(/bindtouchstart="useTruckHint"/.test(wx), '带入保留 bindtouchstart');
const tool = rd('miniprogram/pages/add-tool/index.wxml');
ok(/class="v\d+ page v2 /.test(tool) && /class="dock"/.test(tool), 'add-tool 与入库页同一份（样式在 app.wxss 全局一份）');
const uc = rd('miniprogram/components/usercard/index.wxml');
ok(/org !== '山晋国贸'/.test(uc), '身份卡单位是山晋国贸时不重复品牌');
ok(!/#fff\b/i.test(ss.slice(ss.indexOf('/* V2-14'), ss.indexOf('==V2 全局 end'))), 'V2-14 块无纯白 hex');
ok(!/1[3-9]\d{9}/.test(wx + ss), '无手机号');
const g = (a) => cp.execSync('git ' + a, { cwd: R }).toString();
ok(g('diff HEAD --stat -- miniprogram/pages/stock miniprogram/utils/role.js').trim() === '', 'stock、role.js 相对起点零差异');
// 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
ok(g('diff 117d150 --stat -- miniprogram/pages/millstock').trim() === '' && require('./_wx1017.js').zeroOr1017('117d150'), '闻喜库零差异（wxtask 仅问1017 出货单位两笔那几行除外）');
console.log(bad ? '✗ d925 有 ' + bad + ' 处' : '✅ d925 全过');
process.exit(bad ? 1 : 0);
