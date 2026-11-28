// d1880 · 2026-10-15 C01～C07 页面结构（看源码，不跑页面）
// 2026-10-31 只换锚点，判据不变：任务12 aiask 去快捷钮／推荐行图标，原「存在」类断言换成「不存在」（只更严）
// 钉住：回答平铺在页面上（.acard.plain 无底、无阴影、无内边距、不套卡）；操作行四个小图标（复制、重答、有用、没用）；
//   等待只有一个品牌小点（不写「正在思考」）；输入时边缘光；发送键回答中变停止键；欢迎页胶囊按 suggest；
//   文稿面板（复制、展开、关闭）；没用抽屉；点自己的问题改了重问；字号 15/26、小标题 17/24；每块都有 .lite 降级帧（实色＋1px 线，无模糊无阴影）；
//   快捷钮 qk-* 彩色玻璃保留；不写说明性灰字
// 用法：node lab/d1880_aiask_c_structure.js
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const dir = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const X = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8'), S = fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8'), J = fs.readFileSync(path.join(dir, 'index.js'), 'utf8');
const rule = sel => { const re = new RegExp('(?:^|\\n)\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}'); const m = re.exec(S); return m ? m[1] : null; };
console.log('\n【d1880】C01～C07 页面结构');
// C01 不套气泡
const line = re => (S.split('\n').find(l => re.test(l)) || '');
const pl = line(/^\.acard\.plain/);
ok(/background:\s*none/.test(pl) && /box-shadow:\s*none/.test(pl) && /padding:\s*0/.test(pl) && /border:\s*none/.test(pl), 'C01 .acard.plain 无底、无框、无阴影、无内边距，降级帧同');
// 问1000 尾：旧判据（原文）ok(/item\.kind === 'answer' \|\| item\.kind === 'refused' \? 'plain'/.test(X), 'C01 回答与拒答都平铺')；依据 cf8f9dd2c（问203）把平铺类扩为 answer/refused/stepcard/carry，现判据是旧判据的超集且更严（四类缺一即红）
ok(/item\.kind === 'answer' \|\| item\.kind === 'refused' \|\| item\.kind === 'stepcard' \|\| item\.kind === 'carry' \? 'plain'/.test(X), 'C01 回答、拒答、步骤卡、接续都平铺（问203 cf8f9dd2c 加 stepcard／carry）');
// C02 数格在文字流里、粗体只给结论
ok(/class="ah"/.test(X) && /class="ap"/.test(X) && /class="bd/.test(X) === false || /g\.b \? 'bd'/.test(X), 'C02 段落、小标题、粗体分开摆');
// C07 字号行高
const ap = line(/^\.atx \.ap/), ah = line(/^\.atx \.ah/);
ok(ap && /font-size:\s*32rpx/.test(ap) && /line-height:\s*52rpx/.test(ap), 'C07 正文 15/26（32rpx/52rpx）');
ok(ah && /font-size:\s*32rpx/.test(ah) && /line-height:\s*48rpx/.test(ah), 'C07 小标题 17/24（32rpx/48rpx）');
// C03 等待小点、边缘光、停止键
// 问1000 尾：旧判据（原文）见下一行；依据 9eda0fe0e（问700 等待竖排）已删 wbr 三点胶囊，等待块改为 w7row 头像＋正在查询＋w7chain
// ok(/id="thinking"[^>]*><view class="wbr[^"]*"><view class="wbd"><\/view>.../, 'C03 等待只有呼吸三点胶囊（问067 用户通过，取代原单个品牌小点 .wdot），没有「正在思考」字样')
const THK = (X.split('\n').find(l => /id="thinking"/.test(l)) || '');
ok(/id="thinking"[^>]*><block wx:if="\{\{!retry\}\}"><view class="w7row"><view class="w7av[^"]*"><image class="w7ai" src="\/images\/ai-rig\/ai-head-ico\.png"/.test(THK) && /<text class="w7tt">\{\{waitSlow \? '仍在等待回复' : \(\(cmpWait \|\| wdeep\) \? waitText : '正在查询'\)\}\}<\/text><text class="w7sc">\{\{w7sec\}\} 秒<\/text>/.test(THK) && /class="w7chain"/.test(THK) && !/class="wdot"/.test(THK) && !/class="wbr/.test(X) && !/class="wbd/.test(X) && !/正在思考/.test(THK), 'C03 等待＝头像＋「正在查询」＋秒数＋逐步链（问700 9eda0fe0e 等待竖排，取代问067 呼吸三点胶囊），无 .wdot／.wbr／.wbd 残留、无「正在思考」字样');
// 2026-10-17：8ec907b4 N12 照定稿「等待边缘光」重画（535e4b10 外光层类名 gl→edgl），三层由 e1～e3 换成外柔光 gw、外光 edgl、描边环 rg，class 多了暂停态 paused
ok(/class="edge[^"]*"[^>]*wx:if="\{\{on && \(thinking \|\| typing\)\}\}"/.test(X) && !/class="gw"/.test(X) && /class="edgl"/.test(X) && /class="rg"/.test(X) && /<view class="rg"><view class="m"><view class="esp">/.test(X), 'C03 回答中有边缘光两层（问924：光带 rg＋晕光 edgl，各自 .m 遮罩层＋同一条 .esp，已无 gw）');
ok(/\.stp\b/.test(S) && /class="stp" wx:if="\{\{typing \|\| thinking\}\}"/.test(X) && /aria-label="\{\{typing \|\| thinking \? '停止' : '发送'\}\}"/.test(X), 'C03 回答中发送键变停止键');
ok(/stopAsk\(\)/.test(J) && /this\._rq = \(this\._rq \|\| 0\) \+ 1/.test(J), 'C03 停止＝放弃迟到的回答');
ok(/startType/.test(J) && /TYPE_MS/.test(J) && /typeBlocks/.test(J), 'C03 前端逐字（接口不流式，协议不变）');
// C04 欢迎页
ok(/wx:for="\{\{chips\}\}"/.test(X) && /class="gt"/.test(X) && /wx:if="\{\{!msgs\.length\}\}"/.test(X) || /class="welcome"/.test(X), 'C04 欢迎页一句问候＋胶囊');
ok(/suggest/.test(J) && /chips/.test(J), 'C04 胶囊来自服务端 suggest');
// 快捷钮彩色玻璃保留
// 问207 用户 10-31 令：图标快捷钮作废，原「.qp.qk-* 保留」改成「不存在」
ok(!/\.quick\b|\.qk-/.test(S) && !/qk-\{\{item\.key\}\}/.test(X), '问207 无图标快捷钮：.qp.qk-* 与 .quick 均已删');
// C05 文稿面板
ok(/class="panel/.test(X) && /bindtap="copyPanel"/.test(X) && /bindtap="togglePanel"/.test(X) && /bindtap="closePanel"/.test(X) && /bindtap="openPanel"/.test(X), 'C05 面板：打开、复制、展开、关闭');
ok(!/bindtap="exportMsg"/.test(X) && (X.match(/bindtap="exportPanel"/g) || []).length === 1 && /wx:if="\{\{panel\.ex\}\}" bindtap="openExport"/.test(X) && /ex: !!\(m\.tsig && m\.tbl\)/.test(J), 'C05 导出键只在有出账稿表数据的消息上出，只走既有 exportTbl 一条路（问085-c4 照定稿改，原「只复制」断言作废，换成更严的唯一入口断言）');
// C06 四小图标、抽屉、改了重问
// 2026-10-17 P85 改（问AI-补充 帧4 动作行）：改前 四个都是小图标 class="ic i-*"；改后 复制／重答／改了再问 是文字胶囊 class="pl"，有用／没用仍是小图标（aria-label 有用／没用）；四个原动作一个不少，另加 改了再问
// 问1000 尾：旧判据（原文）ok(['markGood','markBad'].every(ic i-*...) && ['copyMsg','retry','editAgain'].every(class="pl" ...), 'C06 操作行：复制、重答、改了再问（胶囊）＋有用、没用（小图标）')；依据 55bed12b9（问290余帧）改为线条图标、重答走 rtMenuTap、改了再问移到气泡下小笔 editAsk，现判据逐项钉死四图标＋小笔＋无旧胶囊
ok(/class="ic i-copy[^"]*"[^>]*bindtap="copyMsg"/.test(X) && /class="ic i-up[^"]*"[^>]*bindtap="markGood"/.test(X) && /class="ic i-down[^"]*"[^>]*bindtap="markBad"/.test(X) && /class="ic i-retry"[^>]*catchtap="rtMenuTap"/.test(X) && /class="mpen"[^>]*bindtap="editAsk"[^>]*aria-label="改了再问"/.test(X) && !/class="pl"[^>]*bindtap="(copyMsg|editAgain)"/.test(X) && /editAsk\(e\)/.test(J), 'C06 操作行：复制、有用、没用、重答（重新回答菜单）全是线条小图标；改了再问＝用户气泡下小笔 .mpen→editAsk（问290余帧 55bed12b9），文字胶囊 copyMsg／editAgain 已删');
ok(/class="sheet"/.test(X) && /bindtap="submitBad"/.test(X) && /wx:for="\{\{badReasons\}\}"/.test(X) || /class="rs/.test(X), 'C06 没用抽屉：原因＋提交');
ok(/bindtap="editMe"/.test(X) && !/bindtap="editGo"/.test(X) && !/<textarea class="eta"/.test(X) && /eding/.test(X), '补充6 点自己的问题回输入栏、气泡加金边，不再原位编辑框');
// 降级帧
// 问207：.chip 图标已删，其 lite 去色规则随之删除，.chip 无图标故无需 lite 规则
const lite = ['.wdot', '.edge', '.doc', '.panel', '.sheet', '.opt', '.bub'];
lite.forEach(c => ok(new RegExp('\\.page\\.v8\\.lite[^{]*' + c.replace('.', '\\.')).test(S), '降级帧：' + c + ' 有 .lite 规则'));
const liteRules = (S.match(/\.page\.v8\.lite[^{]*\{[^}]*\}/g) || []).join('\n');
// 2026-10-17：N12 定稿的降级帧是「.lite 静态柔边」——只有 .page.v8.lite .edge 这一条用内向 inset 阴影画静态柔边（不动、不模糊），别的降级规则照旧不许有阴影
// 问924 边缘光改法：降级帧改为单条柔带（不转、不虚化、不 display:none、不用 box-shadow），旧 inset 阴影写法作废
const EDGE_LITE = /\.page\.v8\.lite \.edge, \.page\.v8\.lite \.edge \.esp, \.page\.v8\.lite \.edge \.rg\{ animation:none; \}/;
// 问1000 尾：旧判据（原文）opacity:\.55 ——依据 5cc7f5a14（问924 四修，lite 回预览源 g924m.js：opacity .37、淡出宽 26/26/25/26rpx）；现判据多钉四边淡出宽与 edgl 不画
ok(EDGE_LITE.test(S) && /\.page\.v8\.lite \.edge \.rg\{ filter:none; opacity:\.37; \}/.test(S) && /\.page\.v8\.lite \.edge \.edgl\{ display:none; \}/.test(S) && /left\/26.5rpx 100%[^;]*right\/26rpx 100%[^;]*top\/100% 26rpx[^;]*bottom\/100% 25rpx/.test(S) && !/\.page\.v8\.lite \.edge \.(rg|m)\{[^}]*display:none/.test(S), '降级帧：边缘光单条柔带仍在（不 display:none，无虚化，opacity .37，四边淡出宽 26/26/25/26rpx；晕光层 edgl 降级时不画）');
ok(EDGE_LITE.test(liteRules) && !/backdrop-filter:\s*(blur|saturate)/.test(liteRules) && !/box-shadow:\s*[^n;][^;]*;/.test(liteRules.replace(EDGE_LITE, '').replace(/box-shadow:\s*none/g, '')), '降级帧：无模糊、无阴影（边缘光的静态柔边除外）');
// 不写说明性提示语
ok(!/点这里|你可以|试试问|提示：|温馨/.test(X.replace(/<!--[\s\S]*?-->/g, '')), '不写说明性灰字');
// 闻喜库
ok(/getRole\(\) === 'wenxi'/.test(J) && /问 AI 未对闻喜库开放/.test(J), '闻喜库没有 AI（原样保留）');
console.log('\n' + (bad ? '❌ 失败 ' + bad : '✅ 全部通过'));
process.exit(bad ? 1 : 0);
