// -*- coding: utf-8 -*-
// 问1093-19（问802）：指导价页判断半屏的「问 AI」入口做成中性液态玻璃胶囊（不是裸文字；半屏不加底色；热区 96；.lite 降级有）。
// 反证：MUT=1 换回旧裸文字样式，应变红。 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d7937_q1093_19_bdsub_glass.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram') + '/';
let s = fs.readFileSync(R + 'pages/prices/index.wxss', 'utf8');
if (process.env.MUT === '1') s = s.replace(/\.bd-sub\{[^}]*\}/, '.bd-sub{height:96rpx;display:inline-flex;align-items:center;font-size:var(--fs-3);font-weight:600;margin-top:16rpx;color:var(--cel-11);}');
let bad = 0, total = 0;
const ok = (c, m) => { total++; if (!c) bad++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
console.log('【d7937】问1093-19 指导价半屏问 AI 液态玻璃' + (process.env.MUT === '1' ? '（反证）' : ''));
const b = (/\.bd-sub\{[^}]*\}/.exec(s) || [''])[0], l = (/\.lite \.bd-sub\{[^}]*\}/.exec(s) || [''])[0];
ok(/border-radius:999rpx/.test(b) && /height:96rpx/.test(b), '胶囊、热区 96');
ok(/backdrop-filter:blur\(/.test(b) && /-webkit-backdrop-filter:blur\(/.test(b) && /rgba\(255,255,255,/.test(b), '玻璃：白半透明底＋模糊');
ok(/var\(--sh-glass\)/.test(b), '玻璃高光描边 --sh-glass');
ok(!/var\(--cel-/.test(b.replace(/color:var\(--cel-11\)/, '')) && !/var\(--cel-11\)/.test(b) && !/rgba\((?!255,255,255)\d+,/.test(b.replace(/var\([^)]*\)/g, '')), '中性：不加青／品牌底色（半屏不染色）');
ok(/background:#F6F6F4/.test(l) && /backdrop-filter:none/.test(l), '.lite 降级：实色、无模糊');
const w = fs.readFileSync(R + 'pages/prices/index.wxml', 'utf8');
ok(/<view class="bd-sub" bindtap="askBd">/.test(w), '入口节点与点击保持不变');
console.log(bad ? '\n❌ d7937 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7937 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
