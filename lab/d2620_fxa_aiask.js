// 演练 d2620 · 问085-z 甲：aiask 七项补齐（N12 边缘光、N15 旧会话时间、C05 文稿面板、y5 F03 描边、P82 我的数、P88 lite、N16 帧5 三格）。
// 每项：现状断言＋撤修反证（把修法在内存里改回去，同一断言必须变红）。只读源码、不改文件。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const { rd, rule, ok, done } = require('./d2590_lib');
const t = (name, f, txt, undo) => { ok(!!f(txt), name); ok(!f(undo(txt)), name + ' · 反证：撤修后变红'); };
const css = rd('pages/aiask/index.wxss'), xml = rd('pages/aiask/index.wxml'), js = rd('pages/aiask/index.js'), his = require('fs').readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/ai/history.js'), 'utf8');

// ── 1 N12 等待边缘光
t('N12-1 边缘光转盘用 .esp，不再借四角星 .sp（clip-path 泄漏）', s => /<view class="m"><view class="esp"><\/view><\/view>/.test(s) && !/class="edge[^"]*"[^\n]*<view class="sp">/.test(s), xml, s => s.replace(/class="esp"/g, 'class="sp"'));
t('N12-2 .edge .esp 无 clip-path，且四角星 .sp 的 clip-path 还在', s => !/clip-path/.test(rule(s, '.edge .esp')) && /\.sp\{[^}]*clip-path:\s*polygon/.test(s), css, s => s.replace(/(\.edge \.esp\{)/, '$1clip-path:polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%);'));
t('N12-3 问924：光带与晕光同一条 conic 同一转速 6s linear（无各自时长、无反向）、呼吸 2.8s', s => /\.edge \.esp\{[^}]*animation:espin 6s linear infinite/.test(s) && !/animation-duration:(11|15)s/.test(s) && !/animation-direction:reverse/.test(s) && /ebrl 2\.8s/.test(s), css, s => s.replace(/espin 6s/, 'espin 4.6s'));
// 问1000 尾：依据 72751ef5a（问844 流光盖顶栏，z 由 19 改 31）与 aad1748c5（问924）；原「在输入条与快捷键之下 z=19」作废，现判据钉死 31 并禁止落到 19 或 ≥32，比旧判据更严
// 旧判据原文：t('N12-4 边缘光在输入条与快捷键之下（.edge z-index 19）', s => /\.edge\{[^}]*z-index:\s*19/.test(s), css, s => s.replace(/(\.edge\{[^}]*)z-index:\s*19/, '$1z-index:21'));
t('N12-4 问844 边缘光盖在顶栏之上（.edge z-index 31，顶栏 30），仍在半屏遮罩 40／面板 41 之下', s => /\.edge\{[^}]*z-index:\s*31/.test(s) && !/\.edge\{[^}]*z-index:\s*(19|3[2-9]|[4-9]\d)/.test(s), css, s => s.replace(/(\.edge\{[^}]*)z-index:\s*31/, '$1z-index:21'));

// ── 2 N15 旧会话时间
t('N15-1 云端每轮存真时间 ts（毫秒）', s => /ts:\s*Date\.now\(\)/.test(s), his, s => s.replace(/ts:\s*Date\.now\(\)/, ''));
const mk = src => { const m = src.match(/const bjParts[\s\S]*?\n}\n/); if (!m) return null; try { return new Function(m[0] + ';return stampOf;')(); } catch (e) { return null; } };
const st = mk(js), now = Date.UTC(2026, 9, 18, 6, 0);
ok(!!st, 'N15-2 stampOf 可取出');
if (st) {
  ok(st(undefined, now) === null && st('x', now) === null && st(0, now) === null, 'N15-3 旧存档没有时间＝不显示、不编造');
  ok(st(now - 3600e3, now).bub === '' && st(now - 3600e3, now).full === '今天 13:00', 'N15-4 今天：气泡不标，分隔写「今天 HH:MM」（北京时间）');
  ok(st(now - 86400e3, now).bub === '昨天 14:00', 'N15-5 昨天 HH:MM');
  ok(st(now - 5 * 86400e3, now).bub === '10-13 14:00', 'N15-6 更早 MM-DD HH:MM');
  ok(st(Date.UTC(2026, 9, 17, 16, 30), now).lab === '今天', 'N15-7 北京日期跨零点按北京时间算（UTC 16:30 已是北京次日）');
}
t('N15-8 打开历史时按相邻两轮是否跨天出日期分隔，AI 气泡带 stamp', s => /dv: st && prevDay && prevDay !== st\.day \? st\.full : ''/.test(s) && /stamp: st \? st\.bub : ''/.test(s), js, s => s.replace(/stamp: st \? st\.bub : ''/, "stamp: ''"));
t('N15-9 wxml 有日期分隔与时间戳节点', s => /class="dvd" wx:if="\{\{item\.dv\}\}"/.test(s) && /class="tsp" wx:if="\{\{item\.stamp\}\}"/.test(s), xml, s => s.replace(/class="tsp" wx:if="\{\{item\.stamp\}\}"/, 'class="tsp" wx:if="{{false}}"'));
t('N15-10 分隔与时间戳样式 8 的倍数、无「·」', s => /\.dvd\{[^}]*margin:32rpx 0 8rpx/.test(s) && /\.tsp\{[^}]*margin:0 0 8rpx/.test(s), css, s => s.replace(/\.dvd\{[^}]*\}/, '.dvd{}'));

// ── 3 C05 文稿面板
// 问1000 尾：依据 0ee7c5ad2（问385 G1 返修，在途半屏 panel.tr 加进 ptb 的 wx:if）；原判据 wx:if 只写 panel.tbv.rows.length，现判据逐字钉含 !(panel.tr && !panel.full) 的完整条件，更严
// 旧判据原文：t('C05-1 面板明细走四列对齐表（品种／吨数／单价／金额由表头取值），不再用「·」串', s => /class="tb ptb" wx:if="\{\{panel\.tbv\.rows\.length\}\}"/.test(s) && /wx:for="\{\{panel\.tbv\.head\}\}"/.test(s) && /wx:if="\{\{panel\.rows\.length && !panel\.tbv\.rows\.length\}\}"/.test(s), xml, s => s.replace(/class="tb ptb"/, 'class="tb ptb zz"').replace('panel.tbv.head', 'panel.rows'));
t('C05-1 面板明细走四列对齐表（表头由 panel.tbv.head 取值），在途半屏（panel.tr 非全屏）改走自己的计划单列表，无表时才退回 .lst 行，不再用「·」串', s => /class="tb ptb" wx:if="\{\{panel\.tbv\.rows\.length && !\(panel\.tr && !panel\.full\)\}\}"/.test(s) && /wx:for="\{\{panel\.tbv\.head\}\}"/.test(s) && /wx:if="\{\{panel\.rows\.length && !panel\.tbv\.rows\.length\}\}"/.test(s), xml, s => s.replace(/class="tb ptb"/, 'class="tb ptb zz"').replace('panel.tbv.head', 'panel.rows'));
t('C05-2 openPanel 带 tbv 与行数 nrow', s => /tbv: \(m\.tbv && m\.tbv\.rows[\s\S]*aiText\.tblView\(m\.tbl\)\) \|\| null, nrow:/.test(s), js, s => s.replace(/nrow:/, 'nrow0:'));
// 2026-11-02 问469：合计数格下的「出处 ›」（.gs＋openCellSrc）整个删除，改钉为不存在；反证＝把它加回 wxml 则红
t('C05-3 合计数格下面不再有「出处 ›」（问469 已删：wxml 无 openCellSrc、无可点 .gs）', s => !/openCellSrc/.test(s) && !/class="gs"[^>]*bindtap/.test(s), xml, s => s + '<view class="gs" wx:if="{{g.src.length}}" data-id="{{panel.id}}" data-g="{{gi}}" bindtap="openCellSrc">出处 ›</view>');
t('C05-4 半屏头部副标题：只留「数据截至」一格（去「行数」，Fable 11-01 裁），不限全屏', s => /class="psub" wx:if="\{\{panel\.readAt\}\}"/.test(s) && !/class="psub"[^\n]*(nrow|行数)/.test(s) && !/psub[^\n]*·/.test(s), xml, s => s.replace('class="psub" wx:if="{{panel.readAt}}"', 'class="psub" wx:if="{{panel.nrow || panel.readAt}}"'));
ok(/\.psi \+ \.psi\{[^}]*border-left/.test(css), 'C05-5 两小项之间一道竖线，不用「·」');

// ── 4 y5 F03
// 换钉（问088 L327 输入条终态，提交 7b31760e／c392f18d）：输入栏左钮 .snapb／.snapi 已由「＋」半屏取代并作死样式清掉，原「描边 #9566BE」无处可画；
//   现钉：wxss 与 wxml 都不留 .snapi／.snapb，旧蓝灰 #516180 全页不再留（F03 紫在「＋」半屏拍照／拍单据行的落法待审核裁，见交回报告）
t('F03 输入栏左钮 .snapi／.snapb 已随 L327 收进「＋」，页面不留旧蓝灰 #516180 与半截描边规则', s => !/\.snapi\b|\.snapb\{/.test(s) && !/#516180/.test(s) && !/snapi|class="snapb/.test(xml) && /class="plusb/.test(xml), css, s => s + '\n.snapi{ border:4rpx solid #516180; }');

// ── 5 P82
// 问164（二、我的数：提醒小组件＝小标题＋数格，无底）：两个小组件仍同一行两列，列间改 32rpx（8 的倍数、同页边），.wgs 是 flex 行；wg 带点击属性后开标签不再是裸 class
// 问1000 尾：依据 74741f6d3（问439／440／444 去「我的数」页签与页面）；.wgs／.wg／mv 已从 wxml 删净，改钉「不得复现」，撤修串=加回一行即红
// 旧判据原文：t('P82-1 两个小组件同一行两列（.wgs 内并排，各自 .wg，flex 行，列间 32rpx）', s => /<view class="wgs \{\{mv\.io && note \? '' : 'one'\}\}"[^>]*>\s*<view class="wg" wx:if="\{\{mv\.io\}\}"[^>]*>(?:(?!<view class="wgs)[\s\S])*?<view class="wg" wx:if="\{\{note\}\}">/.test(s) && /\.wgs \.wg \+ \.wg\{ margin-left:32rpx/.test(css) && /\.page\.v8 \.mnv \.wgs\{[^}]*display:flex/.test(css), xml, s => s.replace(/<\/view>\s*<view class="wg" wx:if="\{\{note\}\}">/, '</view></view><view class="wgs"><view class="wg" wx:if="{{note}}">'));
t('P82-1 问439 去「我的数」：wxml 不再有 .wgs／.wg 两小组件行（原「两个小组件同一行两列」随功能删除）', s => !/class="wgs|class="wg"|mv\.io/.test(s), xml, s => s.replace('<block wx:if="{{seg !== \'today\'}}">', '<block wx:if="{{seg !== \'today\'}}"><view class="wgs"><view class="wg" wx:if="{{mv.io}}"></view></view>'));
const deadCss = (s, re) => !new RegExp(re + '(?![\\w-])[^{}]*\\{').test(s.replace(/\/\*[\s\S]*?\*\//g, ''));
// 问1000 尾 ④：依据 问439／440 去「我的数」，样式随功能删除；旧判据原文留作注释，新判据＝这些类在 aiask wxss 里不得存在（只许更严），反证＝把一条死规则加回即红
// 旧判据原文：t('P82-1b 反证：列间距被改成非 8 倍数必红', s => /\.wgs \.wg \+ \.wg\{ margin-left:32rpx/.test(s), css, s => s.rg('.wgs .wg + .wg{ margin-left:32rpx', '.wgs .wg + .wg{ margin-left:30rpx'));
t('P82-1b 问1000尾 .wgs／.wg 在 aiask wxss 不得存在（反证：把 .wgs .wg + .wg 规则加回即红）', s => deadCss(s, '\\.(wgs|wg)'), css, s => s + '\n.wgs .wg + .wg{ margin-left:32rpx; }');
const mo = (() => { const m = js.match(/const mcOrder = [^\n]*/); try { return m && new Function(m[0] + ';return mcOrder;')(); } catch (e) { return null; } })();
// 问1000 尾：依据 74741f6d3（问439）mcOrder 随我的数删除；原 ok(!!mo,'P82-2 mcOrder 可取出') 作废。下面 P82-3 的 if (mo) 分支现为空转，保留不删
// 旧判据原文：ok(!!mo, 'P82-2 mcOrder 可取出');
t('P82-2 问439 去「我的数」：index.js 不再有 mcOrder 叠卡排序', s => !/const mcOrder\b/.test(s), js, s => s + '\nconst mcOrder = (c) => c;');
if (mo) { const cs = [{ key: 'a' }, { key: 'b' }, { key: 'c' }]; ok(mo(cs, 'a').map(x => x.key).join('') === 'bca' && mo(cs, '').map(x => x.key).join('') === 'abc' && mo(cs, 'c').map(x => x.key).join('') === 'abc', 'P82-3 展开的卡排到叠卡最下，其余保持原序，收起复原'); }
// 问1000 尾：依据 74741f6d3（问439）；原 mcs 渲染随我的数删除，改钉不得复现（反证：wxml 里加回 mcs 循环即红）
// 旧判据原文：t('P82-4 叠卡渲染用 mcs，展开点选后重排', s => /wx:for="\{\{mcs\}\}"/.test(s) && /mcs: mcOrder\(this\.data\.mv\.cards, open\)/.test(js), xml, s => s.replace('{{mcs}}', '{{mv.cards}}'));
t('P82-4 问439 去「我的数」：wxml 不再用 mcs 叠卡渲染、js 不再有 mcs: mcOrder', s => !/wx:for="\{\{mcs\}\}"/.test(s.x || '') && !/mcs: mcOrder/.test(s.j || ''), { x: xml, j: js }, s => ({ x: s.x + '<view wx:for="{{mcs}}"></view>', j: s.j }));
// 问164：展开数格 .scg 改成无底的 flex 行（默认 nowrap），三格各 flex:1 1 0 且 min-width:0，一行不折；不得再出现 flex-wrap:wrap
// 问1000 尾 ④：依据 问439／440 去「我的数」，样式随功能删除；旧判据原文留作注释，新判据＝这些类在 aiask wxss 里不得存在（只许更严），反证＝把一条死规则加回即红
// 旧判据原文：t('P82-5 展开数格一行三格（不折行）：.scg 为 flex 行且不 wrap，.scc 等分可收缩', s => /\.scg\{[^}]*display:\s*flex/.test(s) && !/\.scg\{[^}]*flex-wrap:\s*wrap/.test(s) && /\.scc\{[^}]*flex:\s*1 1 0[^}]*min-width:\s*0/.test(s), css, s => s.replace('.scg{ display:flex;', '.scg{ display:flex; flex-wrap:wrap;'));
t('P82-5 问1000尾 .scg／.scc 在 aiask wxss 不得存在（反证：把 .scg 规则加回即红）', s => deadCss(s, '\\.(scg|scc)'), css, s => s + '\n.scg{ display:flex; }');
t('P82-6 眼睛图标是眼形（SVG），不是椭圆线框', s => /\.ey\{[^}]*data:image\/svg\+xml;base64/.test(s) && !/\.ey\{[^}]*border-radius:50%/.test(s), css, s => s.replace(/\.ey\{[^\n]*\n/, '.ey{ width:40rpx; height:24rpx; border:3rpx solid #555; border-radius:50%; }\n'));
// 问1000 尾 ④：依据 问439／440 去「我的数」，样式随功能删除；旧判据原文留作注释，新判据＝这些类在 aiask wxss 里不得存在（只许更严），反证＝把一条死规则加回即红
// 旧判据原文：t('P82-7 小组件数字照定稿 40rpx 不折行；320pt 窄屏降到 32rpx 仍不折行', s => /\.wgs \.wgn\{[^}]*font-size:\s*40rpx[^}]*white-space:\s*nowrap/.test(s) && /max-width:340px\)\{[\s\S]*?\.wgs \.wgn\{ font-size:32rpx/.test(s), css, s => s.replace('.wgs .wgn{ font-size:32rpx; }', ''));
t('P82-7 问1000尾 .wgn 在 aiask wxss 不得存在（含 320pt 窄屏 .wgs .wgn；反证：把窄屏规则加回即红）', s => deadCss(s, '\\.wgn'), css, s => s + '\n@media (max-width:340px){ .wgs .wgn{ font-size:32rpx; } }');
// 2026-10-26 问149-2 改钉：旧「AI 说 ✦」标签随新稿去掉（行内只留圆球、问句、右箭头）；新判据＝.say 行内无 .sayk／.sayst／「AI 说」字样，且圆球 .sayo、问句 .sayq、箭头 .ear 俱在、样式里无 .sayk／.sayst 死规则；反证＝把标签加回即红
// 问1000 尾：依据 74741f6d3（问439）；原「标签已去（问149-2），行内只留圆球＋问句＋箭头」随整块「AI 说」行删除，现钉整块不得复现
// 旧判据原文：t('P82-8 「AI 说」标签已去（问149-2），行内只留圆球＋问句＋箭头', s => { const a = s.indexOf('class="say"'), r = s.slice(a, s.indexOf('class="wgs', a)); return a > 0 && !/sayk|sayst|AI 说/.test(r) && /class="sayo"/.test(r) && /class="sayq"/.test(r) && /class="ear"/.test(r) && !/\.sayk\{|\.sayst\{/.test(css); }, xml, s => s.replace('<text class="sayq">', '<text class="sayk">AI 说<text class="sayst"> ✦</text></text><text class="sayq">'));
t('P82-8 问439 去「我的数」：「AI 说」行（.say／.sayk／.sayst）已从 wxml 删净', s => !/class="say"|sayk|sayst|AI 说/.test(s), xml, s => s + '<view class="say"><text class="sayk">AI 说</text></view>');
// 问1000 尾 ④：依据 问439／440 去「我的数」，样式随功能删除；旧判据原文留作注释，新判据＝这些类在 aiask wxss 里不得存在（只许更严），反证＝把一条死规则加回即红
// 旧判据原文：t('P82-9 小组件数字不再被压到 32rpx（撤修：改回 32rpx 即红）', s => !/\.wgs \.wgn\{ font-size:32rpx; white-space/.test(s), css, s => s.rg('.wgs .wgn{ font-size:40rpx; white-space:nowrap; }', '.wgs .wgn{ font-size:32rpx; white-space:nowrap; }'));
t('P82-9 问1000尾 .wgs .wgn 不再在 aiask wxss 里被压到 32rpx（同 P82-7；反证：加回 32rpx 规则即红）', s => !/\.wgs \.wgn\{ font-size:32rpx/.test(s) && deadCss(s, '\\.wgs'), css, s => s + '\n.wgs .wgn{ font-size:32rpx; white-space:nowrap; }');

// ── 6 P88 lite
t('P88-1 lite 页底实底 #EEEDEB', s => /\.page\.v8\.lite\{[^}]*background:\s*#EEEDEB/.test(s), css, s => s.replace('.page.v8.lite{ background:#EEEDEB; }', ''));
// 问164：叠卡 .sc 改分组列表，lite 下首张（sc-sand）与其余同样没有卡面；原「同一块浅灰、不带青色」更严地钉成：.sc／.sc-*／.scg 任何选择器（含 lite）都不得带 background，更不得带青瓷 token 或青色 rgba
const scBg = c => { const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m; const t0 = c.replace(/\/\*[\s\S]*?\*\//g, ''); while ((m = re.exec(t0))) { const hit = m[1].split(',').some(x => /^\.(sc|scg|sc-\w+)(:\w+)?$/.test(x.trim().split(/\s+/).pop())); if (hit && /background|var\(--k[bg][pfsc]\)/.test(m[2])) out.push(m[1].trim()); } return out; };
// 问1000 尾 ④：依据 问439／440 去「我的数」，样式随功能删除；旧判据原文留作注释，新判据＝这些类在 aiask wxss 里不得存在（只许更严），反证＝把一条死规则加回即红
// 旧判据原文：t('P88-2 lite 叠卡首张（sc-sand）与其余同样无卡面，不带青色：.sc／.sc-*／.scg 均无 background／青瓷 token', s => scBg(s).length === 0 && /\.sc-sand\{[^}]*--dc:/.test(s), css, s => s.replace('.page.v8.lite{ background:#EEEDEB; }', '.page.v8.lite{ background:#EEEDEB; }\n.page.v8.lite .sc-sand{ background:var(--kbf); }'));
t('P88-2 问1000尾 .sc／.sc-*／.scg 在 aiask wxss 不得存在（含 lite；反证：把 .page.v8.lite .sc-sand 规则加回即红）', s => scBg(s).length === 0 && deadCss(s, '\\.(sc|scg|sc-sand|sc-sage|sc-lilac|sc-sky|sc-rose|sc-cel)'), css, s => s + '\n.page.v8.lite .sc-sand{ background:var(--kbf); }');
t('P88-3 lite 展开数格底板也不带青色（.scg 无底；反证：给 .scg 加青瓷底必红）', s => scBg(s).length === 0 && !/\.page\.v8\.lite \.scg\{[^}]*var\(--kb/.test(s), css, s => s + '\n.page.v8.lite .scg{ background:var(--kbc); }\n');

// ── 7 N16 帧5（出处半屏，不是 N08 的回答里可用现金卡）
t('N16-5 额度／已用／可用三格不带框，列间 0.5px 竖线（问469 线改 0.5px），标签在上居中', s => { const r = rule(s, '.cshc'); return /border-left:\s*0\.5px/.test(r) && !/border-left:\s*1rpx/.test(r) && !/box-shadow|border-radius|background/.test(r) && /text-align:\s*center/.test(r) && /\.cshc:first-child\{\s*border-left:\s*none/.test(s); }, css, s => s.replace(/\.cshc\{[^}]*\}/, '.cshc{ border-radius:24rpx; background:#fff; box-shadow:0 0 0 1rpx #ccc; text-align:center; border-left:1rpx solid #ccc; }'));
ok(/\.page\.v8 \.gwrap\.cash\{/.test(css) && /class="cashrow"/.test(xml), 'N16-6 N08 回答里的可用现金卡（gwrap.cash／cashrow）未动，仍按 N08');
done('d2620');
