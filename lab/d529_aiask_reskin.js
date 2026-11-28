// d529 · 23 号换皮 aiask（预览 23-aiask）：用户气泡着色玻璃、AI 气泡无色玻璃、额度琥珀条、失败淡红重试胶囊、主动建议入口；
// 字段、占位、cursor-spacing、全部 JS 处理器零变化，闻喜库零接入。（10-04 待办 T07）
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
const wx = rd('index.wxml'), ss = rd('index.wxss'), js = rd('index.js'), jj = JSON.parse(rd('index.json'));
const rule = sel => { const m = ss.match(new RegExp('(^|\\n)' + sel.replace(/[.]/g, '\\.') + '\\{[^}]*\\}')); return m ? m[0] : ''; };
console.log('【d529】aiask 换皮');
console.log('\n① 皮肤');
const bub = rule('.bub');
// 问062-站-aiask-1 用户令「预览通过」(2026-10-18)：用户气泡改标准青瓷染色玻璃，深绿灰实底作废
ok(/rgba\(92,170,172,\.34\)[^;]*rgba\(66,146,150,\.17\) 52%[^;]*rgba\(255,255,255,\.40\)/.test(bub) && !/#5E785E|#486048|#2F2A22/.test(bub), '用户气泡：标准青瓷染色玻璃（问062-站-aiask-1，替换 10-04 深绿灰底）');
const bubLast = (ss.match(/(^|\n)\.bub\{[^}]*\}/g) || []).pop() || '';   // aiask 样式去重：旧层的 color 已删，最终生效的是 C06 灰玻璃层（实际渲染 var(--ink)，与改前一致）
ok(/color:#1f5a5c/.test(bubLast) && !/color:#fff/i.test(bubLast), '用户气泡文字＝深青 #1f5a5c，青瓷底不配白字（问062-站-aiask-1）');
// 2026-10-15 C04 改：欢迎态图标里放的是品牌小人静图（ai-mascot），不再是 ✦；仍无光晕、无会动的小人
// 2026-10-17 审核：N10（8ec907b4 头像动效，已定预览）图标里换成躯干＋头两张图（/images/ai-rig），仍无光晕
// 2026-10-18 集成合并修复：问085-c1 返工稿取代 P83 的光球，欢迎态复原为 .gico>.mk>tor+hd 两图（外包 .horb 保留）；仍无 halo/herorig、.gico 玻璃规则仍在
ok(/<view class="gico"><view class="mk"><image class="tor" src="\/images\/ai-rig\/ai-torso\.png" mode="aspectFit"><\/image><image class="arm" src="\/images\/ai-rig\/ai-arm\.png" mode="aspectFit"><\/image><image class="hd" src="\/images\/ai-rig\/ai-head\.png" mode="aspectFit"><\/image><\/view><\/view>/.test(wx) && !/class="halo|class="herorig/.test(wx) && /backdrop-filter/.test(rule('.gico')), '欢迎态：玻璃图标＋✦，不再是光晕＋小人');
ok(/^<view class="[^"\n]*\bpage \{\{lite \? 'lite' : ''\}\}[^"\n]*"/.test(wx.replace(/^(?:<import [^>]*\/>\s*|<wxs\b[\s\S]*?<\/wxs>\s*)+/, '')) && /require\('\.\.\/\.\.\/utils\/lite\.js'\)\.lite\(\)/.test(js) && /lite: false/.test(js), '.lite：根节点挂 lite，允许版本作用域类，onLoad 走统一 utils/lite.js 判');
ok(/\.lite \.bub\{[^}]*box-shadow:none/.test(ss) && /\.lite \.acard\{[^}]*#FAF8F4[^}]*backdrop-filter:none/.test(ss) && /\.lite \.gico\{[^}]*backdrop-filter:none/.test(ss) && /\.lite \.sug\{[^}]*#FAF8F4/.test(ss), '.lite 降级帧：气泡／AI 卡／图标／推荐卡 实色去 blur 去投影');
const ac = rule('.acard');
ok(/rgba\(255,255,255,\.52\)/.test(ac) && /backdrop-filter/.test(ac), 'AI 气泡：更透的无色玻璃');
const qt = rule('.quotatip');
ok(/--warnfg/.test(qt) && /rgba\(150,96,31/.test(qt), '额度条：琥珀玻璃');
ok(!/\.quotatip\.warn/.test(ss), '预警／用完两态同一皮（无单独 .warn 规则）');
const rt = rule('.rt');
// 问063-站-aiask-17 预览通过：失败重试胶囊改次要白玻璃（V2-17），不再是淡红底
ok(/color:#3E5A4A/.test(rt) && /border-radius:999rpx/.test(rt) && /rgba\(252,252,250,\.92\)/.test(rt) && !/rgba\(178,74,56/.test(rt), '失败重试：次要白玻璃胶囊（问063-站-aiask-17，替换淡红底）');
ok(/10-04 待办 T07/.test(ss) && /10-04 待办 T07/.test(js + wx), '新写处带「10-04 待办 T07」标记');
console.log('\n② 主动建议入口');
ok(jj.usingComponents['ai-entry'] === '/components/ai-entry/index', 'json 注册 ai-entry');
ok(/<view class="sgent" wx:if="\{\{role\}\}"><ai-entry for="\{\{role\}\}" \/><\/view>/.test(wx), '欢迎态里挂入口，for 取本地岗位');
// 2026-10-24 审核合并：L320 在欢迎区之前的 wnote 卡里也用了 <block wx:else>，切片结束点改为欢迎区之后第一个 wx:else；判据不变
const wel = wx.slice(wx.indexOf('class="welcome"'), wx.indexOf('<block wx:else>', wx.indexOf('class="welcome"')));
ok(wel.indexOf('class="sugs"') < wel.indexOf('class="sgent"') && wel.indexOf('class="sgent"') > 0, '入口在三条推荐问题之后');
ok(/<block wx:else>[\s\S]*<\/block>/.test(wx) && wx.split('ai-entry').length === 2, '只挂一处（对话态不挂）');
ok(/role: r0 === 'wenxi' \? '' : \(r0 \|\| ''\)/.test(js), '闻喜库岗位置空：入口不渲染');
ok(/boot\(\) \{\n[^\n]*\n[^\n]*setData\(\{ role:/.test(js) && /idGuard\(\)[\s\S]*this\.boot\(\)/.test(js), '换身份走 idGuard→boot 重取岗位');
console.log('\n③ 不加字段／步骤、旧约束不动');
// 2026-10-25 红基线（致红 2cb39c64 问088 L316 反馈追加：qb-fin 输入条带 160）：160 的个数 13→14，计数仍是精确等号，每个 input 仍须带 cursor-spacing。
// 2026-10-24：旁问半屏的输入条（问088 L336）也带 160，共 13；并加严：页内每个 input 都必须带 cursor-spacing；根节点前允许 import／wxs 声明行（问088 c88 合入）
ok((wx.match(/<input[^>]*cursor-spacing="160"/g) || []).length === 14 && /cursor-spacing="20"/.test(wx) && (wx.match(/<input[^>]*>/g) || []).every(x => /cursor-spacing="\d+"/.test(x)), 'cursor-spacing：草稿表 11 个＋纠错抽屉正确值 1 个＋旁问条 1 个＋反馈追加条 1 个＝14 个，输入条 20 不变，且每个 input 都带 cursor-spacing');
ok(['onDraftSpec','onDraftCell','onDraftCar','onDraftField','onDraftSales','onDraftSubmit','onDraftAgain','tapQuick','retry','copyMsg','markGood','newChat','send'].every(h => wx.indexOf('bind' + (h === 'send' ? 'tap="send"' : 'tap="' + h + '"')) >= 0 || wx.indexOf('="' + h + '"') >= 0), '关键处理器仍在 wxml 里');
ok(!/hint|提示语/.test(wx.slice(wx.indexOf('sgent'), wx.indexOf('sgent') + 200)), '入口处无说明性文字');
ok(/\.hero\{[^}]*justify-content:center/.test(ss) && /\.gt\{[^}]*text-align:center/.test(ss), '欢迎态：图标和标题水平居中（审核 db23647 过后小改）');
ok(/\.gl\{[^}]*text-align:center/.test(ss), '欢迎态：副标题 .gl 居中（审核 e6f6bd0 过后小改）');
console.log(bad ? '\n❌ ' + bad + ' 项不过' : '\n全部通过');
process.exit(bad ? 1 : 0);
// P084 Codex0003§二7：降级判定统一走 utils/lite.js（低端 b<20 与安卓都在里面判），页面 js 只认统一调用
