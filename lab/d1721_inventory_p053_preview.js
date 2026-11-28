// d1721 · P053 inventory 照 23-inventory 定稿（E13d wp7）：额度卡只两格，已预付／已用／存货占用卡外一行，无进度条，「库房」小节标签，库房头右列叠放
const fs = require('fs'), path = require('path');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const D = path.join(__dirname, '..', 'miniprogram', 'pages', 'inventory');
const wx = fs.readFileSync(path.join(D, 'index.wxml'), 'utf8'), ss = fs.readFileSync(path.join(D, 'index.wxss'), 'utf8');
const cardEnd = wx.indexOf('</view>\n      <!-- P053'), cardBlk = wx.slice(wx.indexOf('<view class="cap '), cardEnd);
ok(cardBlk.includes('capl') && cardBlk.includes('已使用') && !/cgrid|barin|class="bar"/.test(cardBlk), '额度卡内只有 可用额度｜已使用');
// 问808：已预付、已用并入卡内「可用额度」「已使用」，额度只留一处——卡外一行数格现只留 存货占用（万元）／直发未回款（万元）；已预付／已用不得在卡外重复出现
const cgOut = (wx.match(/<view class="cgrid cgout">[\s\S]*?<\/view>\s*<\/view>/) || [''])[0];
ok(/class="cgrid cgout"[\s\S]*存货占用（万元）[\s\S]*直发未回款（万元）/.test(wx) && !/已预付|已用/.test(cgOut) && /cgk">存货占用（万元）<\/text><text class="cgv">/.test(cgOut), '存货占用／直发未回款在卡外一行数格（已预付／已用已并入卡内，不在卡外重复）');
ok(!/barin|class="bar"/.test(wx) && !/\.barin/.test(ss), '无额度进度条（定稿无，09-19 旧预览之后无更晚出处）');
ok(/class="hlabel"[^>]*>库房</.test(wx), '「库房」小节标签');
// 库房头现行：右列 .hr 竖排＝上「在库（吨）｜货值（元）」数格（标签在上、值在下），下「展开／收起」
ok(/<view class="hr">\s*<view class="hcells"><view class="hcell"><text class="hck">在库（吨）<\/text><text class="hcv">[\s\S]*?<text class="hck">货值（元）<\/text><text class="hcv">[\s\S]*?<\/view><\/view>\s*<text class="hc">/.test(wx) && /\.hr \{[^}]*flex-direction: ?column/.test(ss) && /\.hcell\{[^}]*flex-direction:column/.test(ss), '库房头：吨数在上，金额＋展开在下');
// 深块仍靠左；K 路 2 起改 grid 两列折行，justify-content:flex-start 与 padding:0 仍在
ok(/\.hgrid\{ display:grid; grid-template-columns:1fr 1fr;[^}]*justify-content:flex-start;[^}]*padding:0;/.test(ss), '深块靠左（E13c）仍在');
console.log(bad ? '\n❌ d1721 ' + bad + ' 项不过' : '\n✅ d1721 全部通过'); process.exit(bad ? 1 : 0);
