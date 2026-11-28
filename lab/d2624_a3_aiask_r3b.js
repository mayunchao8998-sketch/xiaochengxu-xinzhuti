// -*- coding: utf-8 -*-
// 演练 d2624 · 问085-z 甲第三轮追加：历史会话间距／补充 4 等待状态文字／补充 6 改了再问／第三批步骤卡。
// 每项一条断言＋撤修反证（把被测文本改回旧样子，断言必须变红）；只更严、不放宽。
// 补充 6 与问072 的核对：问072-1～3 定稿画的是「重答保留多版、1/2 切换」，没有画原位编辑，所以补充 6 不被取代。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const { rd, ok, done } = require('./d2590_lib');
const wxml = rd('pages/aiask/index.wxml'), css = rd('pages/aiask/index.wxss'), js = rd('pages/aiask/index.js'), hcss = rd('pages/aiask/hist/index.wxss');
const PS = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/plansteps.js'), 'utf8');
const IDX = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
const t = (name, f, txt, undo) => { ok(!!f(txt), name); ok(!f(undo(txt)), name + ' · 反证：撤修后变红'); };
// 3 历史会话间距
t('H1 确认框内边距 48', s => /\.hdg\{[^}]*padding:48rpx;/.test(s), hcss, s => s.replace('padding:48rpx;', 'padding:40rpx 32rpx 32rpx;'));
t('H2 确认框按钮间距 24', s => /\.hfoot\{[^}]*gap:24rpx;/.test(s), hcss, s => s.replace('gap:24rpx;', 'gap:16rpx;'));
t('H3 日期组头左边距 32（页边）', s => /\.hgl\{[^}]*margin:0 0 16rpx;/.test(s) || /\.hgl\{[^}]*margin-left:32rpx/.test(s), hcss, s => s.replace('margin:0 0 16rpx;', 'margin:0 8rpx 16rpx;'));
// 2026-10-29 问173／问164：「辛苦了」气泡 .hbub 取消，改纯文字标题 .hline（无底、40/600 居中）；左右内距 32 保留，旧的上下 24 内距随气泡底作废。
// 问745：首屏标题以问735 为准——生效值严格等于 56rpx／600（不是区间）：取 wxss 里所有 .hline 规则按出现顺序，最后一次声明的 font-size 必须是 56rpx、font-weight 必须是 600；无气泡底。
const hlineEff = s => { let fs = '', fw = ''; (s.match(/[^{}]*\.hline\s*\{[^}]*\}/g) || []).forEach(b => { const m1 = b.match(/(?:^|[;{ ])font-size:\s*([^;}]+)/), m2 = b.match(/(?:^|[;{ ])font-weight:\s*([^;}]+)/); if (m1) fs = m1[1].trim(); if (m2) fw = m2[1].trim(); }); return fs + '/' + fw; };
t('H4 形象标题 .hline 生效值严格 56rpx／600（问735 定稿）、无气泡底', s => hlineEff(s) === '56rpx/600' && !/\.hello \.hline\{[^}]*(?:^|[;{ ])(?:background|border|box-shadow)[-a-z]*:/.test(s) && !/\.hbub/.test(s), css, s => s.replace('margin-bottom:0; font-size:56rpx; line-height:72rpx; font-weight:600;', 'margin-bottom:0; font-size:40rpx; line-height:72rpx; font-weight:500;'));
t('H4 wxml 用 hline 不再有 hbub', s => /class="gt hline"/.test(s) && !/hbub/.test(s), wxml, s => s.replace('class="gt hline"', 'class="gt hbub"'));
// 补充 4
// 2026-11-07 问700 旧演练重钉：等待文字由 .wtx 单行改为头像行标题 .w7tt＋竖排步骤（进行中那行 .w7st.cur 绑 w7cur＝「正在查X…」，由 waitText 同一套 WAIT_KEYS 生成）。深度查证／整理上文时 .w7tt 仍绑 waitText，不丢旧文案；强度：原来只钉一处绑定，现在钉三处（标题绑 waitText、慢等待句、进行中步骤绑 w7cur）
t('W1 等待时有工具状态文字：头像行标题 .w7tt 绑 waitText（深度／整理上文）、慢等待句、竖排进行中步骤绑 w7cur', s => /<text class="w7tt">\{\{waitSlow \? '仍在等待回复' : \(\(cmpWait \|\| wdeep\) \? waitText : '正在查询'\)\}\}<\/text>/.test(s) && /<view class="w7st cur"><view class="w7sp \{\{live \? '' : 'paused'\}\}"><\/view><text>\{\{w7cur\}\}<\/text><\/view>/.test(s), wxml, s => s.replace('((cmpWait || wdeep) ? waitText : \'正在查询\')', '\'正在查询\''));
t('W1b 竖排进行中步骤绑 w7cur（工具状态文字）', s => /<view class="w7st cur">[^\n]*<text>\{\{w7cur\}\}<\/text><\/view>/.test(s), wxml, s => s.replace('<text>{{w7cur}}</text>', '<text></text>'));
t('W2 文字按问句点到的数据源生成「正在查X和Y…」，点不到报「正在查系统数据…」，不写「正在思考」', s => /function waitText/.test(s) && /'正在查' \+ hit\.slice\(0, 3\)\.join\('和'\) \+ '数据…'/.test(s) && /正在查系统数据…/.test(s) && !/正在思考/.test(s), js, s => s.replace("'正在查系统数据…'", "'正在思考…'"));
t('W3 run 发问时就写 waitText', s => /thinking: true, waitText: waitText\(/.test(s), js, s => s.replace('waitText: waitText(req.question || userText), ', ''));
// 2026-10-29 问164 规格第 57 行：.wtx 青瓷胶囊改「无底灰字＋文字上一道微光扫过」；判据换成：无任何底色／边框／阴影，只允许 background-image 配 background-clip:text 扫光，动画 wtxsweep，lite 与减弱动效降级为静态灰字。
t('W4 等待文字无底扫光（background-clip:text＋wtxsweep），lite／减弱动效降为静态灰字', s => { const r = (s.match(/\n\.wtx\{[^}]*\}/) || [''])[0]; return /background-clip:text/.test(r) && /animation:wtxsweep/.test(r) && !/background-color|box-shadow|border|backdrop-filter|rgba\(92,170,172/.test(r) && /\.page\.v8\.lite \.wtx\{[^}]*animation:none/.test(s) && /prefers-reduced-motion:reduce\)\{ \.wtx\{ animation:none/.test(s); }, css, s => s.replace('\n.wtx{ margin-left:16rpx;', '\n.wtx{ background-color:#5CAAAC; margin-left:16rpx;'));
{ // 行为：等待文字来自问句
  const m = js.match(/const WAIT_KEYS[\s\S]*?\n\}\n/);
  const f = new Function(m[0] + '; return waitText;')();
  ok(f('现在库存和待出库还有多少') === '正在查库存和待出库数据…', 'W5 「库存和待出库」→ 正在查库存和待出库数据…（问385 119 照问238 步4 样张）');
  ok(f('你好') === '正在查系统数据…', 'W5 点不到数据源 → 正在查系统数据…');
}
// 补充 6
t('E1 点自己的问题：editMe 把原话放回输入栏（setData input），不再 editText', s => /editMe\(e\)[\s\S]*?this\.setData\(\{ editId: m\.id, input: String\(m\.text/.test(s) && !/editText: String/.test(s), js, s => s.replace('editId: m.id, input: String(m.text', 'editId: m.id, editText: String(m.text'));
t('E2 被改的用户气泡加金边 .eding，不再有原位 textarea.eta', s => /class="bub \{\{editId === item\.id \? 'eding' : ''\}\}"/.test(s) && !/class="eta"/.test(s), wxml, s => s.replace("{{editId === item.id ? 'eding' : ''}}", '').replace('bindtap="editMe">', 'bindtap="editMe"><textarea class="eta"></textarea>'));
t('E3 金边样式', s => /\.bub\.eding\{[^}]*#C9A24B/.test(s) && !/\.bub\.edit\{/.test(s), css, s => s.replace('.bub.eding{', '.bub.edit{'));
t('E4 发送时把这条和后面的收掉再问（上文照带）', s => /const ei = this\.data\.editId \? this\.data\.msgs\.findIndex/.test(s) && /msgs: this\.data\.msgs\.slice\(0, ei\)/.test(s), js, s => s.replace('msgs: this.data.msgs.slice(0, ei), ', ''));
// 第三批步骤卡：后端
const PSm = require('../cloudfunctions/ai/plansteps.js');
const Q = '把华澳这周能提的货都提个计划，发给库管';
ok(PSm.card(Q, 'sales', ['draftPlan']) && PSm.card(Q, 'sales', ['draftPlan']).title === '我打算这样办' && PSm.card(Q, 'sales', ['draftPlan']).steps.length === 3, 'S1 复杂请求出「我打算这样办」三步卡');
ok(PSm.card(Q, 'sales', ['draftPlan']).steps[0] === '查 华澳 本周可提库存', 'S1 第一步带客户名');
ok(PSm.card(Q, 'sales', ['draftPlan'], true) === null, 'S2 带 planConfirm 就不再出卡（同意后才真跑）');
ok(PSm.card('建龙钢铁Φ25现在还有多少', 'sales', ['draftPlan']) === null, 'S3 只读问句不出卡');
ok(PSm.card(Q, 'guest', ['draftPlan']) === null, 'S4 客户不出卡');
ok(PSm.card(Q, 'sales', ['getStock']) === null, 'S5 岗位没有 draftPlan 工具不出卡');
const loadPS = txt => new Function('module', 'require', txt + '; return module.exports;')({ exports: {} }, require);
t('S6 反证：MULTI 判据去掉后变红（行为）', txt => !!loadPS(txt).needs(Q, 'sales', ['draftPlan']), PS, txt => txt.rg('const MULTI = /都|全部|所有|批量|这周|本周|本月|每个|各个|一并|逐个/', 'const MULTI = /^$/'));
t('S7 云函数在进模型之前出卡，planConfirm 才放行', s => /plansteps\.js'\)\.card\(q0, me\.role, allowed, e\.planConfirm === true\); if \(sc\) return done\(\{ intent: 'stepcard'/.test(s) && s.indexOf("intent: 'stepcard'") < s.indexOf('const outs = [];'), IDX, s => s.replace("intent: 'stepcard'", "intent: 'stepcardx'").replace('allowed, e.planConfirm === true', 'allowed, true'));
// 前端
t('S8 前端收到 stepcard 先出卡，不当回答打字', s => /if \(d\.stepcard && Array\.isArray\(d\.stepcard\.steps\)/.test(s) && /kind: 'stepcard'/.test(s), js, s => s.replace("kind: 'stepcard'", "kind: 'answer'"));
// 2026-10-29 问168（用户「开工」）：步骤卡的三个按钮并进 pick-list；「同意，开始」＝tapPick 走带 pid／oid 的再问（服务端核签后才置 planConfirm），前端不再自己送 planConfirm；「不办了」＝act cancel，只标记收起、不发请求；额度用完置灰且不发。用户气泡显示 send（问168 规格第 50 行），取代旧「不新增气泡」。
t('S9 同意＝带 pid／oid 再问；不办了＝只标记收起不发请求；额度用完不发', s => /if \(o\.act === 'cancel'\) \{ mark\(\); return; \}/.test(s) && /if \(this\.data\.usedUp\) return;/.test(s) && /this\.run\(m\.pk\.pid \? \{ question: q, pick: \{ pid: m\.pk\.pid, oid \} \} : \{ question: q \}, m\.pk\.pid && m\.pk\.kind === 'ask' \? null : q\)/.test(s) && (() => { const b = s.slice(s.indexOf('  tapPick(e) {'), s.indexOf('  copyMsg(e) {')); return b.indexOf("o.act === 'cancel'") > 0 && b.indexOf("o.act === 'cancel'") < b.indexOf('this.data.usedUp'); })() && !/planConfirm:\s*true/.test(s), js, s => s.replace("if (o.act === 'cancel') { mark(); return; }", "if (o.act === 'cancel') { mark(); this.run(m.req, ''); return; }"));
t('S9 服务端：只认签名核过的「同意」置 planConfirm（confirmedBy）', s => /if \(require\('\.\/plansteps\.js'\)\.confirmedBy\(pickV\)\) e\.planConfirm = true;/.test(s), IDX, s => s.replace("confirmedBy(pickV)) e.planConfirm = true;", "confirmedBy(pickV)) e.planConfirm = false;"));
ok(PSm.confirmedBy({ ok: true, kind: 'confirm', opt: { act: 'confirm' } }) === true && PSm.confirmedBy({ ok: true, kind: 'confirm', opt: { act: 'cancel' } }) === false && PSm.confirmedBy({ ok: false, kind: 'confirm', opt: { act: 'confirm' } }) === false && PSm.confirmedBy({ ok: true, kind: 'confirm', opt: { act: 'fill' } }) === false, 'S9 行为：只有验签通过的「同意」才算确认，改一下／不办了／验签失败都不算');
// 2026-10-29 问168：步骤卡 .stc 删除（d3891 钉「旧选项已移除 class=\"stc\"」），改 <pick-list> 画三步＋三行选项；按钮文字来自服务端 pickOf，处理后由组件换成状态字（已选：／已取消）。
t('S10 卡里：三步＋「同意，开始」「改一下」「不办了」，处理后换成状态字', s => s.indexOf('class="stc"') < 0 && /<pick-list wx:if="\{\{item\.kind === 'stepcard'\}\}"[^>]*steps="\{\{item\.steps\}\}"[^>]*sel="\{\{item\.pkSel\}\}"[^>]*off="\{\{usedUp\}\}"/.test(s), wxml, s => s.replace('steps="{{item.steps}}"', ''));
{ const PL = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/components/pick-list/index.wxml'), 'utf8'), PLJ = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/components/pick-list/index.js'), 'utf8');
  t('S10 组件画步骤行 pk-st 与状态字 pk-done', s => /wx:for="\{\{steps\}\}"/.test(s) && /class="pk-done" wx:if="\{\{selT\}\}"/.test(s), PL, s => s.replace('wx:for="{{steps}}"', 'wx:for="{{[]}}"'));
  t('S10 组件处理后状态字：已取消／已选：…', s => /'已取消' : '已选：' \+ o\.t/.test(s), PLJ, s => s.replace("'已取消'", "''"));
  const po = PSm.pickOf(PSm.card(Q, 'sales', ['draftPlan']));
  ok(po && po.kind === 'confirm' && po.opts.map(o => o.t).join('|') === '同意，开始|改一下|不办了' && po.opts[0].act === 'confirm' && po.opts[2].act === 'cancel' && PSm.card(Q, 'sales', ['draftPlan']).steps.length === 3, 'S10 服务端：三步＋同意，开始／改一下／不办了（confirm／fill／cancel）'); }
t('S11 步骤卡不进模型上文（history 只收 answer／draft）', s => /m\.kind === 'answer' \|\| m\.kind === 'draft'\)/.test(s) && !/stepcard'\)\)/.test(s), js, s => s.replace("m.kind === 'answer' || m.kind === 'draft'", "m.kind === 'answer' || m.kind === 'draft' || m.kind === 'stepcard'"));
// 2026-10-29 问168：.stno／.stgo 钮随 .stc 一起删，热区改由 pick-list 行保证（.pk-r 最小高 88，无底），青瓷染色玻璃要求不再适用（无底行；推荐项文字青瓷 var(--kink)）。
{ const PLC = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/components/pick-list/index.wxss'), 'utf8');
  t('S12 选项行热区 ≥88、无底、推荐项青瓷字', s => /\.pk-r \{[^}]*min-height: 88rpx/.test(s) && !/\.pk-r[^{]*\{[^}]*(?:^|[;{ ])(?:background|box-shadow|border)[-a-z]*:/.test(s) && /\.pk-r\.rec \.pk-t \{[^}]*var\(--kink\)/.test(s), PLC, s => s.replace('min-height: 88rpx; box-sizing', 'min-height: 72rpx; box-sizing'));
  ok(!/\.stno|\.stgo/.test(css.replace(/\.stno, \.stgo\{[^}]*\}|\.stno\{[^}]*\}|\.stgo\{[^}]*\}|\.page\.v8\.lite \.st(?:no|go)\{[^}]*\}/g, '')), 'S12 旧 .stno／.stgo 无残留引用'); }
ok(!/pages\/wxtask/.test(PS) && !/wxtask/.test((wxml.match(/<pick-list wx:if="\{\{item\.kind === 'stepcard'\}\}"[^>]*>/) || [''])[0]) && !/wxtask/.test(fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/pk.js'), 'utf8')) && /<pick-list wx:if="\{\{item\.kind === 'stepcard'\}\}"/.test(wxml), 'S13 不碰闻喜库（步骤卡 pick-list 行、pk.js 去处白名单、plansteps 均无 wxtask）');
done('d2624');
