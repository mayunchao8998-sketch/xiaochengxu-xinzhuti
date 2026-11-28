// d2640 · 问085-z 乙：N16/N17/N21/09/W06/W07/W12/E04 做偏项。独立运行：node lab/d2640_fxb_fixes.js
// 每条断言带撤修反证（撤掉修改后必须变红）；末行「共 N 项，通过 M，失败 K」。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
const S = {
  rw: R('pages/report/index.wxml'), rs: R('pages/report/index.wxss'), ra: R('pages/report/aicards.js'),
  mw: R('pages/myplan/index.wxml'), pm: R('pages/list-tool/pg-myplan/index.wxml'), mj: R('pages/myplan/index.js'), ml: R('pages/list-tool/logic-myplan.js'),
  sw: R('components/sheet/index.wxml'), sj: R('components/sheet/index.js'),
  pj: R('pages/plan/index.js'), pw: R('pages/plan/index.wxml'), ps: R('pages/plan/index.wxss'), iw: R('pages/import/index.wxml'), is: R('pages/import/index.wxss'),
  vw: R('pages/saleinvoice/index.wxml')
};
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
const both = fs_ => s => fs_.reduce((a, f) => f(a), s);

// ── N16 周报暂估/结算两帧：列不折行
// 2026-10-25 审核：.nsc 自 64b9ccc4（问094-8-08／问105 并成统一半屏）起已无元素使用，d720 死样式清理删掉；钉点挪到统一半屏明细表：
//   report.wxml 不许再有旧 ns 结构，首列 dtc 逐字钉（长单号批次折行全显、不截断），撤修去掉 break-all 必红
chk('N16 单号/批次列（问094-8-08 并入统一半屏：旧 ns 结构不复存在，首列 dtc 折行全显不截断）', s => !/class="ns[a-z0-9]*[ "]/.test(s.rw) && /\.dtc\{\s*flex:1;\s*font-size:var\(--fs-2\);\s*padding-right:8rpx;\s*word-break:break-all;(\s*white-space:pre-line;)?\s*\}/.test(s.rs), sw('rs', t => t.replace(/(\.dtc\{[^}]*?)\s*word-break:break-all;/, '$1')));
chk('N16 吨/金额列右对齐且表头同列（问094-8-08 并入统一半屏：表头与明细行同用 dtc，非首列右对齐定宽）', s => /class="dtr dtrh"><text class="dtc"/.test(s.rw) && /wx:for="\{\{row\}\}" wx:key="index">\{\{item\}\}<\/text>/.test(s.rw) && /\.dtc:not\(:first-child\)\{[^}]*text-align:right[^}]*width:200rpx/.test(s.rs), sw('rs', t => t.replace(/(\.dtc:not\(:first-child\)\{\s*)text-align:right;/, '$1text-align:left;')));
// ── N17
chk('N17 折叠态「AI 建议」行右侧有「1/N 展开 ⌄」药丸（N 随真条数）', s => /class="aplw" wx:if="\{\{!cardsOpen && aiCards\.length > 1\}\}"[^>]*>[\s\S]*?1\/\{\{aiCards\.length\}\} 展开 ⌄/.test(s.rw), sw('rw', t => t.replace(/1\/\{\{aiCards\.length\}\} 展开 ⌄/, '')));
chk('N17 药丸热区 88rpx、降级帧实色无模糊', s => /\.aih \.aplw\{[^}]*height:88rpx/.test(s.rs) && /\.aiwrap\.lite \.aih \.apl\{/.test(s.rs), sw('rs', t => t.replace('.aih .aplw{', '.xx{')));
chk('N17 看测算半屏：三格数格＋「价格对照」小标题＋行列，不再卡中卡', s => /cgrid/.test(s.rw) && /class="cmph">价格对照</.test(s.rw) && /class="cmpr"/.test(s.rw) && /\.cmpr\{[^}]*min-height:88rpx/.test(s.rs), sw('rw', t => t.replace('class="cmph">价格对照<', 'class="x">')));
chk('N17 数格单位进标签：kl 含（元/吨）或吨，n 为纯数', s => /kl:/.test(s.ra) && /\bn:/.test(s.ra), sw('ra', t => t.replace(/\bkl:/g, 'xl:')));
// ── N21：出账稿卡标题只留「盈亏」（G07 无「先进先出」「半屏 ⌃」）；保留 G05 出处 ›
chk('N21 出账稿卡标题行只「盈亏」，不带「· 先进先出」与「半屏 ⌃」', s => /<view class="lrh"><text class="lk">盈亏<\/text><\/view>/.test(s.rw) && !/盈亏 · \{\{ld\.basis\}\}/.test(s.rw) && !/半屏 ⌃/.test(s.rw), sw('rw', t => t.replace('<view class="lrh"><text class="lk">盈亏</text></view>', '<view class="lrh"><text class="lk">盈亏 · {{ld.basis}}</text><text>半屏 ⌃</text></view>')));
// 问583：问566（11-04 用户原话「红色圈住的，不要」，红圈＝报告页 AI 卡底部「出处 › …」行，台账问566 一并去 :245、:293 同类；提交 858a79c04）推翻 G05「出处 ›」。
//   断言照口径反向重钉：报告页不再有「出处 ›」行（AI 卡 src 行、亏损风险标题 rksec、卖还是压 rkSel 三处），反证＝任一处加回必红。
const noSrc = s => !/出处 ›/.test(s.rw) && !/'出处 › ' \+ item\.src/.test(s.rw) && !/data-k="rksec"/.test(s.rw) && !/data-k="\{\{'r' \+ rkSel\.k\}\}" bindtap="srcToggle"/.test(s.rw);
chk('N21 → 问566：报告页 AI 卡与亏损风险不再出「出处 ›」行', noSrc, sw('rw', t => t.replace('<text class="ais"></text>', "<text class=\"ais\">{{item.src ? '出处 › ' + item.src : ''}}</text>")));
chk('N21 → 问566 反证二：亏损风险标题加回「出处 ›」必红', noSrc, sw('rw', t => t.rg('<view class="rkh"><text class="lk">卖还是压　{{rkSel.tt}} 吨</text></view>', '<view class="rkh"><text class="lk">卖还是压　{{rkSel.tt}} 吨</text><text class="lnote" data-k="{{\'r\' + rkSel.k}}" bindtap="srcToggle">出处 ›</text></view>')));
// ── 09：说明性灰字、五环小点
chk('09 pending 不再出「业务经理已确认，你不用操作」（index.js、logic.js 同步）', s => !/你不用操作/.test(s.mj) && !/你不用操作/.test(s.ml), sw('mj', t => t + "\n'业务经理已确认，你不用操作'"));
chk('09 计划卡保留节点链 nodecard（规格 09 第 18 行：7 节点链 nodecard 组件沿用），myplan 页与 pg-myplan 同', s => /<nodecard steps="\{\{item\.chain\}\}" action="\{\{item\.action\}\}" bind:action="onCardAction" \/>/.test(s.mw) && /<nodecard steps="\{\{item\.chain\}\}"/.test(s.pm), sw('mw', t => t.replace(/<nodecard[^>]*\/>/, '')));
chk('09 pg-myplan 同样保留节点链', s => /<nodecard steps="\{\{item\.chain\}\}"/.test(s.pm), sw('pm', t => t.replace(/<nodecard[^>]*\/>/, '')));
// ── N17 看测算半屏：元 2 位＋千分位，与卡面一致（运行 calcCells 取值）
const runCalc = ra => { const m = { exports: {} }; new Function('module', 'exports', ra)(m, m.exports); return m.exports.calcCells({ costFen: 1234567, dayFen: 1610, accFen: 5000, markFen: 400000, perFen: 390000, diffFen: 10000, idleDays: 3, tons: 1 }); };
chk('N17 看测算半屏：每天占用 16.10、累计约 50.00、价格对照 4,000.00／3,900.00／+100.00', s => { const r = runCalc(s.ra); return r.cells[1].n === '16.10' && r.cells[2].n === '50.00' && r.cells2[0].v === '4,000.00' && r.cells2[1].v === '3,900.00' && r.cells2[2].v === '+100.00'; }, sw('ra', t => t.replace('yuan2(c.dayFen) : NA, v', 'yuan0(c.dayFen) : NA, v').replace('n: num(c.accFen) ? yuan2', 'n: num(c.accFen) ? yuan0').replace('v: num(c.markFen) ? yuan2', 'v: num(c.markFen) ? yuan0').replace('v: num(c.perFen) ? yuan2', 'v: num(c.perFen) ? yuan0').replace("'-') + yuan2(Math.abs", "'-') + yuan0(Math.abs")));
chk('09 看详情、状态标仍在（只删说明，不删入口）', s => /mp-pill/.test(s.mw) && /fulldoc/.test(s.mw), sw('mw', t => t.replace(/mp-pill/g, 'x')));
// ── W06
// ── W07
// ── W12
const ownerRow = k => s => /class="ows-r [^"]*"[^>]*><view class="ows-c"><\/view><text class="ows-m">/.test(s[k]);
// 问806（全站半屏右上都有关闭钮、宿主不再 hide-close）取代 W12 原「去右上×」：货主半屏现为 左侧单选圈 ＋ 底部「取消｜确定」，右上关闭钮由共用 sheet 给；断言收紧为「没有 hide-close 且保留取消／确定」
const ownerSheetTag = t => (t.match(/<sheet[^>]*show="\{\{ownerSheet\}\}"[^>]*>/) || [''])[0];
const ownerOkSheet = (k, kc) => s => { const tg = ownerSheetTag(s[k]); return !!tg && !/hide-close/.test(tg) && /bind:close="ownerCancel"/.test(tg) && /bindtap="ownerCancel"/.test(s[k]) && /bindtap="ownerOk"/.test(s[k]) && !!kc; };
chk('W12 提计划货主半屏已撤（问1300-12，出货单位只跟看板当前账）', s => !/ownerSheet|ownerOpen|ownbar/.test(s.pw) && !/ownerOpen\(|ownerOk\(|ownerCancel\(/.test(s.pj), sw('pw', t => t + '<sheet show="{{ownerSheet}}"></sheet>'));
chk('W12 入库导入：单位半屏已撤（问1300-12，单位只跟看板当前账）', s => !/ownerSheet/.test(s.iw) && !/ownerOpen|ownerPick/.test(s.iw), sw('iw', t => t + '<sheet show="{{ownerSheet}}"></sheet>'));
// 问897／问890续（227b29d8c）：hide-close 整个撤掉，sheet 组件不再有 hideClose 属性，右上关闭钮一律显示；钉「属性和 wx:if 都不存在、关闭钮无条件渲染」，反证＝把 hideClose 属性加回去必红
chk('W12 sheet 组件无 hideClose 属性，右上 ✕ 对所有半屏无条件渲染（问897）', s => !/hideClose/.test(s.sj) && !/hideClose/.test(s.sw) && /<view class="sheet-x" catchtap="onClose"/.test(s.sw), sw('sj', t => t + "\n    hideClose: { type: Boolean, value: false },"));
chk('d478 提计划：货主半屏方法已撤、改跟看板当前账', s => /_followBook\(\) \{/.test(s.pj) && !/ownerCancel|ownerOpen/.test(s.pj), sw('pj', t => t + '\n  ownerCancel() { this.setData({ ownerSheet: false }); },'));
// ── E04
chk('E04 未开票导出在分组标题行右端（glabel 同行，inv_todo）；已开票页独立行（inv_done）照定稿不动', s => /<view class="glabel glx"><text>[^\n]*<\/text><view class="xbtn[^"]*"[^>]*?catchtap="exportListX" data-k="inv_todo">/.test(s.vw) && /class="xrow"[^\n]*data-k="inv_done"/.test(s.vw), sw('vw', t => t.replace('data-k="inv_todo"', 'data-k="inv_x"')));
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K > 0 ? 1 : 0);
