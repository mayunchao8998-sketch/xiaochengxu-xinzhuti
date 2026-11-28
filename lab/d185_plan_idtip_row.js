// d185 · 2026-09-23 返修（设计普查 1.13 查出，审核定）：计划页车辆卡「证件号」那一行
// .cbg 是 flex 横排，「按规定需经司机本人同意后填写」和报错原来在里面，把证件号输入框挤窄。现在两者移出 .cbg 各占一行。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram', 'pages', 'plan');
const wxml = fs.readFileSync(path.join(MP, 'index.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const wxss = fs.readFileSync(path.join(MP, 'index.wxss'), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

console.log('\n【d185】证件号行不被提示挤窄');
// 2026-09-23 待办 1.13 F1：车辆卡换成卡包车卡式后没有 .cbg 横排了——证件号在自己那一格 .vc-f > .vc-v 里，
// 同意提示和报错紧跟在这一格后面、不在输入框的框里（原修的「提示把证件号框挤窄」这件事照样钉住）
const i = wxml.indexOf('data-f="driverIdNo"');
const box = wxml.lastIndexOf('<view class="vc-v', i);
const cell = wxml.lastIndexOf('<view class="vc-f">', i);
const endCell = wxml.indexOf('</view></view>', i);
ok(i > 0 && box > cell && cell > 0 && endCell > i, '证件号输入框在自己那一格（.vc-f > .vc-v）里');
ok(wxml.slice(box, endCell).indexOf('idtip') < 0 && wxml.slice(box, endCell).indexOf('cberr') < 0, '这一格里只有输入框：同意提示、报错不在框里');
const after = wxml.slice(endCell, endCell + 300);
// 问267-18 定稿图去掉同意提示这行：证件号这一格后不再有 idtip（提示行没有了，更不会挤窄输入框）；报错仍单独一行
ok(after.indexOf('idtip') < 0, '证件号这一格后不再有同意提示（问267-18 定稿去掉）');
ok(/class="idtip"/.test(after.rg('<view class="cberr"', '<view class="idtip">x</view><view class="cberr"')), '撤修反证：加回 idtip 则判据转红');
ok(/class="cberr"/.test(after), '报错也在下面单独一行');
ok(!/\.idtip\{[^}]*128rpx/.test(wxss), '.idtip 不带横排里的左缩进');

console.log(bad ? '\n❌ d185 有 ' + bad + ' 处不对' : '\n✅ d185 全过');
process.exit(bad ? 1 : 0);
