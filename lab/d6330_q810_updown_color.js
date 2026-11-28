// -*- coding: utf-8 -*-
// d6330 · 问810 涨跌色全站统一（涨红 var(--up)、跌绿 var(--down)；问810c 审核裁：专用涨跌 token，不动 --red／--in）：清单每一处都已改；经营报告无渐变无动画；
// 结论句固定两行（第一行「本周毛利比上周同期」，第二行「多/少 X 万元，多/少 Y%」，只差值与百分比上色）；数格标签带单位。
// 每条带撤修反证：撤掉修法（还原成旧行）必红。闻喜库 pages/wxtask 不在清单内、不碰。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let FAIL = 0, N = 0;
const ok = (c, m) => { N++; if (!c) FAIL++; console.log((c ? '  ✔ ' : '  ❌ ') + m); };
// wxss 声明间空格已被「问1061-02 收尾（bf8609faa）」压紧（外观零变化）：比较前两边都去掉符号旁空白，并要求新行是一条完整规则的开头（前面是文件头或 } ／ {），
//   不让 .up{…} 这类短选择器偷偷落在 .lcmp.up{…} 的后半截里
const cn = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*([{};:,])\s*/g, '$1').trim();
const RC = f => cn(R(f));
const ruleAt = (t, line) => { const l = cn(line); const re = new RegExp('(^|[}{])' + l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); return re.test(t); };
// 修后必须含 line、撤修（换回 old）后必须不含 line：既查改了，又查反证有效
const swap = (f, line, old, m) => {
  const t = RC(f);
  ok(ruleAt(t, line), m + '：修后含新行');
  ok(!t.includes(cn(old)), m + '：旧行不残留');
  ok(t.replace(cn(line), cn(old)) !== t, m + '：撤修能改动文本（反证有效）');
};
const P = 'miniprogram/';
// —— 全站 wxss 清单（序号对照 涨跌色改后落地单.md）——
const L = [
  // [文件, 新行, 旧行, 说明]
  ['pages/report/index.wxss', '.up{ color:var(--up); }', '.up{ color:var(--down); }', '1 报告 .up 涨红'],
  ['pages/report/index.wxss', '.dn{ color:var(--down); }', '.dn{ color:var(--up); }', '2 报告 .dn 跌绿'],
  ['pages/report/index.wxss', '.lcmp.up{ color:var(--up); }', '.lcmp.up{ color:var(--down); }', '8 在库行比较 涨红'],
  ['pages/report/index.wxss', '.lcmp.dn{ color:var(--down); }', '.lcmp.dn{ color:var(--gray); }', '9 在库行比较 跌绿'],
  ['pages/report/index.wxss', '.aic .cv.dn,.cmpr .cv.dn{ color:var(--down); }', '.aic .cv.dn,.cmpr .cv.dn{ color:var(--numink);', '10 AI 卡／比较行 跌绿'],
  ['components/pg-spot/index.wxss', '.page .dp-chg.up{color:var(--up)}', '.page .dp-chg.up{color:var(--out)}', '14 pg-spot 涨价红'],
  ['components/pg-spot/index.wxss', '.page .dp-chg.dn{color:var(--down)}', '.page .dp-chg.dn{color:var(--out)}', '15 pg-spot 跌价绿'],
  ['pages/customer/index.wxss', '.page .dp-chg.up{color:var(--up)}', '.page .dp-chg.up{color:var(--out)}', '16 客户现货 涨价红'],
  ['pages/customer/index.wxss', '.page .dp-chg.dn{color:var(--down)}', '.page .dp-chg.dn{color:var(--out)}', '17 客户现货 跌价绿'],
  ['app.wxss', '.dp-chg.up{ color:var(--up); }', '.dp-chg.up{ color:var(--down); }', '12 app 涨价红'],
  ['app.wxss', '.dp-chg.dn{ color:var(--down); }', '.dp-chg.dn{ color:var(--up); }', '13 app 跌价绿'],
  ['pages/stock/index.wxss', '.hdelta.dn{ color:var(--down); }', '.hdelta.dn{ color:var(--out); }', '22 库存 减量飘字绿'],
  ['pages/stock/index.wxss', '.ph-delta.up{color:var(--up);}', '.ph-delta.up{color:var(--out);}', '23 库存 价格涨红'],
  ['pages/stock/index.wxss', '.ph-delta.down{color:var(--down);}', '.ph-delta.down{color:var(--out);}', '24 库存 价格跌绿'],
  ['pages/climit/index.wxss', '.hn.dn{ color:var(--down); }', '.hn.dn{ color:var(--out); }', '30 额度减绿'],
  ['pages/climit/index.wxss', '.hn.up{ color:var(--up); }', '.hn.up{ color:var(--down); }', '31 额度增红'],
  ['pages/detail/index.wxss', '.v.up{ color:var(--up); }', '.v.up{ color:var(--down); }', '32 详情 增红'],
  ['pages/detail/index.wxss', '.v.down{ color:var(--down); }', '.v.down{ color:var(--up); }', '33 详情 减绿'],
  ['pages/detail/index.wxss', '.g01neg{ color:var(--down) !important; }', '.g01neg{ color:var(--up) !important; }', '34 g01neg 绿（!important 保留）'],
  ['pages/detail/index.wxss', '.g01pos{ color:var(--up) !important; }', '.g01pos{ color:var(--down) !important; }', '35 g01pos 红（!important 保留）'],
  ['pages/detail/index.wxss', '.c1n.neg{color:var(--red-11);}', '.c1n.neg{ color:var(--up); }', '36 c1n.neg 绿'],
  ['pages/detail/pickboard/index.wxss', '.pk-v.neg,.pk-n.loss,.pk-cdv.loss{ color:var(--down); }', '.pk-v.neg,.pk-n.loss,.pk-cdv.loss{ color:var(--up); }', '37 pickboard 亏／负绿'],
  ['pages/detail/pickboard/index.wxss', '.pk-v.pos,.pk-n.profit,.pk-cdv.profit{ color:var(--up); }', '.pk-v.pos,.pk-n.profit,.pk-cdv.profit{ color:var(--down); }', '37 pickboard 盈／正红'],
  ['pages/detail/pickboard/index.wxss', '.pk-pill.profit{ color:var(--up); background:var(--red-a4); }', '.pk-pill.profit{ color:var(--down); background:rgba(90,150,110,.18); }', '38 pickboard 盈标签红字红底'],
  // 问1061-02（83002f214）：青底规则文字色统一深灰 var(--cel-ink)；亏标签仍是绿底（涨跌色只留在红底盈标签与数字上），所以断言改成「绿底＋深灰字」，且不许回到红字红底
  ['pages/detail/pickboard/index.wxss', '.pk-pill.loss{ color:var(--cel-ink); background:rgba(90,150,110,.18); }', '.pk-pill.loss{ color:var(--up); background:var(--red-a4); }', '38 pickboard 亏标签绿底深灰字'],
  ['pages/detail/pickboard/index.wxss', '.pk-cd.profit{ background:linear-gradient(180deg,rgba(232,170,160,.6),rgba(255,255,255,.62) 62%); }', '.pk-cd.profit{ background:linear-gradient(180deg,rgba(176,214,196,.62),rgba(255,255,255,.62) 62%); }', '38 pickboard 盈卡底红色相'],
  ['pages/detail/pickboard/index.wxss', '.pk-stv.neg,.pk-srv.neg{ color:var(--down); }', '.pk-stv.neg,.pk-srv.neg{ color:var(--up); }', '39 pickboard 负绿'],
  ['pages/profit/index.wxss', '.pru.up{ color:var(--up); }', '.pru.up{ color:var(--down); }', '44 利润 pru 涨红'],
  ['pages/profit/index.wxss', '.pru.down{ color:var(--down); }', '.pru.down{ color:var(--up); }', '44 利润 pru 跌绿'],
  ['pages/profit/index.wxss', '.bxu.up{ color:var(--up); }', '.bxu.up{ color:var(--down); }', '44 利润 bxu 涨红'],
  ['pages/profit/index.wxss', '.bxu.down{ color:var(--down); }', '.bxu.down{ color:var(--up); }', '44 利润 bxu 跌绿'],
  ['pages/profit/index.wxss', '.vv.down{ color:var(--down); }', '.vv.down{ color:var(--up); }', '45 利润 vv.down 绿'],
  ['pages/inventory/index.wxss', '.n23v.dn{ color:var(--down); }', '.n23v.dn{ color:var(--up); }', '46 库存页 n23v.dn 绿'],
  ['pages/inventory/index.wxss', '.rgv.neg{ color:var(--red-11); }', '.rgv.neg{ color:var(--out); }', '49 rgv.neg 绿'],
  ['pages/inventory/index.wxss', '.brv.pos{ --down:#1F6F4A; color:var(--down); }', '.brv.pos{ --down:#1F6F4A; color:var(--up); }', '50 brv.pos 绿（问968 定稿：出库毛利正数绿）'],
  ['pages/inventory/index.wxss', '.brv.neg{ color:var(--up); }', '.brv.neg{ color:var(--down); }', '51 brv.neg 红（问968：亏本红）'],
  ['pages/add/index.wxss', '.qrl.loss{color:var(--down);}\n.qrl.gain{color:var(--up);}', '.qrl.loss{color:var(--up);}\n.qrl.gain{color:var(--down);}', '52 add 亏绿赚红'],
  ['pages/add-tool/index.wxss', '.qrl.loss{color:var(--down);}\n.qrl.gain{color:var(--up);}', '.qrl.loss{color:var(--up);}\n.qrl.gain{color:var(--down);}', '52 add-tool 亏绿赚红'],
  ['pages/monthtrial/index.wxss', '.o3v.neg{color:var(--red-11);}', '.o3v.neg{ color:var(--up); }', '53 monthtrial 负绿'],
  ['pages/list/index.wxss', '.lend.neg{color:var(--red-11);}', '.lend.neg{color:var(--up);}', '54 list 负绿'],
  ['pages/list/index.wxss', '.v2 .lend.neg{color:var(--red-11);}', '.v2 .lend.neg{color:var(--out);}', '55 list v2 负绿'],
  ['pages/ledgerdraft/index.wxss', '.nmv.dn,.lna.dn{ color:var(--down); }', '.nmv.dn,.lna.dn{ color:var(--up); }', '56 ledgerdraft 减绿'],
  ['pages/losspending/index.wxss', '.nmv.dn{ color:var(--down); }', '.nmv.dn{ color:var(--up); }', '56 losspending 减绿'],
  ['components/xsheet/index.wxss', '.xsv.neg{ color:var(--red-11); }', '.xsv.neg{ color:var(--up); }', '58 xsheet xsv 负绿'],
  ['components/xsheet/index.wxss', '.xrv.neg{ color:var(--red-11); }', '.xrv.neg{ color:var(--up); }', '58 xsheet xrv 负绿'],
  ['pages/market/index.wxss', '.judge.up .jb{ background:var(--up); }', '.judge.up .jb{ background:radial-gradient(circle at 35% 30%, #FEFCF8 0%, #C9A57A 55%, #A07C4E 100%); }', '60 研判涨珠红静态'],
];
L.forEach(a => swap(P + a[0], a[1], a[2], a[3]));
// 序号 19／20 库存闪底关键帧：涨(flashup)红 178,74,56；跌(flashdn)绿 67,110,77；动画保留
{
  const s = R(P + 'pages/stock/index.wxss');
  const kf = n => (s.match(new RegExp('@keyframes ' + n + '\\{[^\\n]*')) || [''])[0];
  ok(/178,74,56,\.14/.test(kf('flashup')) && !/67,110,77|188,90,54/.test(kf('flashup')), '19 flashup 闪底红（涨）');
  ok(/67,110,77,\.14/.test(kf('flashdn')) && !/178,74,56|188,90,54/.test(kf('flashdn')), '20 flashdn 闪底绿（跌）');
  ok(!/188,90,54/.test(s), '20 库存页不再有橙红闪底色');
  ok(/\.fup\{ animation:flashup 1s/.test(s) && /\.fdn\{ animation:flashdn 1s/.test(s), '19/20 闪底动画保留');
  ok(/\.hdelta\{[^}]*color:var\(--up\);[^}]*animation:hdelta \.9s/.test(s), '21 增量飘字红且动画保留');
  ok(/\.dp \.dp-chg\{animation:k6c 560ms/.test(s), '18 价标签弹入动画保留');
  ok(s.replace('@keyframes flashup{ 0%{background:rgba(178,74,56,0)}', '@keyframes flashup{ 0%{background:rgba(67,110,77,0)}') !== s, '19 撤修反证有效');
}
// 序号 40/41/43 plan 与 pg-plan 副本（wxss 已压紧空格；亏卡／亏标签的字色按问1061-02 统一为青底深灰 var(--cel-ink)，底色仍是绿色相）
['pages/plan/index.wxss', 'pages/add-tool/pg-plan/index.wxss'].forEach(f => {
  const s = RC(P + f);
  ok(/(^|\})\.pkdk\.profit\{background:linear-gradient\(180deg,rgba\(232,170,160,\.6\)/.test(s), f + ' 盈卡底红色相');
  ok(/(^|\})\.pkdk\.loss\{background:linear-gradient\(180deg,rgba\(176,214,196,\.62\)/.test(s), f + ' 亏卡底绿色相');
  ok(/(^|\})\.pkdp\.profit\{color:var\(--up\);background:var\(--red-a4\);\}/.test(s), f + ' 盈标签红');
  ok(/(^|\})\.pkdp\.loss\{color:var\(--cel-ink\);background:rgba\(90,150,110,\.18\);\}/.test(s), f + ' 亏标签绿底深灰字');
  ok(!/\.pkdk\.profit\{[^}]*176,214,196/.test(s) && !/\.pkdp\.loss\{[^}]*var\(--(up|red)\)/.test(s), f + ' 旧绿盈／红亏不残留');
  ok(s.includes('.pbtn.main.ovr') , f + ' 超额不可提交（警示）仍在，未动');
});
// 序号 27/42/46(47、95)/57/58(loss-confirm)：警示类不动
{
  ok(/\.hbig\.neg\{ color:var\(--red\); \}/.test(R(P + 'pages/stock/index.wxss')), '27 库存负数警示不动');
  ok(/\.rw\.neg \{ color: var\(--red\); \}/.test(R(P + 'pages/inventory/index.wxss')) && /\.capv\.neg \{ color: var\(--red\); \}/.test(R(P + 'pages/inventory/index.wxss')), '46 超额警示 47／95 不动');
  ok(/\.lc-n\.neg\{ color:var\(--red\); \}/.test(R(P + 'components/loss-confirm/index.wxss')), '58 亏损确认警示不动');
  ok(/(^|\})\.gk-c\.neg \.gk-n\{color:var\(--red\);\}/.test(RC(P + 'components/pg-approve/index.wxss')), '57 planapprove 不达标警示不动');
}
// 序号 59（审核裁作废：dn＝完成段，分类色，非涨跌）：taskcenter 的 .sg.dn、.sg.cu 不许被改成 --in／--red
{
  const tc = R(P + 'pages/taskcenter/index.wxss');
  const segOk = t => { const pick = sel => { const m = t.match(new RegExp('\\n' + sel.replace(/\./g, '\\.') + '\\{([^}]*)\\}')); return m ? m[1] : null; };
    const dn = pick('.sg.dn'), cu = pick('.sg.cu');
    return dn !== null && cu !== null && /var\(--dn\)/.test(dn) && /var\(--cu\)/.test(cu) && !/var\(--(in|red)\)/.test(dn) && !/var\(--(in|red)\)/.test(cu); };
  ok(segOk(tc), '59 taskcenter .sg.dn／.sg.cu 保持分类色（不是涨跌），未被改成 --in／--red');
  ok(!segOk(tc.replace('.sg.dn{background:linear-gradient(180deg,var(--dn),var(--m))', '.sg.dn{background:var(--in)')), '59 反证：.sg.dn 改成 --in 时守卫必须红');
  ok(!segOk(tc.replace('.sg.dn{background:linear-gradient(180deg,var(--dn),var(--m))', '.sg.dn{background:var(--red)')), '59 反证：.sg.dn 改成 --red 时守卫必须红');
  ok(!segOk(tc.replace('.sg.cu{background:linear-gradient(180deg,var(--cu),var(--d))', '.sg.cu{background:var(--in)')), '59 反证：.sg.cu 改成 --in 时守卫必须红');
  ok(!segOk(tc.replace('.sg.cu{background:linear-gradient(180deg,var(--cu),var(--d))', '.sg.cu{background:var(--red)')), '59 反证：.sg.cu 改成 --red 时守卫必须红');
}
// —— 问810c 审核裁：专用涨跌 token --up／--down（预览值），--red／--in 的值不许动 ——
{
  const app = R(P + 'app.wxss');
  const tokOk = t => /--up:\s*#B24A38;/.test(t) && /--down:\s*#436E4D;/.test(t);
  const keepOk = t => /\n\s*--red:\s*#B24A38;/.test(t) && /\n\s*--in:\s*#436E4D;/.test(t);
  ok(tokOk(app), '问810c app.wxss 定义 --up:#B24A38、--down:#436E4D（预览值）');
  ok(keepOk(app), '问810c --red:#B24A38、--in:#436E4D 值不被改动（警示、入库等另有含义）');
  ok(!tokOk(app.replace('--up:      #B24A38', '--up:      #B24A39')), '问810c 反证：--up 值改错必红');
  ok(!tokOk(app.replace('--down:    #436E4D', '--down:    #436E4E')), '问810c 反证：--down 值改错必红');
  ok(!keepOk(app.replace('\n  --red:     #B24A38;', '\n  --red:     #B24A39;')), '问810c 反证：--red 值被改必红');
  ok(!keepOk(app.replace('\n  --in:      #436E4D;', '\n  --in:      #436E4E;')), '问810c 反证：--in 值被改必红');
  ok(/\.dp-chg\.up\{ color:var\(--up\); \}/.test(app) && /\.dp-chg\.dn\{ color:var\(--down\); \}/.test(app), '问810c app 涨跌价格引用 --up／--down');
  // 涨跌类样式必须引用 --up／--down：清单每一条「新行」不得再含 var(--red)／var(--in)（警示类不在清单内）
  const tokenized = L.every(a => !/var\(--(red|in)\)/.test(a[1]));
  ok(tokenized, '问810c 清单涨跌类新行全部引用 --up／--down，不含 --red／--in');
  const revert = L.filter(a => /var\(--up\)|var\(--down\)/.test(a[1]));
  ok(revert.length >= 30, '问810c 涨跌类清单条数 ' + revert.length);
  ok(revert.every(a => RC(P + a[0]).replace(cn(a[1]), cn(a[1]).replace(/var\(--up\)/g, 'var(--red)').replace(/var\(--down\)/g, 'var(--in)')) !== RC(P + a[0])), '问810c 反证：任一条改回 --red／--in 都能被换出（守卫会红）');
  const anyRaw = L.some(a => { const t = cn(a[1]).replace(/var\(--up\)/g, 'var(--red)').replace(/var\(--down\)/g, 'var(--in)'); return t !== cn(a[1]) && RC(P + a[0]).includes(t); });
  ok(!anyRaw, '问810c 清单涨跌类样式不残留 --red／--in 写法');
}
// —— 经营报告：无渐变、无动画、旧选择器不残留 ——
const RP = RC(P + 'pages/report/index.wxss');
ok(!/lgflow/.test(RP), '6 @keyframes lgflow 已整段删除、无引用');
ok(!/linear-gradient\(100deg,#3F8CF0/.test(RP), '3 蓝粉紫渐变不残留');
ok(!/background-clip:\s*text|text-fill-color:\s*transparent/.test(RP), '3 无文字渐变裁切');
ok(!/\.lite \.conl text\.dn|\.lite \.kd\.dn \.kdv|\.lite \.aic \.cv\.dn|prefers-reduced-motion[^\n]*(conl text|kd\.dn|aic \.cv)/.test(RP), '7/10 lite／减弱动效分支整段删除');
ok(!/\.kd\.dn \.kdv\{[^}]*(opacity|animation)/.test(RP) && !/\.kd\.up \.kdv\{[^}]*(opacity|animation)/.test(RP), '4 差值不留 opacity／动画');
ok(/(^|\})\.kd\.up \.kdv\{color:var\(--up\);\}/.test(RP) && /(^|\})\.kd\.dn \.kdv\{color:var\(--down\);\}/.test(RP), '3 四卡差值涨红跌绿静态');
ok(/(^|\})\.kd \.kdl\{color:var\(--gray\);\}/.test(RP), '5 比较标签仍中性灰');
ok(!/\.conl[^{]*\{[^}]*animation/.test(RP) && !/\.(kd|aic|cmpr)[^{]*\.(kdv|cv)[^{]*\{[^}]*animation/.test(RP), '3/10 结论句、数格、AI 卡数值无动画');
ok(/\.stp\.warn\{[^}]*var\(--warnfg\)/.test(RP), '11 .stp.warn 警示不动');
ok(RP.replace('.kd.dn .kdv{color:var(--down);}', '.kd.dn .kdv{animation:lgflow 3s linear infinite;}') !== RP, '3 撤修反证有效');
// 问1184-03：比上周→差值间距现为 8rpx、卡下内距 24、差值上距 16（4pt 网格取 8 的倍数，原 10／26／18 已改）；判据同样钉死一个确切值
// —— 问810c 退回：经营报告页版面与预览差 ≤1（预览实测：结论两行行距 46、卡内距 32、卡高 157、四卡高 274、列距 24、卡宽 331）——
{
  const lay = t => /(^|\})\.con\{padding:32rpx;margin-bottom:24rpx;\}/.test(t) && /\.conl \.conl2\{margin-top:0;\}/.test(t) && /\.kc\{width:calc\(50% - 12rpx\);box-sizing:border-box;padding:32rpx 32rpx 24rpx;/.test(t) && /\.kd\{[^}]*margin-top:16rpx;/.test(t) && /\.kd \.kdl\{font-weight:400;margin-bottom:8rpx;\}/.test(t)
  ok(lay(RP), '问810c 报告页版面：结论卡内距 32、两行无额外行距、列距 24（卡宽 331）、四卡内部间距照预览');
  ok(!lay(RP.replace('.conl .conl2{margin-top:0;}', '.conl .conl2{margin-top:8rpx;}')), '问810c 反证：两行间加回 8rpx 必红');
  ok(!lay(RP.replace('.con{padding:32rpx;', '.con{padding:24rpx 32rpx;')), '问810c 反证：结论卡内距改回 24 必红');
  ok(!lay(RP.replace('calc(50% - 12rpx)', 'calc(50% - 10rpx)')), '问810c 反证：列距改回 20 必红');
  ok(!lay(RP.replace('.kd .kdl{font-weight:400;margin-bottom:8rpx;}', '.kd .kdl{font-weight:400;margin-bottom:10rpx;}')), '问810c 反证：比上周→差值间距改回 10 必红');
}
// 全站无「蓝粉紫」流光字残留（aiask 为 q785 线、不在本线范围，排除）
{
  const walk = (d, out) => { fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) { if (!/node_modules|wxtask|aiask/.test(p)) walk(p, out); } else if (/\.wxss$/.test(e.name)) out.push(p); }); return out; };
  const bad = walk(path.join(ROOT, 'miniprogram'), []).filter(p => /lgflow|3F8CF0 0%,#E0509E/.test(fs.readFileSync(p, 'utf8')));
  ok(bad.length === 0, '全站 wxss 无 lgflow／蓝粉紫渐变残留' + (bad.length ? '：' + bad.join(',') : ''));
}
// —— 结论句：固定两行 ——
const SAY = require(path.join(ROOT, 'miniprogram/pages/report/weeklysay.js'));
const mk = (S, C, kind) => ({ ready: true, complete: true, period: { kind: kind || 'week' }, summary: Object.assign({ grossFen: 0, pendingMilli: 0 }, S), comparison: Object.assign({ grossFen: 0 }, C), bottlenecks: [], missing: [], factors: { displayYuan: { volume: 1, price: 1, cost: 1 } } });
const t3 = m => (m / 1000).toFixed(3);
{
  const up = SAY.conclusion(mk({ grossFen: 38620000 }, { grossFen: 35200000 }), t3);
  ok(up.pre === '本周毛利比上周同期' && up.verb === '多' && up.amt === '3.420 万元' && up.pct === '9.7%' && up.cls === 'up', '涨：本周毛利比上周同期／多 3.420 万元，多 9.7%／up');
  ok(up.text === '本周毛利比上周同期 多 3.420 万元，多 9.7%' && up.post === '', '文字无「主要是」，两行内容完整');
  const dn = SAY.conclusion(mk({ grossFen: 35200000 }, { grossFen: 38060000 }), t3);
  ok(dn.verb === '少' && dn.amt === '2.860 万元' && dn.pct === '7.5%' && dn.cls === 'dn', '跌：少 2.860 万元，少 7.5%／dn');
  const big = SAY.conclusion(mk({ grossFen: 1234567800 }, { grossFen: 1000000000 }), t3);
  ok(big.amt === '234.568 万元' || /^\d{1,3}(,\d{3})*\.\d{3} 万元$/.test(big.amt), '万元三位小数：' + big.amt);
  const flat = SAY.conclusion(mk({ grossFen: 35200000 }, { grossFen: 35200000 }), t3);
  ok(flat.flat === true && flat.flatTxt === '持平' && flat.pre === '本周毛利比上周同期' && flat.cls === '', '差为零：第二行「持平」不上色');
  const zeroBase = SAY.conclusion(mk({ grossFen: 5000000 }, { grossFen: 0 }), t3);
  ok(zeroBase.pct === '' && zeroBase.amt === '5.000 万元' && zeroBase.verb === '多', '比较期毛利为 0：不编百分比，只写差额');
  ok(SAY.conclusion(mk({ grossFen: 1 }, { grossFen: 1 }, 'month'), t3).pre === '本月毛利比上月同期', '本月：比上月同期');
}
// 页面结构：两行 view，上色只落在 amt／pct 的 text 上
const WX = R(P + 'pages/report/index.wxml');
const conl = (WX.match(/<view class="conl"><view class="conl1">[\s\S]*?<\/view><\/view><\/view>/) || [''])[0];
ok(/class="conl1"/.test(conl) && /class="conl2"/.test(conl), '结论句固定两行：conl1＋conl2');
ok((conl.match(/<text class="\{\{v\.con\.cls\}\}">/g) || []).length === 2 && /v\.con\.amt/.test(conl) && /v\.con\.pct/.test(conl), '只有差值与百分比两处 text 上色');
ok(!/v\.con\.post/.test(WX), '页面不再引用「主要是」post');
ok(/\.conl \.conl1,\.conl \.conl2\{display:block;white-space:nowrap;\}/.test(RP), '两行各自块级不折行');
ok(WX.replace('class="conl2"', 'class="conl"') !== WX, '两行结构撤修反证有效');
// 数格标签带单位：用页面 view() 跑一遍
{
  const log = console.log; console.log = () => {};
  const base = require('./d600_weeklyreport_math.js'); console.log = log;
  const W = require(path.join(ROOT, 'cloudfunctions/api/weeklyreport.js'));
  const c = { require: m => /weeklysay/.test(m) ? SAY : (/reportjump/.test(m) ? { canJump: () => true } : { specShort: s => s }), Page() {} };
  const src = R(P + 'pages/report/index.js');
  vm.runInNewContext(src + '\nthis.render = view;', c, { filename: 'report.js' });
  const v = c.render(W.build(base.input), { fundOk: true });
  const lab = k => v.cards.filter(x => x.key === k)[0].cmpL;
  ok(lab('gross') === '比上周同期（元）' && lab('tons') === '比上周同期（吨）' && lab('sale') === '比上周同期（万元）' && lab('rate') === '比上周同期（百分点）', '数格标签带单位：' + ['gross', 'rate', 'tons', 'sale'].map(lab).join(' ／ '));
  ok(v.cards.every(x => /^[+−]/.test(x.cmpV) || x.cmpV === '—' || x.cmpL === ''), '差值数字只剩符号＋数（单位进标签）');
  ok(!!v.con && /^.+毛利比.+$/.test(v.con.pre) && !/主要是/.test(v.con.text) && /^[多少]$/.test(v.con.verb) && /^\d{1,3}(,\d{3})*\.\d{3} 万元$/.test(v.con.amt), '页面结论句走新结构：' + v.con.text);
  const bad = src.replace("(u ? '（' + u + '）' : '')", "''");
  ok(bad !== src, '单位撤修反证有效');
}
console.log(FAIL ? '\n❌ d6330 失败 ' + FAIL + ' 项（共 ' + N + '）' : '\n✅ d6330 全部通过（共 ' + N + ' 项）');
process.exit(FAIL ? 1 : 0);
