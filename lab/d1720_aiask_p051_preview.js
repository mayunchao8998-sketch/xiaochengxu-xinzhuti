// d1720 · P051 aiask 照 23-aiask 定稿（E13d wp7）：无欢迎副标题、欢迎三条、数格标签上值下带单位、额度条在顶、草稿无✦、已提交只剩三行、失败只剩重试小胶囊
const fs = require('fs'), path = require('path');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const D = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const wx = fs.readFileSync(path.join(D, 'index.wxml'), 'utf8'), ss = fs.readFileSync(path.join(D, 'index.wxss'), 'utf8'), js = fs.readFileSync(path.join(D, 'index.js'), 'utf8');
ok(!/class="gl"/.test(wx), '欢迎态无副标题行');
ok(/welcome: \(d\.welcome \|\| q\)\.slice\(0, 3\)/.test(js), '欢迎推荐卡最多三条（老板岗不再 4 条）');
// 10-18 718b5dc3（问031-2／问075-1～6 数格单位写进标签）：单位由 js 拼进标签 kl＝k（u），模板里值格不再挂 .gu 单位；标签仍在上、值在下
// 换钉（L363 锁形占位）：标签与值之间允许夹 g.lock 块，标签仍在上、值在下
ok(/<view class="gk">\{\{g\.kl \|\| g\.k\}\}<\/view>(?:<block wx:if="\{\{g\.lock\}\}">[\s\S]*?<\/block>(?:<block wx:else>)?)?<view class="gv[^"]*"[^>]*>\{\{g\.v\}\}<\/view>/.test(wx) && !/class="gu"/.test(wx) && !/（\{\{g\.u\}\}）/.test(wx) && /kl: g\.u \? g\.k \+ '（' \+ g\.u \+ '）' : g\.k/.test(js), '数格：标签在上（单位进标签），值在下');
ok(/\.grid \.gc::before\{[^}]*border-radius:24rpx/.test(ss), '数格内嵌圆角格');
const qi = wx.indexOf('class="quotatip"'), mi = wx.indexOf('<view class="msgs">'), fi = wx.indexOf('<view class="foot"');
ok(qi > 0 && qi < wx.indexOf('<view class="welcome"') && qi < mi && qi < fi, '额度条在顶部（快捷胶囊、输入条之上）');
ok(!/class="dstar"/.test(wx), '草稿表无 ✦');
ok(/\.acard\.okc \.atop, \.acard\.okc \.atx, \.acard\.okc \.afoot\{ ?display:none/.test(ss) && /item\.form\.okCode \? 'okc'/.test(wx), '已提交：隐藏草稿标题、正文、脚注');
// 问164／问556-D（问197 情况 6）：失败只出一行原因＋「重试」小胶囊——原因行（.atx）由 fb2a2a752 起改为显示（灰 28rpx 单行），脚注仍隐藏、卡面（内距／底／阴影）仍去掉
ok(/item\.kind === 'fail' && item\.canRetry \? 'bare'/.test(wx) && /\.acard\.bare\{ ?padding:0; background:none; box-shadow:none;/.test(ss) && /\.acard\.bare \.afoot\{ ?display:none/.test(ss) && /\.acard\.failc \.atx, \.acard\.bare \.atx\{ ?display:block; font-size:28rpx; font-weight:400; line-height:40rpx; color:var\(--ink3\)/.test(ss) && !/\.acard\.bare \.atx[^{]*\{ ?display:none/.test(ss) && /class="rt" wx:if="\{\{item\.kind === 'fail' && item\.canRetry/.test(wx), '失败态：无 AI 卡，只剩「重试」小胶囊（外加一行灰字原因）');
ok(/\.acard\.draftc \.atx\{ ?display:none/.test(ss), '草稿：整屏平表，无 AI 正文气泡');
console.log(bad ? '\n❌ d1720 ' + bad + ' 项不过' : '\n✅ d1720 全部通过'); process.exit(bad ? 1 : 0);
