// -*- coding: utf-8 -*-
// d3473 · 问300（用户：撤回键不要了）：输入条的「上一问」键整个拿掉；本演练原为 L341 上一问，现钉「不出现」，并钉其余按键还在。
// 末行「共 N 项，通过 M，失败 K」。反证：把键加回去（字符串替换后重载），对应判据必须变红。
const fs = require('fs'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram', 'pages', 'aiask');
const rd = p => fs.readFileSync(p, 'utf8');
const wxml = rd(path.join(MP, 'index.wxml')), js = rd(path.join(MP, 'index.js')), wxss = rd(path.join(MP, 'index.wxss')), x6 = rd(path.join(MP, 'x1024_l6.js'));
const tplOf = w => w.slice(w.indexOf('<template name="inbar">'), w.indexOf('</template>', w.indexOf('<template name="inbar">')));
const noPrevKey = w => { const t = tplOf(w); return t.length > 100 && !/prevb|prevTap|上一问/.test(t); };
const noPrevCode = (j, x, c) => !/prevTap|prevN\b|_prevSt|prevQs|prevNext/.test(j + x) && !/\.prevb|\.previ/.test(c);
const barKeys = w => { const t = tplOf(w); return /bindtap="plusOpen"/.test(t) && /<textarea[^>]*class="inp"/.test(t) && /class="mic"/.test(t) && /bindtap="send/.test(t); };
ok(noPrevKey(wxml), '1 输入条没有上一问键');
ok(noPrevCode(js, x6, wxss), '2 prevTap、prevN、prevQs、prevNext、样式 .prevb 都不存在');
ok(barKeys(wxml), '3 ＋、输入框、按住说话、发送 还在');
ok(!/prevN/.test(wxml), '4 wxml 不再传 prevN');
// 反证：把键加回去必须变红
const addBack = wxml.replace('<template name="inbar">', '<template name="inbar"><view class="prevb" bindtap="prevTap"></view>');
ok(!noPrevKey(addBack), '5 反证 加回上一问键：第 1 项变红');
ok(!noPrevCode(js + '\nprevTap() {}', x6, wxss), '6 反证 加回 prevTap：第 2 项变红');
ok(!noPrevCode(js, x6, wxss + '\n.prevb{ width:88rpx; }'), '7 反证 加回样式：第 2 项变红');
ok(!barKeys(wxml.replace('bindtap="plusOpen"', 'bindtap="x"')), '8 反证 去掉＋：第 3 项变红');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
