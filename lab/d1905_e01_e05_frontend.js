// d1905 · 2026-10-16 E01/E05 问 AI 页面接线（静态核对页面源码，同 d1892 的做法）
//   1 回答消息里带 tsig / files / pick / cfm
//   2 表格卡导出钮只在带签名且有表时出现；点了调 exportTable，传的是回答里的同一份 tbl 和 tsig
//   3 选单卡点「导出 N 张」调 exportDo 传 kind 与 orderIds；到货表确认卡点「确认导出」传 confirmed:true，取消不调接口
//   4 文件卡：日期段／行数用数格（nmg），打开用 openDocument
//   5 .lite 降级帧都有；没有解释性灰字（页面新增块里没有 wx:if 的说明段）
// 撤修反证：把 exportTable 传的表改成别的、确认卡不带 confirmed、去掉 .lite，套件必须变红
const fs = require('fs'), path = require('path');
const K = require('./d1900_common');
const { ok } = K;
const B = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const rd = f => fs.readFileSync(path.join(B, f), 'utf8');
function suite(tag, js, wx, css) {
  ok('1', /tsig: d\.tsig \|\| '', ttl: d\.ttl \|\| ''/.test(js) && /files: d\.file \? \[d\.file\] : \[\]/.test(js) && /pick: d\.pick && Array\.isArray\(d\.pick\.items\) && d\.pick\.items\.length \?/.test(js) && /cfm: d\.confirm \|\| null/.test(js), tag + '1 回答消息带 tsig／files／pick／cfm');
  const ttr = (wx.match(/<view class="ttr"[^>]*>([\s\S]*?)<\/view>/) || [])[0] || '';
  ok('2', /item\.tsig && item\.tbl\.length && item\.ttl/.test(wx) && /askFull\('exportTable', \{ table: m\.tbl, cols: Object\.keys\(\(m\.tbl \|\| \[\]\)\[0\] \|\| \{\}\), tsig: m\.tsig, title: m\.ttl/.test(js), tag + '2 表格卡导出钮条件与请求体（标题用服务端下发的 ttl；问869 起另带 cols 列序）');
  ok('2b', /<text class="ttn">\{\{item\.ttl\}\}<\/text>\s*<text class="excap/.test(ttr) && ttr.indexOf('bindtap="exportTbl"') > ttr.indexOf('class="ttn"') && !/class="exr[^"]*"[^>]*bindtap="exportTbl"/.test(wx) && /\.ttr\{[^}]*justify-content:space-between/.test(css) && /\.excap\{[^}]*flex:none/.test(css), tag + '2b 标题行：左表名、「导出 Excel」在同一行右端，不再另起一行');
  ok('3', /askFull\('exportDo', \{ kind: m\.pick\.kind, orderIds: ids \}\)/.test(js) && /askFull\('exportDo', \{ kind: m\.cfm\.kind, confirmed: true/.test(js) && /cfmCancel\(e\) \{ const i = this\.msgIdx\(e\); if \(i >= 0\) this\.setData\(\{ \['msgs\[' \+ i \+ '\]\.cfm\.state'\]: 'cancel' \}\); \}/.test(js), tag + '3 勾选导出／确认导出请求体，取消不调接口');
  const ft = (js.match(/  fileTap\(e\) \{[\s\S]*?\n  \},\n/) || [])[0] || '';
  ok('4', /<view class="nmg" wx:if="\{\{f\.period\}\}">\s*<view class="nmc" wx:if="\{\{f\.period\}\}"><text class="nmk">日期段<\/text><text class="nmv fp">/.test(wx) && /<view class="fsb">\{\{f\.rows\}\} 行<\/view>/.test(wx), tag + '4 文件卡用数格');
  ok('4b', /data-mode="open" bindtap="fileTap">打开</.test(wx) && /data-mode="save" bindtap="fileTap">下载</.test(wx), tag + '4b 打开、下载两个钮传不同的 mode');
  ok('4c', /if \(!save\) \{ wx\.openDocument\(\{[^}]*showMenu: BR\.menuOf\(f\)/.test(ft) && /const menuOf = f => !!\(f && f\.dx\);/.test(rd('brief187.js')) && /typeof wx\.saveFileToDisk === 'function'\) \{\s*wx\.saveFileToDisk\(/.test(ft) && /else if \(canDoc\) \{\s*wx\.openDocument\(\{[^}]*showMenu: true/.test(ft), tag + '4c 打开＝openDocument 预览；下载＝saveFileToDisk，没有它就 openDocument 带菜单另存');
  ok('5', /\.lite \.fcd\{/.test(css) && /\.lite \.fb\{/.test(css) && (m => !!m && /min-height:88rpx/.test(m[0]) && !/background|border|box-shadow|backdrop-filter/.test(m[0]))(css.match(/\n\.excap\{[^}]*\}/)), tag + '5 三处降级：.fcd／.fb 有 .lite 帧；导出钮 .excap 问164 起是无底纯文字（热区 88、无底无框无阴影无模糊），基础帧即降级帧');
}
(() => {
  console.log('\n【d1905】E01/E05 页面接线');
  const js = rd('index.js'), wx = rd('index.wxml'), css = rd('index.wxss');
  suite('', js, wx, css);
  ok('6', ['pickTap', 'pickAll', 'pickGo', 'cfmCancel', 'cfmGo', 'exportTbl', 'fileTap'].every(n => js.indexOf('  ' + n + '(e) {') >= 0 && wx.indexOf('bindtap="' + n + '"') >= 0), '6 七个点击处理都在页面里且 wxml 都绑了');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, f) => {
    const b0 = K.badN(), log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { f(); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  rev('导出传别的表', () => suite('', js.replace("{ table: m.tbl, cols:", "{ table: [], cols:"), wx, css));
  rev('确认卡不带 confirmed', () => suite('', js.replace('kind: m.cfm.kind, confirmed: true', 'kind: m.cfm.kind'), wx, css));
  rev('下载也走预览', () => suite('', js.replace("if (typeof wx.saveFileToDisk === 'function') {", "if (false) {").replace("showMenu: true, fail", "showMenu: false, fail"), wx, css));
  rev('导出钮挪回表格上方另起一行', () => suite('', js, wx.replace('<view class="ttr">', '<view class="exr">'), css));
  rev('去掉 .lite', () => suite('', js, wx, css.replace('.lite .fcd{', '.xx .fcd{')));
  rev('导出钮加回实底（.excap 套底）', () => suite('', js, wx, css.replace('\n.excap{ position:relative;', '\n.excap{ background:#ECE8E1; position:relative;')));
  K.done('d1905');
})();
