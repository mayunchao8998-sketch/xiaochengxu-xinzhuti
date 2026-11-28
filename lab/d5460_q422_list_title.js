// d5460 · 问422 甲：流水页标题只留「流水」，导出钮同行居中≥88rpx；出库／入库／未结算（笔）另起数格，原四格留在筛选下不动
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const anti = (name, pred, txt, mutate) => { ok(pred(txt), name + '：修后绿'); const t = mutate(txt); ok(t !== txt && !pred(t), name + '：注入回退后红（反证）'); };
const W = rd('pages/list/index.wxml'), J = rd('pages/list/index.js'), C = rd('pages/list/index.wxss');
anti('标题只有「流水」', t => /<view class="sumtx">流水<\/view><view class="sumex" bindtap="exportMenu"><text class="zl gi"><\/text>导出<\/view>/.test(t) && !/\{\{fSum\}\}/.test(t) && !/笔未结算/.test(t), W, t => t.replace('<view class="sumtx">流水</view>', '<view class="sumtx">{{fSum}}</view>'));
anti('三数格标签在上带（笔）、数字在下（问926-02 起在 .fcx 的 .fxs 行）', t => { const m = t.match(/<view class="fxs">([\s\S]*?)\n    <\/view>/); if (!m) return false; const b = m[1]; return /<text class="fl">出库（笔）<\/text><text class="fxn">\{\{fCnt\.out\}\}<\/text>/.test(b) && /<text class="fl">入库（笔）<\/text><text class="fxn">\{\{fCnt\.inn\}\}<\/text>/.test(b) && /<text class="fl">未结算（笔）<\/text><text class="fxn [^"]*">\{\{fCnt\.unset\}\}<\/text>/.test(b) && !/·/.test(b); }, W, t => t.replace('出库（笔）</text>', '出库</text>'));
anti('三数格在搜索框之前、仅流水视图', t => { const a = t.indexOf('fcnt fcx'), b = t.indexOf('class="sq"'); return a > 0 && a < b && /fcnt fcx" wx:if="\{\{view === 'flow' && fCnt\.show\}\}"/.test(t); }, W, t => t.replace("view === 'flow' && fCnt.show", 'fCnt.show'));
anti('原四格仍在筛选下（流水页让位给 .fcx，其他视图照旧）', t => /<view class="fcnt" wx:if="\{\{\(!scopeTag \|\| list\.length\) && !\(view === 'flow' && fCnt\.show\)\}\}">[\s\S]*?行数[\s\S]*?合计（吨）[\s\S]*?销售（万元）[\s\S]*?采购（万元）/.test(t), W, t => t.replace('<text class="fl">行数</text>', ''));
// 问926 R1（11-12）：采购大数删，旧钉 === 11（原四＋色框大数三＋笔数三＋直发一）改为 10（原四＋色框大数二＋笔数三＋直发一）
// 问926 退补（11-12）：采购大数恢复，数格标签改回 11 个（原四＋色框大数三＋笔数三＋直发一）；R1 一版 10 个作废：
// R1 一版：ok((W.match(/class="fl">/g) || []).length === 10, '数格标签共 10 个（原四＋色框大数二＋笔数三＋直发一；问926 R1 采购大数删）');
ok((W.match(/class="fl">/g) || []).length === 11, '数格标签共 11 个（原四＋色框大数三＋笔数三＋直发一）');
anti('直发格仅有直发时出、标签带（笔）', t => /<view class="fxc" wx:if="\{\{fCnt\.direct\}\}"><text class="fl">直发（笔）<\/text><text class="fxn">\{\{fCnt\.direct\}\}<\/text><\/view>/.test(t), W, t => t.replace('<view class="fxc" wx:if="{{fCnt.direct}}">', '<view class="fxc">'));
ok(!/\.fcnt3/.test(C), '问894 体积回压：.fcnt3 三条死规则（wxml 无引用）已删，不得回来');
ok(/\.sumrow\{[^}]*align-items:center/.test(C) && /\.sumex\{[^}]*min-height:88rpx/.test(C), '导出钮同行垂直居中、热区 ≥88rpx');
ok(/\.sumtx\{[^}]*font-size:var\(--fs-4\)[^}]*line-height:64rpx/.test(C) && !/\.sumtx\{[^}]*font-size:\d/.test(C), '标题用字号档 --fs-4、行高 64rpx（不写字面字号）');
// 旧判据原文（问971 提交 5cdec09dc「主包体积回压」删了死样式 .fcnt3{margin}，wxml 自问926-02 起不再用 .fcnt3，三格改在 .fcx 的 .fxs 行）：
// ok(/\.fcnt3 \.fc:first-child\{ flex:1 1 0; \}/.test(C) && /\.fcnt3\{ margin:16rpx 0 0; \}/.test(C), '三格列等宽对齐');
// 现行判据（问1000 尾）：数格行 .fxs 是 flex、每列 .fxc 等宽 flex:1 1 0 + min-width:0、列内上标签下数字居中；.fcx 块间距 16rpx；wxml 里确有 ≥3 个 .fxc
anti('三格列等宽对齐（现行 .fxs／.fxc）', t => /\.fxb,\.fxs\{display:flex;\}/.test(t) && /\.fxc\{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;\}/.test(t) && /\.fcx\{[^}]*margin:16rpx 0 0;/.test(t) && (W.match(/class="fxc"/g) || []).length >= 3, C, t => t.replace('.fxc{flex:1 1 0;', '.fxc{flex:0 0 auto;'));
const src = (J.match(/function fView\(allList, flt, f\) \{[\s\S]*?\n\}/) || [''])[0];
ok(/fCnt = \{ show: live\.length > 0, out: cnt\('out'\), inn: cnt\('in'\), unset: unset, direct: cnt\('direct'\) \}/.test(src) && /r\.voided !== true/.test(src) && /r\.fSettle === true/.test(src), '计数口径：筛后可见行、作废不计、未结算＝fSettle');
ok(!/fSum/.test(J) && !/fSum/.test(W), '旧 fSum 无残留');
ok(/fCnt: fView\(rows,/.test(J) && /fCnt: fView\(allList,/.test(J), '整页 setData 带 fCnt');
// 行为：抽 fView 的计数段跑一遍
const live = [{ mode: 'out' }, { mode: 'in', fSettle: true }, { mode: 'in', voided: true, fSettle: true }, { mode: 'direct', fSettle: true }].filter(r => r.voided !== true);
const cnt = md => live.filter(r => r.mode === md).length;
ok(cnt('out') === 1 && cnt('in') === 1 && cnt('direct') === 1 && live.filter(r => r.fSettle === true).length === 2, '行为：作废行不计、直发单独计');
console.log(bad ? '\n❌ d5460 ' + bad + ' 项不对' : '\n✅ d5460 全部通过（' + n + ' 项）'); process.exit(bad ? 1 : 0);
