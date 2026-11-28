// -*- coding: utf-8 -*-
// d3606 · 问 AI 首屏智能体 .mk 三层齐全（躯干→胳膊→头，与 components/ai-rig 同序）；胳膊定位沿用 .mk image，转轴 62.8% 56.3%，
//   .hero.mv 时与躯干同动画 mkb，lite 与减少动效的 animation:none 名单带上 .arm。每条带撤修反证。全仓用了躯干图的地方也都得叠胳膊。
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
let n = 0, bad = 0;
function ok(name, good) { n++; console.log((good ? '  ✅ ' : '  ❌ ') + name); if (!good) bad++; }
function red(name, f, src, a, b) { const s2 = src.replace(a, b); n++; const good = s2 !== src && !f(s2); console.log((good ? '  ✅ ' : '  ❌ ') + name + (s2 === src ? '（反证撤不动）' : good ? '' : '（反证未变红）')); if (!good) bad++; }
const w = rd('pages/aiask/index.wxml'), c = rd('pages/aiask/index.wxss');
const layers = s => { const i = s.indexOf('<view class="mk">'); if (i < 0) return []; const j = s.indexOf('</view>', i); return (s.slice(i, j).match(/<image class="(\w+)" src="([^"]+)"/g) || []).map(x => /class="(\w+)" src="([^"]+)"/.exec(x).slice(1).join(':')); };
const order = s => layers(s).join('|') === 'tor:/pages/aiask/rig/ai-torso.png|arm:/pages/aiask/rig/ai-arm.png|hd:/pages/aiask/rig/ai-head.png';
ok('aiask 首屏 .mk 三层齐全，顺序躯干→胳膊→头', order(w));
red('  撤修：删掉胳膊层 → 变红', order, w, '<image class="arm" src="/pages/aiask/rig/ai-arm.png" mode="aspectFit"></image>', '');
red('  撤修：胳膊挪到头后面 → 变红', order, w, '<image class="arm" src="/pages/aiask/rig/ai-arm.png" mode="aspectFit"></image><image class="hd" src="/pages/aiask/rig/ai-head.png" mode="aspectFit"></image>', '<image class="hd" src="/pages/aiask/rig/ai-head.png" mode="aspectFit"></image><image class="arm" src="/pages/aiask/rig/ai-arm.png" mode="aspectFit"></image>');
const rig = rd('components/ai-rig/index.wxml'); ok('与 components/ai-rig 同序（躯干、胳膊、头）', rig.indexOf('ai-torso') < rig.indexOf('ai-arm') && rig.indexOf('ai-arm') < rig.indexOf('ai-head.png'));
const origin = s => /\.mk \.arm\{[^}]*transform-origin:62\.8% 56\.3%/.test(s);
ok('胳膊转轴 62.8% 56.3%（照 ai-rig）', origin(c)); red('  撤修：去掉转轴 → 变红', origin, c, '.mk .arm{ transform-origin:62.8% 56.3%; }', '');
const mv = s => /\.hero\.mv \.tor, \.hero\.mv \.arm\{ animation:mkb 3s ease-in-out infinite; \}/.test(s);
ok('.hero.mv 时胳膊与躯干同用 mkb 动画', mv(c)); red('  撤修：胳膊不动 → 变红', mv, c, '.hero.mv .tor, .hero.mv .arm{', '.hero.mv .tor{');
const lite = s => /\.page\.v8\.lite \.hero\.mv \.arm/.test(s);
ok('lite 的 animation:none 名单有 .arm', lite(c)); red('  撤修：lite 名单去掉 .arm → 变红', lite, c, '.page.v8.lite .hero.mv .arm, ', '');
const rm = s => /\.hero\.mv \.tor, \.hero\.mv \.arm, \.hero\.mv \.hd, \.hero\.mv \.aura/.test(s);
ok('减少动效的 animation:none 名单有 .arm', rm(c)); red('  撤修：减少动效名单去掉 .arm → 变红', rm, c, '.hero.mv .arm, .hero.mv .hd, .hero.mv .aura', '.hero.mv .hd, .hero.mv .aura');
// 2026-11-08 问700 现行首屏重钉：旧 .w7rig 已整块去掉（小人回到 .horb 里的 .hero，.hero 带 sm／mv 类），原四组 .w7rig 断言改为「它不存在」＋新结构对应元素的断言（项数不减，判据不放宽）。
const noW7 = s => !/w7rig/.test(s);
ok('.w7rig 已不存在于 wxss（胳膊动画、转轴只走 .hero.mv／全局 .mk 两处）', noW7(c)); red('  撤修：wxss 里又冒出 .w7rig → 变红', noW7, c, '.mk{ position:relative;', '.w7rig.mv .mk .arm{ animation:mkb 3s; }\n.mk{ position:relative;');
ok('.w7rig 已不存在于 wxml', noW7(w)); red('  撤修：wxml 里又冒出 .w7rig → 变红', noW7, w, '<view class="mk">', '<view class="w7rig"><view class="mk">');
const lite7 = s => /\.page\.v8\.lite \.hero\.mv \.mk, \.page\.v8\.lite \.hero\.mv \.tor, \.page\.v8\.lite \.hero\.mv \.arm, \.page\.v8\.lite \.hero\.mv \.hd\{ animation:none; \}/.test(s);
ok('新结构：lite 的 animation:none 名单覆盖 .hero.mv 下的 .mk／.tor／.arm／.hd 四层', lite7(c)); red('  撤修：lite 名单去掉 .mk → 变红', lite7, c, '.page.v8.lite .hero.mv .mk, ', '');
const rm7 = s => /@media \(prefers-reduced-motion[^{]*\{[^@]*\.hero\.mv \.mk, \.hero\.mv \.tor, \.hero\.mv \.arm, \.hero\.mv \.hd,/.test(s);
ok('新结构：减少动效的 animation:none 名单覆盖 .hero.mv 下的 .mk／.tor／.arm／.hd 四层', rm7(c)); red('  撤修：减少动效名单去掉 .mk → 变红', rm7, c, '.hero.mv .mk, .hero.mv .tor, .hero.mv .arm, .hero.mv .hd, .hero.mv .aura', '.hero.mv .tor, .hero.mv .arm, .hero.mv .hd, .hero.mv .aura');
const gate7 = s => /<view class="hero \{\{small \? 'sm' : ''\}\} \{\{live \? 'mv' : ''\}\}"><view class="gico"><view class="mk">/.test(s);
ok('新结构：.hero 的 mv 类随 live（页面隐藏即停），小人 .mk 在 .gico 里', gate7(w)); red('  撤修：.hero 常动 → 变红', gate7, w, "{{live ? 'mv' : ''}}\"><view class=\"gico\">", "mv\"><view class=\"gico\">");
ok('.mk image 的尺寸与 hero.sm 小尺寸规则沿用（胳膊走同一选择器）', /\.mk image\{ position:absolute; left:0; top:0; width:150rpx; height:200rpx/.test(c) && /\.hero\.sm \.mk image\{ width:112rpx; height:150rpx; \}/.test(c));
// 全仓：用了躯干图的 wxml／js 必须同时叠胳膊（闻喜库不碰、不在名单）
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const uses = walk(R).filter(f => /\.(wxml|js|wxss|json)$/.test(f)).filter(f => fs.readFileSync(f, 'utf8').indexOf('ai-torso.png') >= 0);
const miss = uses.filter(f => fs.readFileSync(f, 'utf8').indexOf('ai-arm.png') < 0).map(f => path.relative(R, f));
ok('全仓用了 ai-torso.png 的 ' + uses.length + ' 处都叠了 ai-arm.png（缺：' + (miss.join('、') || '无') + '）', uses.length >= 2 && miss.length === 0);
ok('闻喜库 pages/wxtask 没碰', !/ai-rig/.test(walk(path.join(R, 'pages/wxtask')).map(f => fs.readFileSync(f, 'utf8')).join('')));
console.log('共 ' + n + ' 项，失败 ' + bad); process.exit(bad ? 1 : 0);
