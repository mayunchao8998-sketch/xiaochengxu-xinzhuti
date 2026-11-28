// d5445 · 2026-11-01 问395 G4：①选人组内按名单原序 ②计划详情主钮「批准」③sheet-x 热区 88 ④plan 页热区 88 / lever 88
// 反证：D5445_UNDO=1 把被测文本还原成旧值，本演练必须红。
const path = require('path'), fs = require('fs');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
const U = !!process.env.D5445_UNDO;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d5445】G4 热区与次序' + (U ? '  [撤修]' : ''));
let px = rd('utils/proxy.js');
if (U) px = px.replace(/\.sort\(\(a, b\) => a\.r - b\.r \|\| a\.i - b\.i\)/, '.sort((a, b) => a.it.name.localeCompare(b.it.name))');
ok(/a\.r - b\.r \|\| a\.i - b\.i/.test(px), '1 单位模式组内按岗位次序再按原序稳定排');
ok(!/localeCompare/.test(px.split('function group')[1] || ''), '2 group 内不再按姓名排序');
let dj = rd('pages/detail/index.js');
if (U) dj = dj.replace("label: '批准'", "label: '通过'");
ok(/label: '批准'/.test(dj), '3 计划详情主钮写「批准」（定稿 162-01a-1）');
let sx = rd('components/sheet/index.wxss');
if (U) sx = sx.replace(/width:88rpx !important; height:88rpx/, 'width:60rpx !important; height:60rpx');
const m = (sx.match(/\.sheet-x\{ width:[^}]*\}/) || [''])[0];
ok(/width:\s*88rpx/.test(m) && /height:\s*88rpx/.test(m), '4 sheet-x 元素盒 88×88：' + m.slice(0, 60));
let aw = rd('app.wxss');
if (U) aw = aw.replace(/(\.lever \.lv\{[^}]*?)margin:-4rpx 0;/, '$1');
// lever：外观高 80 不变，选项本体靠透明负外边距撑到 88（80 + 2×4）
ok(/\.lever\s*\{[^}]*height:\s*80rpx/.test(aw) && /\.lever \.lv\{[^}]*margin:\s*-4rpx 0/.test(aw), '5 lever 选项本体 88rpx（外观 80 + 负外边距 4×2）');
let pw = rd('pages/plan/index.wxss');
if (U) pw = pw.replace(/input\.pfixw\{[^}]*\}/, '');
ok(/input\.pfixw\{[^}]*height:\s*88rpx[^}]*margin:\s*-13\.6rpx 0/.test(pw) && /\.vc-v \.cbin:not\(\.cbprov\)\{[^}]*height:\s*88rpx[^}]*margin:\s*-18\.4rpx 0/.test(pw) && /\.numin\{[^}]*height:\s*88rpx[^}]*margin:\s*-20rpx 0/.test(pw), '6 plan 页 pfixw／cbin／numin 本体 88rpx，负外边距抵回原版面');
console.log(bad ? '\n❌ d5445 红 ' + bad : '\n✅ d5445 全绿');
process.exit(bad ? 1 : 0);
