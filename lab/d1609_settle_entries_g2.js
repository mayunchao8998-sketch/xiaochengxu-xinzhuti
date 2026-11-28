// 2026-10-26 问133：入库并进「导入建龙发货表」，入口行 4 变 3；断言改按新结构逐行钉去向和岗位条件（导入行一律 inUrl→/pages/import/index、仅 isPurchase；发票对账仅 isPurchase 开弹层；销项仅 isSales 开弹层），并新增「容器内外不得再出现 add-tool 入库入口」，判定只严不松。
// d1609 · E5d P010：结算页入口行照定稿 07 帧 3「四个入口共用一块 G2 容器，行间 hairline，不逐个玻璃卡」。
// 多余块：不再有独立 .imp 玻璃卡（所有 .imp 都在 .impg 里）；入口的 url／bind／wx:if 一个不动。
const L = require('./lib1605')('D1609'); const { rd, rule, ok } = L;
console.log('d1609 结算入口 G2 容器');
const x = rd('miniprogram/pages/settle/index.wxml'), w = rd('miniprogram/pages/settle/index.wxss');
const i0 = x.indexOf('<view class="impg"'), e = x.indexOf('</view>\n\n  <!-- 2026-10-05 甲-2 D09：「等我办的」', i0);
ok(i0 >= 0 && e > i0, '有 .impg 容器');
const inner = i0 >= 0 ? x.slice(i0, e) : '';
const cnt = s => (s.match(/class="imp"/g) || []).length;
ok(cnt(inner) === 3 && cnt(x) === 3, '3 个入口行（导入建龙发货表／发票对账／销项发票导入）全在容器里，容器外没有独立 .imp 卡');
const rows = inner.split(/(?=<(?:navigator|view) class="imp")/).filter(t => /^<(?:navigator|view) class="imp"/.test(t));
const rowOf = n => rows.find(t => t.indexOf('<view class="tn">' + n + '</view>') >= 0) || '';
const r1 = rowOf('导入建龙发货表'), r2 = rowOf('发票对账'), r3 = rowOf('销项发票导入');
ok(rows.length === 3 && !!r1 && !!r2 && !!r3, '三行文案各一行：导入建龙发货表／发票对账／销项发票导入（旧「入库」「导入发货表」两行已并）');
ok(/^<navigator class="imp" wx:if="\{\{isPurchase\}\}" url="\{\{inUrl\}\}"/.test(r1) && !/bindtap/.test(r1), '导入建龙发货表：仅物采（isPurchase）、走 navigator url={{inUrl}}');
const en = rd('miniprogram/utils/settleEntry.js');
ok(/function inUrl\(\)\s*\{\s*return '\/pages\/import\/index';\s*\}/.test(en) && !/add-tool/.test(en.replace(/\/\/.*$/gm, '')), '导入行去向：entry.inUrl 一律 /pages/import/index，不再分去入库工具页');
ok(!/pages\/add-tool/.test(x.replace(/<!--[\s\S]*?-->/g, '')), '结算页 wxml 不再有入库工具页入口');
// 问589：f21565feb（问358）本部寄存不核发票，入口条件成 isPurchase && !csu——锚钉整串；csu 只排本部、集采照开（问524），按 index.js 原式逐身份算
const IV_HEAD = '<view class="imp" wx:if="{{isPurchase && !csu}}" bindtap="openIv">';
ok(r2.indexOf(IV_HEAD) === 0 && !/url=/.test(r2), '发票对账：整串 ' + IV_HEAD + '（仅物采、去本部、bindtap=openIv）');
const sj = rd('miniprogram/pages/settle/index.js'), sjCode = sj.replace(/\/\/.*$/gm, '');
// 问1297-05（A13）：三家同一套，csu 恒为 false
ok(/const csu = false;/.test(sjCode) && !/csu = !!me/.test(sjCode), 'csu 恒为 false：本部、集采、自营、运维都不挡（问1297-05）');
// 反证：把按单位挡的表达式放回去必红
const sjBack = sj.replace('const csu = false;', "let csu = false; try { const me = require('../../utils/user.js').peekMe(); csu = !!me && me.role !== 'admin'; } catch (e) {}");
ok(sjBack !== sj && /csu = !!me/.test(sjBack.replace(/\/\/.*$/gm, '')), '反证：放回受限表达式后上面的断言必红');
// 反证：删 !csu、或把集采并进 csu（去掉「不是集采」那半句），必红
const r2NoCsu = r2.replace('{{isPurchase && !csu}}', '{{isPurchase}}');
ok(r2NoCsu.indexOf(IV_HEAD) !== 0, '反证：删 !csu 后整串锚必红');
ok(/^<view class="imp" wx:if="\{\{isSales\}\}" bindtap="openSi"/.test(r3) && !/url=/.test(r3), '销项发票导入：仅业务经理（isSales）、bindtap=openSi');
const g = rule(w, '.v2 .impg'), r = rule(w, '.v2 .impg .imp'), h = rule(w, '.v2 .impg .imp + .imp');
ok(/overflow:\s*hidden/.test(g) && /border-radius:\s*32rpx/.test(g) && /linear-gradient/.test(g), '容器：一块玻璃、32rpx 圆角');
ok(/background:\s*none/.test(r) && /box-shadow:\s*none/.test(r) && /border-radius:\s*0/.test(r) && /margin-bottom:\s*0/.test(r), '行：去卡、去阴影、无间距');
ok(/border-top:\s*1rpx solid var\(--v2-line\)/.test(h), '行间 hairline 1rpx');
ok(/\.lite \.impg\{/.test(w.replace(/\s+/g, ' ').replace(/ \{/g, '{')), '.lite 走实底线');
L.done('d1609');
