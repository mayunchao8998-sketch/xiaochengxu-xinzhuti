// -*- coding: utf-8 -*-
// 问1093-13（问910）：「山晋智能体建议」入口去卡改行内——无底、无框、无阴影、无模糊，整行 96 可点，头像 48，范围灰字同行，计数是琥珀字不是胶囊。
// 反证：MUT=1 把旧卡片样式放回去，应变红。 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d7934_q1093_13_aientry_inline.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram') + '/';
let s = fs.readFileSync(R + 'components/ai-entry/index.wxss', 'utf8');
if (process.env.MUT === '1') s = s.replace('.en{ display:flex;align-items:center;height:96rpx;margin:0 0 24rpx;padding:0;box-sizing:border-box;border-radius:0;background:none;box-shadow:none;backdrop-filter:none;', '.en{ display:flex;align-items:center;height:100rpx;margin:0 0 24rpx;padding:0 24rpx;box-sizing:border-box;border-radius:32rpx;background:rgba(255,255,255,.7);box-shadow:var(--sh-glass);backdrop-filter:blur(30px);');
let bad = 0, total = 0;
const ok = (c, m) => { total++; if (!c) bad++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
console.log('【d7934】问1093-13 智能体入口去卡改行内' + (process.env.MUT === '1' ? '（反证）' : ''));
const en = (/\.en\{[^}]*\}/.exec(s) || [''])[0], lite = (/\.en\.lite\{[^}]*\}/.exec(s) || [''])[0];
ok(/height:96rpx/.test(en) && /padding:0;/.test(en) && /border-radius:0/.test(en) && /background:none/.test(en) && /box-shadow:none/.test(en) && /backdrop-filter:none/.test(en), '入口行：高 96、无内距、无圆角、无底、无阴影、无模糊（不再是卡）');
ok(/background:none/.test(lite) && /border:0/.test(lite) && !/#FAF8F4/.test(lite), '实色降级也无底无边框');
ok(/\.ic\{[^}]*width:48rpx;height:48rpx/.test(s), '头像 48');
ok(/\.entry-label\{[^}]*display:flex;align-items:baseline/.test(s) && /\.sc\{[^}]*margin-top:0;margin-left:16rpx/.test(s), '范围灰字与名称同一行');
const cap = (/\.cap\{[^}]*\}/.exec(s) || [''])[0];
ok(/background:none/.test(cap) && /border-radius:0/.test(cap) && /color:var\(--warnfg/.test(cap) && !/var\(--warnbg/.test(cap), '计数是琥珀字，不是胶囊底');
ok(/\.gap\{ flex:0 0 12rpx; \}/.test(s), '空隙不抢宽度（否则范围灰字被挤成一个字）');
const w = fs.readFileSync(R + 'components/ai-entry/index.wxml', 'utf8');
ok(/class="en /.test(w) && /bindtap="tap"/.test(w) && /<view class="nm"><text class="gbr">山晋<\/text>智能体建议<\/view><view class="sc"/.test(w), '整行可点，名称和范围同属 entry-label');
console.log(bad ? '\n❌ d7934 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7934 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
