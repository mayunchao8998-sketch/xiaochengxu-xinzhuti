// d532 · 23 号换皮 import（页标题「一键导入」）：选择文件玻璃卡＋两胶囊、读取失败淡红条、对账/识别/完成数串改数格。
// 不加字段、不加步骤，文案原样。失败/结果未明是系统弹窗（js），不画。（10-04 待办 T07）
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const D = path.join(__dirname, '..', 'miniprogram', 'pages', 'import');
const wx = fs.readFileSync(path.join(D, 'index.wxml'), 'utf8'), ss = fs.readFileSync(path.join(D, 'index.wxss'), 'utf8');
const L = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'utils', 'lite.js'), 'utf8');
const rule = sel => { const m = ss.match(new RegExp('(^|\\n)' + sel.replace(/[.]/g, '\\.') + ' ?\\{[^}]*\\}')); return m ? m[0] : ''; };
console.log('【d532】import 换皮');
ok(/backdrop-filter/.test(rule('.pick')) && !/dashed/.test(rule('.pick')), '选择文件区：玻璃卡，不再虚线框');
ok(/\{\{fileName \? '重新选择' : '选择文件'\}\}/.test(wx) && /bindtap="choose"/.test(wx) && /bindtap="choosePic">拍照识别报价单/.test(wx), '「选择文件」「拍照识别报价单」两胶囊，绑定原样');
ok(/linear-gradient\(180deg,#5E785E/.test(rule('.pd')) && /box-shadow/.test(rule('.plink')), '选择文件＝绿胶囊，拍照识别＝白玻璃胶囊');
ok(/class="err" wx:if="\{\{error\}\}"><view class="edot"><\/view><text>\{\{error\}\}<\/text>/.test(wx) && /rgba\(178,74,56/.test(rule('.err')), '读取失败：淡红玻璃条＋红点，原句');
for (const k of ['out', 'inn']) {
  ok(new RegExp('gk">一致（组）</text><text class="gv">\\{\\{reconResult\\.' + k + '\\.matched\\.length\\}\\}</text>[\\s\\S]*gk">疑似同车[\\s\\S]*wx:if="\\{\\{reconResult\\.' + k + '\\.cust\\.length\\}\\}"><text class="gk">客户存货').test(wx), '对账（' + k + '）：一致…疑似同车…客户存货＝数格，客户存货仍受 cust 闸');
  ok(new RegExp('gk">台账合计（吨）[\\s\\S]*gk">差额（吨）</text><text class="gv">\\{\\{reconResult\\.' + k + '\\.summary\\.diff\\}\\}</text>').test(wx), '对账（' + k + '）：台账／系统合计、差额＝数格');
}
ok(/gk">识别自<\/text><text class="gv">\{\{fileName\}\}[\s\S]*gk">共<\/text><text class="gv">\{\{priceRows\.length\}\} 行/.test(wx), '识别确认：识别自／共 N 行＝数格');
ok(/gk">车<\/text><text class="gv nb">\{\{result\.created\}\}[\s\S]*gk">吨<\/text><text class="gv nb">\{\{result\.weight\}\}/.test(wx), '导入完成：车／吨＝数格');
ok(!/>\s*·\s*<|<\/text> · <text/.test(wx.replace(/\{\{[^}]*\}\}/g, 'X').replace(/<text class="n2l">[^<]*<\/text>/g, '')) && !/组 · 库房/.test(wx), '上述位置没有「·」串回潮（规格行 n2l 的「规格 · 件数」不在本批）');
console.log('\n不加字段／步骤，不动老绑定');
ok(/cursor-spacing="100"/.test(wx) && (wx.match(/<input[^>]*cursor-spacing="100"/g) || []).length === 4, "输入框 cursor-spacing 四处不变");
ok(/bindtap="confirmOcr"/.test(wx) && /bindtap="confirm"/.test(wx) && /bindtap="doRecon"/.test(wx) && /bindtap="goInventory"/.test(wx), '核对入库／确认导入／开始对账／去库存页 绑定原样');
ok(/10-04 待办 T07（23 import）/.test(wx + ss), '带「10-04 待办 T07」标记');
console.log('\n退回返修（审核 10-04）：.lite');
ok(/\.lite \.plink\{[^}]*background:#FFFFFF[^}]*1rpx solid var\(--sand-6\)[^}]*box-shadow:none[^}]*[; ]backdrop-filter:none[^}]*-webkit-backdrop-filter:none/.test(ss), '.lite 白胶囊＝白底 #FFFFFF＋细描边，无阴影无模糊');
const js = fs.readFileSync(path.join(D, 'index.js'), 'utf8');
ok(/^<view class="[^"\n]*\bpage \{\{lite \? 'lite' : ''\}\}[^"\n]*"/.test(wx) && /lite: false/.test(js) && /utils\/lite\.js/.test(js) && /benchmarkLevel/.test(L) && /b < 20/.test(L), '.lite 根类允许版本作用域，低端机判据不变（10-10 随 Pb 路 P082/P084 b12411a3：判据挪到 utils/lite.js，benchmarkLevel<20 取值不变）');
ok(/\.lite \.pick,\.lite \.card,\.lite \.glist\{[^}]*#FAF8F4[^}]*var\(--sand-6\)[^}]*box-shadow:none[^}]*[; ]backdrop-filter:none[^}]*-webkit-backdrop-filter:none/.test(ss), '.lite 选文件卡／结果卡／分组列表＝#FAF8F4＋1px var\(--sand-6\) 无模糊无阴影');
ok(/\.lite \.pd\{[^}]*background:#5A7358[^}]*box-shadow:none/.test(ss), '.lite 绿胶囊实色');
ok(/\.lite \.err\{[^}]*#F1DAD4[^}]*[; ]backdrop-filter:none[^}]*-webkit-backdrop-filter:none/.test(ss), '.lite 失败条实色');
console.log('\n退回返修二（审核 04091e1退回，10-04）：完成卡、对账分组列表、玻璃分组行');
ok(/\.done \{ text-align: left/.test(ss) && /\.dng\{ justify-content:flex-start; \}/.test(ss) && /\.dng \.gc \+ \.gc\{[^}]*border-left:1rpx solid/.test(ss) && /\.dng \.gv\{ font-size:var\(--fs-3\); \}/.test(ss), '完成卡：左对齐、两格中间细分隔线、数字约 32rpx');
['out', 'inn'].forEach(sd => {
  ok(new RegExp('<view class="glist" wx:if="\\{\\{reconResult\\.' + sd + '\\.ledgerOnly\\.length[^"]*suspect\\.length\\}\\}">').test(wx) && ['ledgerOnly', 'systemOnly', 'detailDiff', 'suspect'].every(k => wx.indexOf('<view class="grow" wx:for="{{reconResult.' + sd + '.' + k + '}}"') > 0) && !new RegExp('class="card" wx:for="\\{\\{reconResult\\.' + sd).test(wx), sd + '：四类差异并成一张分组列表（不再各自一张卡）');
  ok(new RegExp('class="ng"><view class="gc"><text class="gk">一致[\\s\\S]*?class="glist"').test(wx), sd + '：一致／疑似／客户存货计数仍是数格，在分组列表上方');
});
ok(['库房有、系统没有', '系统有、库房没有', '同日同车、明细不同', '疑似同一车、车牌或日期对不上'].every(t => wx.split(t).length - 1 >= 2), '四类原文不变');
ok((wx.match(/class="card gfl"/g) || []).length === 2 && /bindchange="onPriceDate"/.test(wx) && /bindinput="onSpreadOcr"/.test(wx) && /bindinput="onSpread"/.test(wx) && /\.gfl \.field \+ \.field\{[^}]*border-top/.test(ss), '生效日期／价差：玻璃分组行（两处），绑定不动');
ok(/\.lite \.pick,\.lite \.card,\.lite \.glist\{/.test(ss), '.lite 覆盖分组列表');
ok((wx.match(/<view class="/g) || []).length > 0 && (wx.match(/<view\b/g) || []).length === (wx.match(/<\/view>/g) || []).length, 'view 标签配平');
console.log(bad ? '\n❌ ' + bad + ' 项不过' : '\n全部通过');
process.exit(bad ? 1 : 0);
