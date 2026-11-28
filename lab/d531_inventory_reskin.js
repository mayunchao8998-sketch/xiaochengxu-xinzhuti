// d531 · 23 号换皮 inventory（预览 23-inventory）：深玻璃首屏＋数格、搜索下并排两键、额度数格、行/批次数格、读取失败淡红条。
// 不加字段、不加步骤，文案原样。（10-04 待办 T07）
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const D = path.join(__dirname, '..', 'miniprogram', 'pages', 'inventory');
const wx = fs.readFileSync(path.join(D, 'index.wxml'), 'utf8'), ss = fs.readFileSync(path.join(D, 'index.wxss'), 'utf8');
const L = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'utils', 'lite.js'), 'utf8');
const rule = sel => { const m = ss.match(new RegExp('(^|\\n)' + sel.replace(/[.]/g, '\\.') + ' ?\\{[^}]*\\}')); return m ? m[0] : ''; };
console.log('【d531】inventory 换皮');
ok(/backdrop-filter/.test(rule('.hero')) && !/252,249,242/.test(rule('.hero')), '首屏：深玻璃（模糊＋灰青底），不再是米黄卡');
const f1 = wx => /<view class="hgc"[^>]*><text class="hgk">库存占用（元）<\/text><text class="hgv">[^<]*<\/text>(<text class="sttag sq"[^>]*>\{\{ucSeal\}\}<\/text>)?<\/view>[\s\S]*<text class="hgk cd cd-stock">规格<\/text>/.test(wx) && !/hsub">库存占用/.test(wx); ok(f1(wx), '库存占用／规格＝数格，没有「·」串（10-10 随 K 路 49756f66：库存占用标签内可带单位领导截止标 ucSeal）');
// 问1104-15 重钉：问1044（1aa9f4589）把并排操作合进胶囊、问1093-25（7228e9a78）去文字加线性图标——两键仍并排在同一 btnrow，判据不变，仅类名／图标节点随之更新
const rowRe = w => /<view class="btnrow gcap full">\s*<view class="gcap-b lookuplite" wx:if="\{\{!kw\}\}" bindtap="openLookup"><text class="zs gi"><\/text>对清单批量查<\/view>\s*<view class="gcap-b expbtn" bindtap="exportCard"><text class="zdl gi"><\/text>导出现货图<\/view>/.test(w) && !/class="exprow"/.test(w);
ok(rowRe(wx), '搜索下并排两键：对清单批量查｜导出现货图');
ok(!rowRe(wx.replace('<view class="gcap-b expbtn"', '<view class="exprow"><view class="gcap-b expbtn"')) && !rowRe(wx.replace('class="btnrow gcap full"', 'class="btnrow"')), '反证 并排两键：拆成 exprow／丢掉同行容器 → 红');
ok(/class="err" wx:if="\{\{error\}\}"><view class="edot"><\/view><text>\{\{error\}\}<\/text>/.test(wx) && /rgba\(178,74,56/.test(rule('.err')), '读取失败：淡红玻璃条＋红点，文案取 error 原句');
const f2 = wx => /<view class="cgc"><text class="cgk">存货占用（万元）<\/text><text class="cgv">\{\{cap\.stockWan\}\}<\/text><\/view>/.test(wx) && !/cgv">\{\{cap\.\w+\}\} 万元/.test(wx) && /capt">可用额度<text wx:if="\{\{!cap\.unavailable\}\}">（万元）<\/text>/.test(wx) && /<view class="cgc" wx:if="\{\{cap\.hasDirect\}\}"><text class="cgk">直发未回款（万元）<\/text><text class="cgv">\{\{cap\.directWan\}\}<\/text>/.test(wx) && !/capfoot/.test(wx); ok(f2(wx), '额度脚注＝数格，已预付／已用仍受 unavailable 闸，直发仍受 hasDirect 闸');
const f3 = wx => /rgk">进价（元\/吨）/.test(wx) && /rgk">约（件）<\/text><text class="rgv">\{\{sp\.pieces\}\}<\/text>/.test(wx) && /rgk">金额/.test(wx) && /rgk">未计价/.test(wx) && !/>·</.test(wx); ok(f3(wx), '规格行：进价／约／金额／未计价＝数格，无「·」');
// 10-18 402e5b35（问085 做偏项按定稿预览落地）：超卖说明句是解释性灰字，按规矩换成数格（标签在上、单位进标签）；旧句不得回来
const f4 = wx => /<view class="rgrid rgrid3" wx:if="\{\{sp\.isOver\}\}"><view class="rgc"><text class="rgk">入库（吨）<\/text><text class="rgv">\{\{sp\.inQ\}\}<\/text><\/view><view class="rgc"><text class="rgk">出库（吨）<\/text><text class="rgv">\{\{sp\.outQ\}\}<\/text><\/view><view class="rgc"><text class="rgk">超卖（吨）<\/text><text class="rgv neg">\{\{sp\.over\}\}<\/text><\/view><\/view>/.test(wx) && !/账实不符请核对/.test(wx); ok(f4(wx), '超卖行＝入库／出库／超卖三格数格（标签在上、单位进标签），旧说明句不回来');
const f5 = wx => /bdate">入库日[\s\S]*brk">库龄（天）<\/text><text class="brv \{\{item\.age >= ageWarnDays \? 'old' : ''\}\}">[\s\S]*brk">原（吨）[\s\S]*brk">剩（吨）/.test(wx) && !/class="bmid"|class="bbot"|bgk"/.test(wx); ok(f5(wx), '批次：入库日／库龄／原／剩（问968H 起左标右数行）；老库龄仍标 old');
ok(/class="oth" wx:for="\{\{item\.others\}\}"/.test(wx) && !/oi > 0 \? ' · '/.test(wx), '同直径其他定尺：逐项，无「·」串');
console.log('\n不加字段／步骤，不动老绑定');
ok(/bindtap="\{\{ucView \? 'noop' : 'openBatch'\}\}"/.test(wx), '行点击绑定原样（d490）');
ok(/bindtap="openLookup"/.test(wx) && /bindtap="exportCard"/.test(wx), '批量查／导出绑定原样');
ok(/canvas[^>]*id="stockCv"|id="stockCv"/.test(wx), 'canvas 导出画布仍在');
ok(/10-04 待办 T07（23 inventory）/.test(wx + ss), '带「10-04 待办 T07」标记');
ok(!/cap-hint|hint/.test(wx.replace(/placeholder/g, '')), '没新写说明性提示语');
console.log('\n退回返修（审核 10-04）：.lite＋失败骨架');
const js = fs.readFileSync(path.join(D, 'index.js'), 'utf8');
ok(/^<view class="[^"\n]*\bpage \{\{lite \? 'lite' : ''\}\}[^"\n]*"/.test(wx) && /lite: false/.test(js) && /utils\/lite\.js/.test(js) && /benchmarkLevel/.test(L) && /b < 20/.test(L), '.lite 根类允许版本作用域，低端机判据不变（10-10 随 Pb 路 P082/P084 b12411a3：判据挪到 utils/lite.js，benchmarkLevel<20 取值不变）');
// 问062-站-inventory 预览通过：hero 改青瓷，.lite 降级帧同为青瓷渐变、无模糊（替换 #5C6A6C 深玻璃）
ok(/\.lite \.hero\{[^}]*rgba\(92,170,172,\.34\)[^}]*rgba\(66,146,150,\.17\) 52%[^}]*[; ]backdrop-filter:none[^}]*-webkit-backdrop-filter:none/.test(ss) && !/\.lite \.hero\{[^}]*#5C6A6C/.test(ss), '.lite 青瓷头＝标准青瓷渐变 无模糊');
ok(/\.lite \.searchbar,\.lite \.btnrow \.lookuplite,\.lite \.btnrow \.expbtn,\.lite \.cap,\.lite \.house,\.lite \.sheet\{[^}]*#FAF8F4[^}]*var\(--sand-6\)[^}]*box-shadow:none[^}]*[; ]backdrop-filter:none[^}]*-webkit-backdrop-filter:none/.test(ss), '.lite 搜索／按钮行／额度／库房卡／批次半屏＝#FAF8F4＋1px var\(--sand-6\) 无模糊无阴影');
ok(/\.lite \.err\{[^}]*[; ]backdrop-filter:none/.test(ss) && /\.lite \.skb\{[^}]*background:#/.test(ss), '.lite 失败条／骨架实色');
ok(/<view class="err" wx:if="\{\{error\}\}"><view class="edot"><\/view><text>\{\{error\}\}<\/text><\/view>/.test(wx) && !/下拉重试/.test(wx + js), '失败条文案仍是 error 原句，没新写「下拉重试」');
ok(/<block wx:if="\{\{error\}\}"><view class="skb sk1"><\/view><view class="skb sk2"><\/view><\/block>/.test(wx) && /wx:if="\{\{staleAt && !loading && !error\}\}"/.test(wx), '规格23：首次失败骨架两块；旧数据另标截至，不和失败态混用');
// 反证（问1000/审核 d531）：五条改写后的断言，各把对应标记改回旧样，必须变红（ok 打出 ❌）；原样仍须绿
console.log('\n反证：撤掉标记，断言必须变红');
const redIf = (name, f, mut) => { const r = f(mut(wx)); const o = f(wx); ok(o === true && r === false, '反证 ' + name + '：原样绿、撤掉后红'); };
redIf('库存占用／规格数格', f1, s => s.replace('<text class="hgk cd cd-stock">规格</text>', '<text class="hgk">规格</text>'));
redIf('额度脚注（万元）', f2, s => s.replace('存货占用（万元）', '存货占用'));
redIf('规格行 进价（元/吨）', f3, s => s.replace('rgk">进价（元/吨）', 'rgk">进价'));
redIf('超卖三格', f4, s => s.replace('rgrid rgrid3', 'rgrid'));
redIf('批次 库龄（天）', f5, s => s.replace('brk">库龄（天）', 'brk">库龄'));
console.log(bad ? '\n❌ ' + bad + ' 项不过' : '\n全部通过');
process.exit(bad ? 1 : 0);
