// -*- coding: utf-8 -*-
// d7942 · 问1093-27（问918 通过预览）我的页头部：单层液态玻璃卡面。MUT=1 撤修必红。
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
let X = R('pages/mine/index.wxml'), W = R('pages/mine/index.wxss');
if (process.env.MUT === '1') {   // 撤修：换回改前的纯文字头
  X = X.replace('<text class="mh-name">{{name}}</text>', '<view class="mh-nm"><text class="mh-name">{{name}}</text></view>').replace('<view class="mh-top">', '<view class="mh-l">');
  X = X.replace('<text class="mh-rn">{{roleName}}</text>', '<text class="mh-role">{{roleName}}</text>');
  W = W.replace('border-radius:48rpx;', '').replace('font-size:var(--fs-num-l);', 'font-size:var(--fs-4);');
}
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rule = sel => { const i = W.indexOf('\n' + sel + '{'); if (i < 0) return ''; return W.slice(i, W.indexOf('}', i) + 1); };
const card = X.slice(X.indexOf('class="mh-card"'), X.indexOf('class="mh-ar"'));
ok(/<view class="mh-top">[\s\S]*mh-pv[\s\S]*<\/view>\s*<text class="mh-name">\{\{name\}\}<\/text>\s*<view class="mh-sub">/.test(card), '卡面三层：顶行（单位＋预览中胶囊）／姓名／底行（岗位、手机号、›）');
ok(/class="mh-card" bindtap="goProfile"/.test(X), '整卡点进账号资料');
ok(!/账号资料/.test(card.replace(/<!--[\s\S]*?-->/g, '')), '卡面不再写「账号资料」字样，只留 ›');
// 问1258-02（11-21 预览「左对齐」通过）：右端由 › 改为右上两枚圆形玻璃钮（铃＋齿轮），整卡仍点进资料；断言随之改为更严的新口径
ok(/class="mh-rb"[\s\S]*catchtap="openNotice"[\s\S]*catchtap="openSettings"/.test(card) && !/mh-go/.test(card), '右上只留通知铃＋设置齿轮两钮');
ok(/font-size:var\(--fs-num-l\)/.test(rule('.mh-name')) && /--fs-num-l:64rpx/.test(R('app.wxss')), '姓名大字走 --fs-num-l 令牌且令牌值 64rpx（问1093-04 退回七）');
const c = rule('.mh-card');
ok(/border-radius:48rpx/.test(c) && /backdrop-filter:blur/.test(c) && /box-shadow:var\(--sh-glass\)/.test(c), '单层玻璃卡面：圆角 48、模糊、内侧玻璃高光（问1258-05 真液态）');
ok(!/(teal|#2f6b5e|#4292|rgba\(\s*(66|92|25)\s*,\s*1[4-9]\d)/i.test(c + rule('.mh-pv')), '卡面不用青瓷色块');
ok(/min-height:88rpx/.test(rule('.mh-go')), '› 热区 ≥ 88rpx');
ok(!/class="mh-card"[^>]*>\s*<view class="mh-card"/.test(X), '卡里不再套卡');
// 问1093-27 退回一：岗位名（如「物采」）在卡里是纯文字，不带胶囊底（预览 问918/01、02 无胶囊；只有「预览中」是胶囊）
const rn = rule('.mh-rn');
ok(/<text class="mh-rn">\{\{roleName\}\}<\/text>/.test(card) && !/<text class="mh-role">\{\{roleName\}\}/.test(card), '岗位名用纯文字类 mh-rn，不再用胶囊类 mh-role');
ok(rn !== '' && !/background|box-shadow|border-radius|padding/.test(rn), '.mh-rn 无背景、无阴影、无圆角、无内距＝无胶囊底');
console.log(bad ? '❌ 红 ' + bad + '/' + n : '✅ 全绿 ' + n + '/' + n); process.exit(bad ? 1 : 0);
