// 演练 d2623 · 问085-z 甲第三轮：aiask 页补渲查出的做偏项（问AI 欢迎帧／回答三卡／出处半屏／今天先办／我的数／P84／间距六处）。
// 2026-10-31 只换锚点，判据不变：任务12 aiask 去快捷钮／推荐行图标，原「存在」类断言换成「不存在」（只更严）
// 每项一条断言＋撤修反证（把被测文本改回旧样子，断言必须变红）；只更严、不放宽。
const { rd, ok, done } = require('./d2590_lib');
const wxml = rd('pages/aiask/index.wxml'), css = rd('pages/aiask/index.wxss'), js = rd('pages/aiask/index.js');
const AT = rd('pages/aiask/aitoday.js'), SN = rd('pages/aiask/aisnap.js'), doc = require('fs').readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/ai/doc.js'), 'utf8');
const t = (name, f, txt, undo) => { ok(!!f(txt), name); ok(!f(undo(txt)), name + ' · 反证：撤修后变红'); };
// 2026-11-07 问700 旧演练重钉：欢迎块类名由 welcome 改 welcome w7、胶囊行 .chips 改三入口 .w7ents＋试着问问 .w7try；判据不变（欢迎态不夹输入栏、推荐行无图标），1b 再加「试着问问」行内也无图标
// 2026-11-21 问AI 页外观定稿（11-13）后欢迎块类名回 welcome、推荐行改 .chh＋.chips.tk 滚动行：锚点跟上，判据不变
const welcome = s => (s.match(/<view class="welcome"[\s\S]*?<view class="sgent"/) || [''])[0];
// 1 问AI 欢迎帧
// 问583：问555（045330837，输入条抬到键盘上沿）在 .foot 上加了 style 键盘抬高，只换锚点、判据不变：style 只点名放行这一种写法
const FOOT1A = /<view class="foot"(?: style="\{\{kbH \? 'bottom:' \+ \(kbH \+ 8\) \+ 'px' : ''\}\}")? wx:if="\{\{!msgs\.length \|\|/;
t('1a 欢迎态输入栏不在气泡与胶囊之间，而在底部 .foot（欢迎态也渲染）', s => welcome(s).length > 0 && !/is="inbar"/.test(welcome(s)) && FOOT1A.test(s), wxml, s => s.replace('<view class="chh"', '<template is="inbar" data="{{input}}" />\n      <view class="chh"'));
t('1a 问583 · 欢迎态（!msgs.length）照旧渲染 .foot', s => FOOT1A.test(s), wxml, s => s.replace('wx:if="{{!msgs.length || msgs[msgs.length - 1].kind', 'wx:if="{{msgs.length && msgs[msgs.length - 1].kind'));
// 问207 用户 10-31 令：胶囊图标（.cic-*／chipIc／cic-{{item.ic}}）整体删除，原「必须有」改成「必须没有」，反证＝加回去必须红
t('1b 问207 推荐行无图标：wxss 无 .cic-*', s => !/\.cic-[a-z]+/.test(s), css, s => s + '\n.page.v8 .chip .cic-box{ background:url("data:image/svg+xml;base64,AA") }');
t('1b 问207 推荐行无图标：js 无 chipIc／ic 映射', s => !/chipIc/.test(s), js, s => s + '\nfunction chipIc(c){}  /* ic: chipIc(c) */');
t('1b 问207 推荐行无图标：wxml 无 cic-{{item.ic}}', s => !/cic-\{\{/.test(s) && !/<view class="ci /.test(s), wxml, s => s.replace('<text class="cl">{{item.label}}', '<view class="ci cic-{{item.ic}}"></view><text class="cl">{{item.label}}'));
const tryBlk = s => (s.match(/<view class="chh"[\s\S]*?<view class="sgent"/) || [''])[0];
t('1b 问700 试着问问各条无图标（.chh＋.chips 块内无 w7ic／ci／cic-，且块能取到、含推荐条 .chip）', s => tryBlk(s).length > 0 && /class="chip"/.test(tryBlk(s)) && !/w7ic|class="ci |cic-/.test(tryBlk(s)), wxml, s => s.replace('<text class="cl">{{item.label}}', '<view class="w7ic w7ic-box"></view><text class="cl">{{item.label}}'));
// 2 回答三卡
// 2026-10-29 问168（用户「开工」：选项换 pick-list）＋问164：旧追问胶囊 .fw／.fwx 已删，下一步选项由 <pick-list> 挂在动作行之后；断言改为：pick-list 在动作行之后、wxml 不再残留 fw／fwx 胶囊。
t('2a 下一步选项 pick-list 在动作行之后，旧追问胶囊 fw／fwx 不再有', s => s.indexOf('<pick-list wx:if="{{item.done && item.pk && item.kind !== \'stepcard\'}}"') > s.indexOf('class="acts ris"') && s.indexOf('class="acts ris"') > 0 && !/class="(?:nlw )?fwx?[ "]/.test(s) && !/class="fw fin"/.test(s), wxml, s => s.replace('<pick-list wx:if="{{item.done && item.pk', '<view class="nlw fwx"></view><pick-list wx:if="{{item.done && item.pk').replace(/(<pick-list wx:if="\{\{item\.done && item\.pk[^>]*>)/, '').replace('<view class="acts ris"', '<pick-list wx:if="{{item.done && item.pk && item.kind !== \'stepcard\'}}" pk="{{item.pk}}" /><view class="acts ris"'));
t('2b 进度卡：计划／审批／出库步骤＋去原单', s => /class="prg fin"/.test(s) && /去原单 <text class="zf"><\/text>/.test(s), wxml, s => s.replace('class="prg fin"', 'class="zz"'));
t('2b progOf 只给计划类回答，步骤状态优先取服务端', s => /function progOf/.test(s) && /myplan/.test(s) && /prog: progOf\(d\)/.test(s), js, s => s.replace('prog: progOf(d)', ''));
t('2c 表格卡每行「出处 ›」（两处表格都有）＋ openRowSrc', s => (s.match(/class="tbs" wx:if/g) || []).length >= 2, wxml, s => s.replace(/<text class="tbs" wx:if[^\n]*?出处 <text class="zf"><\/text><\/text>/g, ''));
t('2c openRowSrc 行自带来源开半屏，否则去原页', s => /openRowSrc\(e\)/.test(s) && /this\.goOrigin\(e\)/.test(s), js, s => s.replace('openRowSrc(e)', 'openRowX(e)'));
t('2c 行出处热区外扩到 ≥88', s => /\.tbs::after\{[^}]*top:-24rpx; bottom:-24rpx/.test(s), css, s => s.replace('top:-24rpx; bottom:-24rpx; }\n.tbs.sp', 'top:0; bottom:0; }\n.tbs.sp'));
// 3 出处半屏键值行
t('3 出处半屏＝键值行 批次／原单／原行／数量', s => ['批次', '原单', '原行', '数量'].every(k => new RegExp('class="srkk">' + k + '<').test(s)), wxml, s => s.replace('class="srkk">原行<', 'class="srkk">行<'));
t('3 数量吨 3 位', s => /x\.t\.toFixed\(3\) \+ ' 吨'/.test(s), js, s => s.split("x.t.toFixed(3) + ' 吨'").join('x.t.toFixed(1)'));
// 4 今天先办
t('4a 去掉橙色数字角标（wxml 无 .ebd，view 的 badge 恒空）', s => !/class="ebd"/.test(s), wxml, s => s.replace('<view class="ear">', '<text class="ebd">{{item.badge}}</text><view class="ear">'));
// 2026-10-29 问164 规格第 33 行：待批／库存入口并成文字入口「图标＋名称＋›，有数时名称后跟数」——数回来了，但是 .ebn 纯文字数（无橙色角标底）；断言＝view 算 entryBadge、wxml 用 .ebn 且无 .ebd、.ebn 无底无边。
t('4a view 算 entryBadge（有数时名称后跟数）', s => /badge: entryBadge\(e, m\)/.test(s) && !/badge: ''/.test(s), AT, s => s.replace('badge: entryBadge(e, m)', "badge: ''"));
t('4a 数是纯文字 .ebn（无橙色 .ebd 角标、无底）', s => /class="ebn" wx:if="\{\{item\.badge\}\}"/.test(s) && !/class="ebd"/.test(s), wxml, s => s.replace('<text class="ebn"', '<text class="ebd"'));
t('4a .ebn 无底无边无阴影', s => /\.ebn\{[^}]*\}/.test(s) && !/\.ebn\{[^}]*(?:background|border|box-shadow)/.test(s), css, s => s.replace('.ebn{ flex:0 0 auto;', '.ebn{ background:#F5A25D; flex:0 0 auto;'));
t('4b 去掉每卡多出的「N 件」', s => !/nText/.test(s), AT, s => s.replace('n: nOf(t),', "n: nOf(t), nText: '1 件',"));
t('4b wxml 无 .tcn', s => !/class="tcn"/.test(s), wxml, s => s.replace('<view class="tcw"', '<text class="tcn">{{item.nText}}</text><view class="tcw"'));
t('4c 按钮文案按去向（去定价 ›；问439／444 起不再有「查看失败任务」），不再一律去办', s => /pricing: '去定价'/.test(s) && !/查看失败任务/.test(s) && /btnOf\(t\.go\)/.test(s), AT, s => s.replace('btnOf(t.go)', "'去办'"));
t('4d 库管入库四步＋物采询价三步', s => /arrival: \{ names: \['到货', '拍单据', '填数', '入库确认'\], stuck: 1 \}/.test(s) && /inquiry: \{ names: \['发询价', '收报价', '选定'\], stuck: 1 \}/.test(s), AT, s => s.replace("arrival:", "arrivalx:"));
{ const m = require('../miniprogram/pages/aiask/aitoday.js'); const c = m.cardsOf([{ go: 'arrival', n: 1, label: 'a' }, { go: 'pricing', n: 1, label: 'b' }]);
  ok(c.some(x => x.steps && x.steps.length === 4) && c.some(x => x.btn === '去定价') && c.every(x => x.nText === undefined), '4 运行：arrival 出 4 步、pricing 出「去定价」、无 nText'); }
// 5 我的数
const deadCss = (s, re) => !new RegExp(re + '(?![\\w-])[^{}]*\\{').test(s.replace(/\/\*[\s\S]*?\*\//g, ''));
// 问1000 尾 ④：依据 问439／440 去「我的数」，样式随功能删除；旧判据原文留作注释，新判据＝这些类在 aiask wxss 里不得存在（只许更严），反证＝把一条死规则加回即红
// 旧判据原文：t('5a 两个小组件并排（.wgs flex 不换行）', s => /\.wgs\{[^}]*display:flex;/.test(s) && !/\.wgs\{[^}]*flex-wrap:wrap/.test(s), css, s => s.replace('.page.v8 .mnv .wgs{ margin-top:32rpx; display:flex; }', '.page.v8 .mnv .wgs{ margin-top:32rpx; display:flex; flex-wrap:wrap; }'));
t('5a 问1000尾 .wgs 在 aiask wxss 不得存在（反证：加回 .wgs 规则即红）', s => deadCss(s, '\\.wgs'), css, s => s + '\n.page.v8 .mnv .wgs{ margin-top:32rpx; display:flex; }');
// 问1000 尾 ④：依据 问439／440 去「我的数」，样式随功能删除；旧判据原文留作注释，新判据＝这些类在 aiask wxss 里不得存在（只许更严），反证＝把一条死规则加回即红
// 旧判据原文：t('5b 3 个数格一行（.wgg flex、.wgc 等分、不换行）', s => /\.wgg\{[^}]*display:flex/.test(s) && /\.wgc\{[^}]*flex:1/.test(s) && !/\.wgg\{[^}]*flex-wrap:wrap/.test(s), css, s => s.replace('.wgg{ display:flex;', '.wgg{ display:flex; flex-wrap:wrap;'));
t('5b 问1000尾 .wgg／.wgc 在 aiask wxss 不得存在（反证：加回 .wgg 规则即红）', s => deadCss(s, '\\.(wgg|wgc)'), css, s => s + '\n.wgg{ display:flex; margin-top:8rpx; }');
// 6 P84
t('6a 出处半屏各类型图标 .sri-*', s => ['doc', 'plan', 'order', 'out', 'in', 'invoice'].every(k => new RegExp('\\.srr \\.sri-' + k + '\\{[^}]*data:image/svg').test(s)), css, s => s.replace('.srr .sri-out{', '.srr .sri-outx{'));
t('6a wxml 带 sri-{{kind}}', s => /class="sri sri-\{\{item\.kind \|\| 'doc'\}\}"/.test(s), wxml, s => s.replace('sri sri-', 'sru sri-'));
t('6b 销项发票补税率（前端字段＋云端抽取）', s => /\['taxRate', '税率'\]/.test(s), SN, s => s.replace("['taxRate', '税率'], ", ''));
t('6b doc.js saleInvoice 抽 taxRate', s => /taxRate: mark\('taxRate'/.test(s), doc, s => s.replace("taxRate: mark('taxRate'", "taxRateX: mark('taxRate'"));
// 7 间距六处
// 2026-10-29 问164（去卡片）：双胶囊入口并成文字入口——无底、最小高 88（热区）、相邻入口左内距 32（段距）、横排不换行。旧值 112／内边距 32／gap 24 随胶囊底作废。
t('7a 文字入口 热区 88／入口间距 32／无底不换行', s => /\.ents\{[^}]*display:flex;[^}]*align-items:stretch/.test(s) && !/\.ents\{[^}]*flex-wrap/.test(s) && /\.ent\{[^}]*min-height:88rpx[^}]*background:transparent/.test(s) && /\.ent \+ \.ent\{[^}]*padding-left:32rpx/.test(s), css, s => s.replace('min-height:88rpx; box-sizing:border-box; display:flex; align-items:center; padding:0 16rpx 0 0; background:transparent;', 'min-height:72rpx; box-sizing:border-box; display:flex; align-items:center; padding:0 16rpx 0 0; background:transparent;').replace('.ent + .ent{ padding-left:32rpx;', '.ent + .ent{ padding-left:16rpx;'));
t('7b 气泡行高 1.3～1.4（44/32）', s => /\.bub\{max-width:80%;[^}]*font-size:32rpx; line-height:44rpx;/.test(s), css, s => s.replace('color:#1f5a5c; font-size:32rpx; line-height:44rpx;', 'color:#1f5a5c; font-size:32rpx; line-height:48rpx;'));
// 2026-10-29 问185 用户「输入框太粗了」→ 定单行高 96rpx、圆角 48、＋无底图标热区 88；基线 120→96，判据仍是精确等值，并加圆角、加号热区。
t('7c 输入栏 96（圆角 48）', s => /\.bar\{ min-height:96rpx;[^}]*border-radius:48rpx;/.test(s) && /\.plusb\{[^}]*width:88rpx; height:88rpx;/.test(s), css, s => s.replace('.bar{ min-height:96rpx;', '.bar{ min-height:120rpx;'));
// 2026-10-29 问184／问173：快捷钮去玻璃底、只剩 48 图标＋字，钮宽 152／间距 24 不变；行高 88 保热区，.dockq 实高 124。
// 问207 用户 10-31 令：快捷钮整体作废，7d 两条改成「无 .quick 规则、无 hasq 抬高」，反证＝加回去必须红
t('7d 问207 无快捷钮：wxss 无 .quick .qp／.qi 规则', s => !/\.quick\b/.test(s), css, s => s + '\n.quick .qp .qi{width:48rpx;height:48rpx;}');
t('7d 问207 底栏无「让出快捷钮行」抬高规则', s => !/\.page\.hasq/.test(s) && /\.dockq \.aigen\{ height:28rpx; \}/.test(s), css, s => s + '\n.page.hasq .foot{ bottom:calc(160rpx + env(safe-area-inset-bottom)); }');
// 2026-10-29 问164／问183：动作行文字钮无底，热区由 ::after 居中补到 88（高 88、纵向居中），行距 24 横向 16，钮右距 32 大于两侧外扩 16，不互叠。
t('7e 动作行热区 ≥88（.pl 64＋::after 居中 88；行距 24；钮距 32＞外扩 16 不互叠）', s => /\.pl::after\{[^}]*left:-8rpx; right:-8rpx; top:50%; height:88rpx; min-height:88rpx; margin-top:-44rpx/.test(s) && /\.pl\{[^}]*height:64rpx[^}]*margin-right:32rpx/.test(s) && /\.page\.v8 \.acts\{ gap:24rpx 16rpx;/.test(s) && /\.page\.v8 \.acts \.pl, \.page\.v8\.lite \.acts \.pl\{ height:88rpx;/.test(s), css, s => s.replace('.page.v8 .acts{ gap:24rpx 16rpx;', '.page.v8 .acts{ gap:16rpx;').replace('top:50%; height:88rpx; min-height:88rpx; margin-top:-44rpx;', 'top:50%; height:64rpx; min-height:64rpx; margin-top:-32rpx;'));
// 2026-10-29 问164：提醒小组件去卡框＝无底无内边距，并排等分，间距 32；单个时占满（取代 .one 半宽）。
// 问1000 尾 ④：依据 问439／440 去「我的数」，样式随功能删除；旧判据原文留作注释，新判据＝这些类在 aiask wxss 里不得存在（只许更严），反证＝把一条死规则加回即红
// 旧判据原文：t('7f 小组件无底并排：间距 32、等分、无卡内边距', s => /\.wgs \.wg \+ \.wg\{ margin-left:32rpx; \}/.test(s) && /\.wg\{ flex:1; min-width:0; \}/.test(s) && !/\.wgs?(?: \.wg)?\{[^}]*(?:padding|background|box-shadow|border-radius)/.test(s) && /\.page\.v8 \.mnv \.wgs\{ margin-top:32rpx; display:flex; \}/.test(s), css, s => s.replace('.wgs .wg + .wg{ margin-left:32rpx; }', '.wgs .wg + .wg{ margin-left:16rpx; }').replace('.wg{ flex:1; min-width:0; }', '.wg{ flex:1; min-width:0; padding:32rpx; }'));
t('7f 问1000尾 .wg 在 aiask wxss 不得存在（含 .wgs .wg + .wg；反证：加回 .wg 规则即红）', s => deadCss(s, '\\.wg'), css, s => s + '\n.wg{ flex:1; min-width:0; }');
t('6b 税率只供对照：不标黄、不带入、不计带入格数', s => /taxRate'\) return \{[^}]*info: true/.test(s) && /if \(x\.info\) return;/.test(s), SN, s => s.replace('if (x.info) return; ', ''));
// 青瓷约束：新增图标不带实心色块底
ok(!/\.cic-[a-z]+\{[^}]*background(?:-color)?:\s*#[0-9a-fA-F]{3,6}/.test(css), 'K 系列：新增胶囊图标无实心色块底');
done('d2623');
