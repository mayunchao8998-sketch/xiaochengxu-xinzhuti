// d5446 · 2026-11-01 问395 G4 续做：①pick-list 正文 30rpx（令牌 --fs-pick 只给 pick-list）②货源行 ownpick 热区 88
//   ③profit 「在库全部」与输入框留 16 ④寄存货详情底栏标题／申请人上下两行不再被省略
// 反证：D5446_UNDO=1 还原被测文本，本演练必须红。
const path = require('path'), fs = require('fs');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
const U = !!process.env.D5446_UNDO;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d5446】G4 续做' + (U ? '  [撤修]' : ''));
let app = rd('app.wxss'), pk = rd('pages/aiask/components/pick-list/index.wxss');
if (U) pk = pk.replace(/--fs-pick/g, '--fs-3');
ok(/--fs-pick:\s*30rpx/.test(app), '1 令牌 --fs-pick 为 30rpx');
ok(/\.pk-t\s*\{[^}]*var\(--fs-pick\)/.test(pk) && /\.pk-lead\s*\{[^}]*var\(--fs-pick\)/.test(pk) && /\.pk-g\s*\{[^}]*var\(--fs-pick\)/.test(pk), '2 pick-list 正文／引导句／后缀用 --fs-pick');
const others = []; (function walk(d) { fs.readdirSync(path.join(MP, d), { withFileTypes: true }).forEach(e => { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else if (/\.wxss$/.test(e.name) && !/pick-list/.test(p) && /--fs-pick/.test(rd(p))) others.push(p); }); })('.');
ok(others.length === 0 || (others.length === 1 && others[0] === './app.wxss'), '3 令牌只用于 pick-list（其他 wxss 不引用）：' + others.join(','));
let pw = rd('pages/plan/index.wxss'), px = rd('pages/plan/index.wxml');
if (U) px += '<view bindtap="ownerOpen"></view>';   // 撤修：把货主行加回来
ok(!/ownerOpen/.test(px), '4 提计划页货主行（原「自营 ›」ownpick 热区）已按问1184-04／1300-12 撤去：wxml 不再有 ownerOpen（热区断言随功能退役，改钉不得回潮）');
let pf = rd('pages/profit/index.wxss');
if (U) pf = pf.replace('margin-left:16rpx;', '');
ok(/\.ftag\{[^}]*margin-left:\s*16rpx/.test(pf), '5 profit「在库全部」与输入框留 16rpx');
console.log(bad ? '\n❌ d5446 红 ' + bad : '\n✅ d5446 全绿');
process.exit(bad ? 1 : 0);
