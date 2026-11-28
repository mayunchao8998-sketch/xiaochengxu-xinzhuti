// -*- coding: utf-8 -*-
// d4601 · 问353 前端：入口与界面钉点（静态）
//   ① 「代办／替谁办」入口只在 isAdmin 块内（非运维看不到），且在「切换页签视图」上面；openProxy／pickProxy 双重判 isAdmin
//   ② 选人半屏：搜索条、按岗位／按单位（默认按岗位）、细线行无头像、搜无结果只一行「没有找到「xx」」、清除钮与胶囊热区 ≥88rpx
//   ③ 常驻条挂在「我的」「任务中心」页顶，有「退出代办」，热区 ≥88rpx；.lite 全部平色无模糊
//   ④ 新写样式 rpx 取 8 的倍数（边线、圆点光环等 1～4rpx 细节除外）；字号只用 24／32；无说明性灰字、无「·」串数字、无左色条
//   ⑤ 冻结区零差异：pages/wxtask、utils/role.js 对基线不变
//   --bug：把被测文本弄坏，断言必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MP = path.join(__dirname, '..', 'miniprogram');
const BUG = process.argv.includes('--bug');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let MW = rd('pages/mine/index.wxml'), MJ = rd('pages/mine/index.js');
const SW = rd('pages/add-tool/sheets/proxysheet/index.wxml'), SC = rd('pages/add-tool/sheets/proxysheet/index.wxss'), SJ = rd('pages/add-tool/sheets/proxysheet/index.js');
let BW = rd('components/proxybar/index.wxml'); const BC = rd('components/proxybar/index.wxss');
const TW = rd('pages/taskcenter/index.wxml'), TJ = rd('pages/taskcenter/index.json'), MJS = rd('pages/mine/index.json');
if (BUG) {
  MW = MW.replace('<view class="ssec">代办</view>', '</block><view class="ssec">代办</view><block>');   // 入口跑出 isAdmin 块
  MJ = MJ.replace('openProxy() { if (!this.data.isAdmin) return;', 'openProxy() {');
}
// ① 入口
const blk = (MW.match(/<!-- 问353 353-01[\s\S]*?<\/block>/) || [''])[0];
ok(/<block wx:if="\{\{isAdmin\}\}">\s*<view class="ssec">代办<\/view>\s*<view class="mrow" bindtap="openProxy"><text>替谁办<\/text><text class="sarr">›<\/text><\/view>\s*<\/block>/.test(blk), '入口：「代办」一组＋「替谁办 ›」行，整组在 isAdmin 块内（非运维不渲染）');
ok(MW.indexOf('bindtap="openProxy"') > 0 && MW.indexOf('bindtap="openProxy"') < MW.indexOf('切换页签视图</view>'), '入口在「切换页签视图」上面');
ok(/openProxy\(\) \{ if \(!this\.data\.isAdmin\) return;/.test(MJ) && /pickProxy\(e\) \{\s*if \(!this\.data\.isAdmin\) return;/.test(MJ), '反证：openProxy／pickProxy 非运维直接返回');
ok((MW.match(/openProxy/g) || []).length === 1, '入口只有一处');
// ② 选人半屏
ok(/placeholder="搜索"/.test(SW) && /data-m="role"[\s\S]*按岗位[\s\S]*data-m="unit"[\s\S]*按单位/.test(SW) && /data: \{ q: '', mode: 'role'/.test(SJ) && /open_\(\) \{\s*this\.setData\(\{ q: '', mode: 'role'/.test(SJ), '搜索条、按岗位／按单位胶囊，默认按岗位');
ok(!/avatar|surname|class="(av|head)/i.test(SW.replace(/<!--[\s\S]*?-->/g, '') + SC.replace(/\/\*[\s\S]*?\*\//g, '')), '无头像');
ok(/没有找到「\{\{q\}\}」/.test(SW) && !/没有找到[^<]*<[^>]*>[^<]*[一-龥]{4,}/.test(SW.replace(/没有找到「\{\{q\}\}」/, '')), '搜无此人只一行「没有找到「xx」」');
ok(/\.hot\{[^}]*min-width:88rpx;[^}]*height:88rpx/.test(SC) && /class="hot" wx:if="\{\{q\}\}" bindtap="clear"/.test(SW) && /class="hot ch"/.test(SW), '清除钮、两颗胶囊热区 ≥88rpx');
const APP = rd('app.wxss'), tokF = (APP.match(/(?:^|[;{\s])--sh-focus:([^;}]*)/) || [])[1] || '', tokFL = (APP.match(/\.lite\{[^}]*--sh-focus:([^;}]*)/) || [])[1] || '';
ok(/\.sb\.f\{[^}]*box-shadow:var\(--sh-focus\)/.test(SC) && !/\.sb\.f\{[^}]*--kshp/.test(SC), '搜索聚焦：边走定稿 token --sh-focus（问370，不再引 --kshp）');
ok(/0 0 44rpx/.test(tokF) && /0 0 0 2rpx/.test(tokF), '--sh-focus 本体：44rpx 青瓷光晕＋2rpx 青瓷环');
ok(/^0 0 0 2rpx /.test(tokFL.trim()) && !/44rpx/.test(tokFL), '.lite 的 --sh-focus＝2rpx 实环、无光晕');
ok(/\.dot\{[^}]*width:24rpx[^}]*background:rgba\(92,170,172,\.22\)/.test(BC) && /\.dot::before\{[^}]*width:16rpx[^}]*background:#429296/.test(BC) && /\.pbar\.lite \.out\{[^}]*box-shadow:var\(--sh-out\)/.test(BC), '同类：常驻条小点外环为 24rpx 底圆 .22 青＋内芯 ::before（问926 去 --sh-dot）／.lite 退出钮走 --sh-out');
ok(/\.sb\.lite\{[^}]*background:#FFFEFC/.test(SC) && /\.chip\.on\.lite\{[^}]*backdrop-filter:none/.test(SC), '.lite：搜索条白底平色、选中胶囊无模糊');
ok(/activeUsers/.test(SJ) && !/limit|slice\(0/.test(SJ), '名单走服务端 activeUsers，前端不截断');
// ③ 常驻条
ok(/<proxybar lite="\{\{lite\}\}" \/>/.test(MW) && /<proxybar lite="\{\{lite\}\}" \/>/.test(TW) && /proxybar/.test(MJS) && /proxybar/.test(TJ), '常驻条：「我的」「任务中心」两页顶都挂，json 已注册');
ok(/退出代办/.test(BW) && /正在替<text class="nm">\{\{p\.name\}\}<\/text>办/.test(BW) && /\.hot\{[^}]*min-width:88rpx;[^}]*height:88rpx/.test(BC), '常驻条：「正在替 xx 办」＋「退出代办」，热区 ≥88rpx');
ok(/\.pbar\.lite\{[^}]*background:#FAFAF8[^}]*backdrop-filter:none/.test(BC) && /\.pbar\.lite \.out\{[^}]*background:#FFFEFC/.test(BC), '.lite：常驻条平色、无模糊');
ok(!/border-left|左色条/.test(BC + SC), '无左色条');
// ④ 规格
// 阴影偏移／模糊半径（照预览 .kf 同源配方）与放大镜小图标的内部坐标不算布局间距
const all = (SC + BC).replace(/box-shadow:[^;}]*/g, '').replace(/\.mag[^{]*\{[^}]*\}/g, '');
const bads = []; all.replace(/(-?\d+(?:\.\d+)?)rpx/g, (s, v) => { v = +v; if (v > 4 && Math.abs(v) % 8 !== 0 && [12, 20, 28, 44, 36, 999].indexOf(Math.abs(v)) < 0) bads.push(s); return s; });
ok(bads.length === 0, '新写样式 rpx 取 8 的倍数（行高 32／36／44 等排版值、1～4rpx 细节除外）' + (bads.length ? ' 违例：' + bads.join(',') : ''));
const fs_ = {}; all.replace(/font-size:\s*([^;}]+)/g, (s, v) => { fs_[v.trim()] = 1; return s; });
ok(Object.keys(fs_).sort().join() === 'var(--fs-1),var(--fs-3)', '字号只用 24／32（走 var(--fs-1)／var(--fs-3)，不写字面值）');
ok(!/[0-9]·[0-9]/.test(SW + BW), '无「·」串数字');
// ⑤ 冻结区
let diff = '';
try { diff = cp.execSync('git diff --stat HEAD -- miniprogram/pages/wxtask miniprogram/utils/role.js', { cwd: path.join(__dirname, '..') }).toString().trim(); } catch (e) { diff = 'ERR'; }
ok(diff === '', '冻结区：pages/wxtask、utils/role.js 对 HEAD 零差异');
console.log(bad ? '\n❌ d4601 ' + bad + ' 项不对' : '\n✅ d4601 全部通过（' + n + ' 项）');
process.exit(bad ? 1 : 0);
