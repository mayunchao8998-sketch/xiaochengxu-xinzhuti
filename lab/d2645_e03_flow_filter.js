// d2645 · 问085-z 乙：E03 流水导出筛选落定稿。独立运行：node lab/d2645_e03_flow_filter.js
// 每条断言带撤修反证（撤掉修改后必须变红）；末行「共 N 项，通过 M，失败 K」。
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const S = { w: R('miniprogram/pages/list/index.wxml'), s: R('miniprogram/pages/list/index.wxss') };
let N = 0, M = 0, K = 0;
function chk(name, pass, undo) {
  N++;
  let a = false, b = true;
  try { a = !!pass(S); } catch (e) { a = false; }
  try { b = !!pass(undo ? undo(S) : S); } catch (e) { b = false; }
  const good = a && !b;
  if (good) M++; else { K++; console.log('  失败：' + name + '（现状' + (a ? '过' : '红') + '，撤修后' + (b ? '仍过，反证无效' : '红') + '）'); }
  console.log((good ? '通过 ' : '失败 ') + name);
}
const sw = (k, f) => s => Object.assign({}, s, { [k]: f(s[k]) });

// 清红二1102 项7（审核授权 11-02）：导出入口随问285-02 合并到顶部汇总行 .sumex，锚点 exps 改 .sumex；大胶囊仍须在 mrow/mleft 里、且是 mrow 收尾
chk('E03 客户、规格大胶囊在标题行 mrow 里（fchip fbig，导出入口 .sumex 不动）', s => /<view class="sumex" bindtap="exportMenu"><text class="zl gi"><\/text>导出<\/view>[\s\S]*?<view class="mrow">\s*<view class="mleft">[\s\S]*?class="fchip fbig fcust \{\{fCust \? 'on' : ''\}\}" data-k="cust"[\s\S]*?class="fchip fbig \{\{fSpec \? 'on' : ''\}\}" data-k="spec"[^\n]*\n\s*<\/block>\s*<\/view>\s*<\/view>/.test(s.w), sw('w', t => t.replace('fchip fbig', 'fchip')));
chk('E03 旧独立筛选行 frow 已撤', s => !/class="frow"/.test(s.w), sw('w', t => t + '<view class="frow"></view>'));
chk('E03 行数／合计数格不筛选也显示（fcnt 不再以 fCust||fSpec 为条件）', s => /<view class="fcnt" wx:if="\{\{\(!scopeTag \|\| list\.length\) && !\(view === 'flow' && fCnt\.show\)\}\}">/.test(s.w) && !/class="fcnt" wx:if="\{\{fCust \|\| fSpec\}\}"/.test(s.w), sw('w', t => t.replace('<view class="fcnt" wx:if="{{(!scopeTag || list.length) && !(view === \'flow\' && fCnt.show)}}">', '<view class="fcnt" wx:if="{{fCust || fSpec}}">')));
// 问926-02：流水首屏顶部换成 .fcx 色框块（合计／销售／采购大数＋出库／入库／未结算小数，各自标签带单位）；旧的行数块在流水页让位，不重复显示
// 问926 R1 一版（采购大数曾删，已被退补恢复，见下「旧（R1 一版）」注释与现行钉）；采购小数格新变体仍待用户看预览：
// 旧1：chk('E03 问926-02 流水顶部 .fcx 色框块：合计（吨）／销售（万元）／采购（万元）在上、出库／入库／未结算（笔）在下', s => /<view class="fcnt fcx" wx:if="\{\{view === 'flow' && fCnt\.show\}\}">\s*<view class="fxb">[\s\S]*?<text class="fl">合计（吨）<\/text><text class="fxv">\{\{fTon\}\}<\/text>[\s\S]*?<text class="fl">销售（万元）<\/text><text class="fxv">\{\{fSale\}\}<\/text>[\s\S]*?<text class="fl">采购（万元）<\/text><text class="fxv">\{\{fBuy\}\}<\/text>[\s\S]*?<view class="fxs">[\s\S]*?<text class="fl">出库（笔）<\/text>[\s\S]*?<text class="fl">入库（笔）<\/text>[\s\S]*?<text class="fl">未结算（笔）<\/text>/.test(s.w), sw('w', t => t.replace('销售（万元）</text><text class="fxv">', '销售</text><text class="fxv">')));
// 旧2：chk('E03 问926-02 金额大数仍受 noMoney 管（销售／采购不对无钱岗位露出）', s => /wx:if="\{\{!noMoney && fHasSale\}\}"><text class="fl">销售（万元）<\/text><text class="fxv"/.test(s.w) && /wx:if="\{\{!noMoney && fHasBuy\}\}"><text class="fl">采购（万元）<\/text><text class="fxv"/.test(s.w), sw('w', t => t.replace('<view class="fxc" wx:if="{{!noMoney && fHasSale}}">', '<view class="fxc">')));
// 旧（R1 一版，采购大数已按退补恢复）：chk('E03 问926-02 流水顶部 .fcx 色框块：合计（吨）／销售（万元）两个大数在上、出库／入库／未结算（笔）在下，无采购大数', s => /<view class="fcnt fcx" wx:if="\{\{view === 'flow' && fCnt\.show\}\}">\s*<view class="fxb">\s*<view class="fxc"><text class="fl">合计（吨）<\/text><text class="fxv">\{\{fTon\}\}<\/text><\/view>\s*<view class="fxc"[^>]*><text class="fl">销售（万元）<\/text><text class="fxv">\{\{fSale\}\}<\/text><\/view>\s*<\/view>\s*<view class="fxs">[\s\S]*?<text class="fl">出库（笔）<\/text>[\s\S]*?<text class="fl">入库（笔）<\/text>[\s\S]*?<text class="fl">未结算（笔）<\/text>/.test(s.w) && !/fBuy/.test(s.w.slice(s.w.indexOf('fcnt fcx'), s.w.indexOf('class="sq"'))), sw('w', t => t.replace('销售（万元）</text><text class="fxv">', '销售</text><text class="fxv">')));
chk('E03 问926-02 流水顶部 .fcx 色框块：合计（吨）／销售（万元）在上，有采购时再加采购（万元）大数，出库／入库／未结算（笔）在下', s => /<view class="fcnt fcx" wx:if="\{\{view === 'flow' && fCnt\.show\}\}">\s*<view class="fxb">\s*<view class="fxc"><text class="fl">合计（吨）<\/text><text class="fxv">\{\{fTon\}\}<\/text><\/view>\s*<view class="fxc"[^>]*><text class="fl">销售（万元）<\/text><text class="fxv">\{\{fSale\}\}<\/text><\/view>\s*<view class="fxc" wx:if="\{\{fHasBuy\}\}"><text class="fl">采购（万元）<\/text><text class="fxv">\{\{fBuy\}\}<\/text><\/view>\s*<\/view>\s*<view class="fxs">[\s\S]*?<text class="fl">出库（笔）<\/text>[\s\S]*?<text class="fl">入库（笔）<\/text>[\s\S]*?<text class="fl">未结算（笔）<\/text>/.test(s.w) && !/fxb3/.test(s.w + s.s), sw('w', t => t.replace('采购（万元）</text><text class="fxv">', '采购</text><text class="fxv">')));
// 旧（R1 一版）：chk('E03 问926-02 金额大数仍受 noMoney 管（销售不对无钱岗位露出）', s => /wx:if="\{\{!noMoney && fHasSale\}\}"><text class="fl">销售（万元）<\/text><text class="fxv"/.test(s.w), sw('w', t => t.replace('<view class="fxc" wx:if="{{!noMoney && fHasSale}}">', '<view class="fxc">')));
chk('E03 问926-02 金额大数带钱照出（销售、采购按有无数据出，页面不含 noMoney 条件）', s => /wx:if="\{\{fHasSale\}\}"><text class="fl">销售（万元）<\/text><text class="fxv"/.test(s.w) && /wx:if="\{\{fHasBuy\}\}"><text class="fl">采购（万元）<\/text><text class="fxv"/.test(s.w) && s.w.indexOf('noMoney') < 0, sw('w', t => t.replace('<view class="fxc" wx:if="{{fHasBuy}}">', '<view class="fxc">')));
chk('E03 问926 退补：色框块块高固定 304rpx（定稿 303 取最近 8 倍数），有无采购两档同高', s => /\.fcx\{[^}]*box-sizing:border-box;\s*height:304rpx;/.test(s.s), sw('s', t => t.replace('height:304rpx;', 'height:306rpx;')));
chk('E03 问926-02 未结算>0 才染琥珀（fxw），不另加说明灰字', s => /fxn \{\{fCnt\.unset \? 'fxw' : ''\}\}/.test(s.w) && /\.fxn\.fxw\{\s*color:var\(--warnfg\);/.test(s.s), sw('s', t => t.replace('.fxn.fxw{color:var(--warnfg);', '.fxn.fxw{color:var(--ink);')));
chk('E03 数格标签在上、数字在下、单位进标签（行数／合计（吨））', s => /class="fcnt"[^\n]*\n[^\n]*<text class="fl">行数<\/text>[^\n]*\n[^\n]*<text class="fl">合计（吨）<\/text>/.test(s.w), sw('w', t => t.split('合计（吨）').join('合计')));
chk('E03 月份胶囊与大胶囊同尺寸（字 28rpx、竖 16 横 24，三枚同排放得下，rpx 取 8 的倍数）', s => /\.fchip\.fbig\{position:relative;font-size:var\(--fs-2\);line-height:40rpx;\}/.test(s.s) && /\.mpick,\.fchip\.fbig\{height:72rpx;box-sizing:border-box;padding:0 16rpx;\}/.test(s.s) && /\.mpick\{[^}]*border-radius:999rpx/.test(s.s), sw('s', t => t.replace('.mpick,.fchip.fbig{height:72rpx;box-sizing:border-box;padding:0 16rpx;}', '.mpick,.fchip.fbig{height:72rpx;box-sizing:border-box;padding:0 12rpx;}')));
chk('E03 大胶囊与月份胶囊热区撑到 88rpx（72＋上下各 8）', s => /\.fchip\.fbig::after,\.mpick::after\{content:'';position:absolute;left:0;right:0;top:-8rpx;bottom:-8rpx;\}/.test(s.s), sw('s', t => t.replace('top:-8rpx;bottom:-8rpx;', 'top:0;bottom:0;')));
chk('E03 抽屉「确定」带 fok 类（只改它，别的导出钮不动）', s => /<view class="dbtn out fok" bindtap="okF">确定<\/view>/.test(s.w), sw('w', t => t.replace('dbtn out fok', 'dbtn out')));
chk('E03 降级帧「确定」＝青瓷浅染底＋深青字，不是深底青字', s => /\.page\.v2\.lite \.dsheet \.dbtn\.fok\{[^}]*background:var\(--kbp\) !important;[^}]*color:var\(--cel-ink\) !important;/.test(s.s), sw('s', t => t.replace('background:var(--kbp) !important; color:var(--cel-ink) !important;', 'background:#4B5F54 !important; color:var(--kbp) !important;')));
chk('E03 降级帧「确定」不走实心色块、关掉伪元素亮边', s => /\.dbtn\.fok::before,\.page\.v2\.lite \.dsheet \.dbtn\.fok::after\{\s*display:none;\s*\}/.test(s.s) && !/\.dbtn\.fok\{[^}]*background:#[0-9A-Fa-f]{6}/.test(s.s), sw('s', t => t.replace('.page.v2.lite .dsheet .dbtn.fok{ background:var(--kbp) !important;', '.page.v2.lite .dsheet .dbtn.fok{ background:#3B4A42 !important;')));
chk('E03 保留「导出 Excel」「按日导单」（d269／d1643 钉的文字）', s => /导出 Excel/.test(s.w) && /按日导单/.test(s.w), sw('w', t => t.replace(/导出 Excel/g, '导出')));
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K > 0 ? 1 : 0);
