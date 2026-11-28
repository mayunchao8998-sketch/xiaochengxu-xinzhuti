// 问570：问AI 回答卡右上「已改正」与「直查」同时出现不许叠——收进同一横排容器依次排开（间距 8rpx，高 40rpx）。
// 反证：D5931_MUT=abs（角标又各自 absolute）/ hide（隐藏其一）/ nopos（容器又 absolute 压住正文）都必须红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const MUT = process.env.D5931_MUT || '';
let W = fs.readFileSync(path.join(R, 'index.wxml'), 'utf8'), S = fs.readFileSync(path.join(R, 'index.wxss'), 'utf8');
if (MUT === 'abs') S = S.replace('.cdtag{ height:40rpx;', '.cdtag{ position:absolute; right:24rpx; top:24rpx; height:40rpx;');
if (MUT === 'hide') W = W.replace('<view class="cdtag" wx:if="{{item.direct}}">', '<view class="cdtag" wx:if="{{item.direct && !item.fixed}}">');
if (MUT === 'nopos') S = S.replace('.atags{ display:flex;', '.atags{ position:absolute; top:16rpx; right:24rpx; display:flex;');
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('ok   ' + m); };
const box = (W.match(/<view class="atags"[^>]*>([\s\S]*?)<\/view><\/view>/) || [])[1] || '';
ok(/class="fxb" wx:if="\{\{item\.fixed\}\}"/.test(box) && /class="cdtag" wx:if="\{\{item\.direct\}\}"/.test(box), '1 两个角标同在 .atags 容器内、各自按自己的条件显示（不互斥）');
ok((W.match(/class="cdtag"/g) || []).length === 1 && (W.match(/class="fxb"/g) || []).length === 1, '2 页面里各只有一处，没有容器外的游离角标');
const rule = c => (S.match(new RegExp('\\n' + c.replace('.', '\\.') + '\\{([^}]*)\\}')) || [])[1] || '';
ok(/display:flex/.test(rule('.atags')) && /flex-direction:row/.test(rule('.atags')) && /gap:8rpx/.test(rule('.atags')) && /justify-content:flex-end/.test(rule('.atags')), '3 容器横排靠右、间距 8rpx');
ok(!/position:absolute/.test(rule('.fxb')) && !/position:absolute/.test(rule('.cdtag')), '4 .fxb／.cdtag 自身不再 absolute');
ok(/height:40rpx/.test(rule('.fxb')) && /height:40rpx/.test(rule('.cdtag')), '5 两个角标高度仍 40rpx');
ok(!/position:absolute/.test(rule('.atags')), '6 容器在文档流里（不 absolute），不压住回答第一行');
process.exit(fail ? 1 : 0);
