// d1333 · P009/P112 审批页（Pd 路 10-10）
// P009（规格 06 §1#9）：已处理三类卡结果字都带 ✓/✕ 图标位——单据申请这一类原来 <text class="st"> 无 ok/no 类，图标不出；
//   颜色档只读服务端 st（STV.tone：green→ok，red→no），不自己判状态
// P112（定稿 审批-改为客户-所属单位）：所属单位白字段卡里 picker 撑满、值左 › 右，已选加粗
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(process.env.PD_ROOT || path.resolve(__dirname, '..'));
const R = f => fs.readFileSync(path.join(ROOT, 'miniprogram', f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };
const W = R('pages/approve/index.wxml'), S = R('pages/approve/index.wxss'), J = R('pages/approve/index.js');
const sts = W.match(/<text class="st[^"]*">\{\{item\.statusText\}\}<\/text>/g) || [];
ok(sts.length === 3 && sts.every(x => /class="st \{\{/.test(x)), '已处理三类卡的结果字都挂 ok/no 类（' + sts.length + ' 处）');
// 2026-11-14 问1081-26：对应预览 P009（06 审批页 §1#9 已处理结果带 ✓/✕ 图标位）、P112（审批：改为客户·所属单位），现行落地形态按问807 裁定②（全站小图标改集中遮罩图标，icons.wxss 的 --zk／--zx）、问1044／问1024d（审批页按钮统一中性液态玻璃胶囊，用户「1044通过」）。
//   原断言写的是文字 content:'✓ '／'✕ '、确定钮灰绿渐变 --v2-btn，已被上述定稿取代；下面改成现行定稿的精确形态，且反证旧写法不得回来。只更严：多钉图标尺寸、遮罩变量、玻璃底与高度。
const IC = (cls, v) => new RegExp('\\.v2 \\.st\\.' + cls + "::before\\{content:'';margin-right:8rpx;display:inline-block;width:1em;height:1em;background:currentColor;-webkit-mask:var\\(--" + v + '\\);\\}');
ok(IC('ok', 'zk').test(S) && IC('no', 'zx').test(S) && !/::before\{ ?content:'[✓✕] '/.test(S), '✓/✕ 图标位样式在（P009：遮罩图标 --zk／--zx，1em 方块、随字色，右空 8rpx；旧文字 content 不得回来）');
// 行为：抠 stK 那一行跑 —— 批准（green）→ ok，驳回（red）→ no，待审（amber）/无 st → 空
const STV = require(path.join(ROOT, 'miniprogram/utils/stview.js'));
const m = J.match(/stK: (\{ green: 'ok', red: 'no' \}\[STV\.tone\(r\.st\)\] \|\| '')/);
const f = m ? new Function('STV', 'r', 'return ' + m[1]) : null;
ok(!!f && f(STV, { st: { code: 'approved' } }) === 'ok' && f(STV, { st: { code: 'rejected' } }) === 'no' && f(STV, { st: { code: 'pending_approval' } }) === '' && f(STV, {}) === '', 'stK：批准 ok／驳回 no／待审与无 st 不挂');
ok(/<picker class="rs-pk"[^>]*bindchange="onRsUnit">\s*<view class="rs-v \{\{rsUnit \? 'on' : ''\}\}"><text class="rs-vt">\{\{rsUnit \|\| '请选择'\}\}<\/text><text class="rs-arr"><text class="zf"><\/text><\/text><\/view>/.test(W) && !/<text class="rs-arr">›/.test(W), '所属单位（P112）：值与箭头分开（箭头改集中遮罩图标 zf，不再写字符 ›），已选挂 on');
ok(/\.rs-pk\{[^}]*flex:1/.test(S) && /\.rs-v\.on \.rs-vt\{[^}]*font-weight:600/.test(S), 'picker 撑满、已选加粗');
// P112 白字段卡保持；确定钮按问1044／问1024d 改中性液态玻璃胶囊：底 --g1、字 --cel-ink（青底字一律深灰，问1061-02）、高 88rpx（热区），不再是灰绿渐变 --v2-btn
ok(/\.v2 \.rs-row\{[^}]*rgba\(255,255,255,\.88\)/.test(S) && /\.rs-ok,[^{]*\.v2 \.rs-ok[^{]*\{background:var\(--g1\);color:var\(--cel-ink\);[^}]*height:88rpx;line-height:88rpx;/.test(S) && !/\.v2 \.rs-ok\{[^}]*--v2-btn/.test(S), '白字段卡、确定钮中性玻璃胶囊（--g1、字 --cel-ink、高 88rpx；P112 原灰绿渐变已被问1044 取代）');
console.log(bad ? `❌ d1333 ${bad} 项不过` : '✅ d1333 全过'); process.exit(bad ? 1 : 0);
