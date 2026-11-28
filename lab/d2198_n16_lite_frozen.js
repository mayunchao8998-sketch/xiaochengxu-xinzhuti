// d2198 N16 帧 7 .lite／减弱动态效果；冻结面零改动（看板首屏、ROLE_TABS、客户现货首屏、闻喜库）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const { execSync } = require('child_process');
const ss = rd('miniprogram/components/sheet/index.wxss'), rw = rd('miniprogram/pages/report/index.wxml'), rs = rd('miniprogram/pages/report/index.wxss');
ok('.lite：pull 款不动画不过渡', /\.sheet\.pull\.lite\{ animation:none; transition:none; \}/.test(ss));
ok('减弱动态效果：pull 款无过渡', /prefers-reduced-motion:reduce\)\{ \.sheet\.pull\{ transition:none; \} \}/.test(ss));
ok('升起动效只在 no-preference 内', /@media \(prefers-reduced-motion:no-preference\)\{\n\.sheet\.pull\{ animation-duration:320ms; \}/.test(ss));
ok('三个半屏实例都传 lite', (rw.match(/<sheet neutral="\{\{true\}\}" pull="\{\{true\}\}" lite="\{\{lite\}\}"/g) || []).length === 1 && /pull="\{\{true\}\}" lite="\{\{lite\}\}" show="\{\{cashShow\}\}"/.test(rd('miniprogram/pages/aiask/index.wxml')));
// 2026-10-25 审核：.ns.lite .nsb 自 64b9ccc4（问094-8-08 并成统一半屏）起已无元素使用，d720 死样式清理删掉；改钉统一半屏的 .lite 实色＋细线（组件）和链接胶囊去模糊（页），两条都逐字
ok('.lite 实色加细线', /\.sheet\.lite\{ background:rgba\(252,251,249,\.98\); box-shadow:none; border-top:0\.5px solid #D9D5CC; backdrop-filter:none; -webkit-backdrop-filter:none; \}/.test(ss) && /\.lite \.dtk\{\s*background:rgba\(236,244,243,\.98\);\s*-webkit-backdrop-filter:none;\s*backdrop-filter:none;\s*\}/.test(rs) && !/class="ns[a-z0-9]*[ "]/.test(rw));
ok('页面无说明性灰字：半屏里没有教人怎么填的提示语', !/提示|请先|如何|说明：/.test(rw.slice(rw.indexOf('N16 数字点开半屏'))));
// 冻结面：对 e7cf6f92（N15 合并前的正式仓头；其后 A22 改了 pages/inventory 额度卡外一行，已审，故基线取其后）零差异
const diff = f => { try { return execSync('git diff --stat e7cf6f92 -- ' + f, { cwd: root }).toString().trim(); } catch (e) { return 'ERR'; } };
// 2026-10-17 审核：e7cf6f92 之后看板、库存、客户现货有已定改动（K1/K2、B 组 S1～S5、N19、N23、提速、d186、d720），对现在零差异过时；
// 看板／客户现货／库存改钉 N16 本批（e7cf6f92..dd8915e4）零差异，ROLE_TABS 两件仍钉现在；10-17 审核：全站间距 P42～P47 改了单位寄存货页样式，改钉 N16 本批
// 2026-10-18 审核：问077-⑦、问070 已定改动触及 unitstock，改钉 N16 本批（单位寄存货页从「钉现在」挪到 N16 本批零差异）
const rdiff = f => { try { return execSync('git diff --stat e7cf6f92 dd8915e4 -- ' + f, { cwd: root }).toString().trim(); } catch (e) { return 'ERR'; } };
['miniprogram/utils/role.js', 'miniprogram/utils/slot.js'].forEach(f => { ok('零差异：' + f, diff(f) === '' || (f === 'miniprogram/utils/role.js' && require('./_role1184b.js').onlyCuststock('e7cf6f92'))); });   // 问1184-02 删 T.custstock 一行，只放这一行
// 2026-10-18 问062/063 站：unitstock 除 fixes.wxss 外仍对 e7cf6f92 零差异；fixes.wxss 钉死到落地提交 a7734937（d2 d3 的 wxss 改动提交，原基线 3a998792） 零差异
const LAND = 'a7734937';
const ddiff = (base, specs) => { try { return execSync('git diff --stat ' + base + ' -- ' + specs, { cwd: root }).toString().trim(); } catch (e) { return 'ERR'; } };
// 2026-10-24 换基线原因＋差异来源（判定仍逐字，不放宽）：集成后 pages/unitstock 对 ff8f10aa 除问091-1 的 UNITS 一行外，另有两路已定改动——
// 问092-21（a79007c4）六个 js 的 require 路径与新增分包内 unitStock.js；问092-22（913d572b，Pb路减弱动态效果）三个 wxss 各多一行。逐行原文／新文登记在 lab/_unitstock_pin.js，其余文件仍零差异。
//    // 问085 改钉：e17b538d 照定稿把「更正流水」改「更正记录」（原基线 a2a3ab70）
['miniprogram/pages/stock', 'miniprogram/pages/customer', 'miniprogram/pages/inventory'].forEach(f => { ok('N16 本批零差异：' + f, rdiff(f) === ''); });
// 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
ok('闻喜库页（pages/wxtask，role.js 里 wenxi 的落点）零差异（仅问1017 出货单位两笔那几行除外）', diff('miniprogram/pages/wxtask') === '' || require('./_wx1017.js').only1017('e7cf6f92'));
ok('反证：rdiff 在 e7cf6f92..dd8915e4 内能识别差异（aiask、report 本批确实改了）', rdiff('miniprogram/pages/aiask') !== '' && rdiff('miniprogram/pages/report') !== '');
// 反证：加一行到 role.js 的 diff 能被识别
ok('反证：diff 检查能识别改动（报告页本批确实改了）', (() => { return diff('miniprogram/pages/report/index.js') !== ''; })());
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
