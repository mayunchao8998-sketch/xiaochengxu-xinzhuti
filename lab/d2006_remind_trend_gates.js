// d2006 · G22～G29 静态闸：ai／api 镜像逐字相同；新规则文件没有欠款／回款字样（先款后货）；approveRisk 原规则不动（只调查、不改）；
//   周报页五节和 aiask 提醒卡只认服务端数据（view 读不到整节不出）；aiask 卡落在头像下面、对话上面；不新造页签
process.env.FIXED_NOW = '2026-10-12T02:00:00Z';
require('./clock_fixed');
const fs = require('fs'), path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const F = require('./g22_fixture');
const RT = require('../cloudfunctions/ai/remind_trend.js');
const V = require('../miniprogram/pages/report/remindtrend.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const src = R('cloudfunctions/ai/remind_trend.js');
ok(src === R('cloudfunctions/api/remind_trend.js'), '1 ai／api 的 remind_trend.js 逐字相同');
ok(R('cloudfunctions/ai/custcredit.js') === R('cloudfunctions/api/custcredit.js'), '1b ai／api 的 custcredit.js 逐字相同');
ok(!/欠款|未回款|应收/.test(src.replace(/\/\/.*$/gm, '')), '2 规则文件正文没有欠款／未回款（先款后货）');
const core = R('cloudfunctions/ai/core.js');
ok(/rule: 'unpaid'/.test(core) && !/paid_gap/.test(core), '3 approveRisk 原规则保持原样（只调查不改：用户令撤回改名）');
const r = RT.serve(F.sealed(), { orders: F.orders(), today: '2026-10-12', credit: null, hour: 10, sentToday: 0 });
const v = V.view(r);
ok(v && v.secs.map(s => s.id).join() === 'g22,g23,g27,g28,g29', '4 view 五节齐：g22,g23,g27,g28,g29（实得 ' + (v && v.secs.map(s => s.id)) + '）');
ok(v.secs[0].rows[0].k === '宏远' && v.secs[1].rows.length === 0 && v.secs[1].cells[0].k === '宏远' && /^-/.test(v.secs[1].cells[0].v) && v.secs[2].cells.length === 3, '4b 压价排行、客户毛利数格（宏远负毛利在首格）、毛利率三格');
const un = RT.serve(null, { orders: [], today: '2026-10-12', hour: 10 });
ok(V.view(un) === null, '5 读不到：整块不出，不写 0');
ok(V.view(null) === null && V.view({ status: 'ok' }) === null, '5b 空入参不抛错');
// 2026-10-17 审核：a79504b3 N10-A 把 G22～G29 的 rtcard 并进「今天的 3 条」A 摘要条（class rmg／q），出处写在卡头、按钮 bt2，.lite 规则落在 .q
const wxml = R('miniprogram/pages/aiask/index.wxml');
// 2026-10-17 P81 改：提醒卡搬进「今天先办」视图（样稿），在对话入口（推荐问题）之前仍成立；改前：卡在头像 class="gt" 之后、chips 之前；改后：卡在 class="tdy" 内、且整体在 chips 之前；P83 招呼气泡 class 由 gt 变 gt hbub；10-29 问164 去卡片：hbub 气泡改 hline 单行，定位串同步 hline（严格度不变：仍是卡在对话入口前）
const wx0 = wxml.replace(/<!--[\s\S]*?-->/g, '');
// 2026-11-15 问1081-38 重钉：问700 的三入口／试着问问、「我是山晋国贸智能体」标题已被后续改版取代（现行：今天先办视图 .tdy 内依次是招呼卡 .gcard、本岗入口 .ents、提醒卡 .rmg；对话区在 seg !== 'today' 块里，排在视图之后）。
//   判据不变（提醒卡在「今天先办」视图内、在对话入口之前），锚点换成现行结构；五个锚点都必须存在，丢任一个即红。
const pos6 = w => ({ i0: w.indexOf('class="tdy"'), ig: w.indexOf('class="gcard"'), ie: w.indexOf('class="ents"'), i1: w.indexOf('class="rmg"'), i2: w.indexOf("<block wx:if=\"{{seg !== 'today'}}\">"), iEnd: w.indexOf('class="chathd"') });
const f6 = w => { const p = pos6(w); return p.i0 > 0 && p.ig > p.i0 && p.ie > p.ig && p.i1 > p.ie && p.i2 > p.i1 && p.iEnd > p.i2; };
ok(f6(wx0), '6 提醒卡在「今天先办」视图内、在招呼卡和本岗入口之后、对话区（seg !== today 块）之前');
ok(!f6(wx0.replace('class="rmg"', 'class="rmx"').replace('<view class="chathd">', '<view class="rmg"></view><view class="chathd">')), '6 反证：提醒卡挪到对话区之后必红');
ok(!f6(wx0.replace('class="gcard"', 'class="gcx"')), '6 反证：招呼卡锚点丢失必红（ig 必须存在）');
ok(!f6(wx0.replace('class="ents"', 'class="enx"')), '6 反证：本岗入口锚点丢失必红（ie 必须存在）');
// 10-29 问164 去卡片（规格 docs/设计/问164…：一件事一个动作、整行可点、不另放「去办」胶囊按钮）：旧 bt2 动作按钮已无；新断言＝整行 .q 挂 deckRow 且带出处，且页面里不再有 bt2／deckGo 第二个动作入口（比旧「一个动作」更严）
ok(/出处 \{\{item\.v\.src\}\}/.test(wxml) && /<view class="q tn-[^"]*"[^>]*bindtap="deckRow"/.test(wx0) && !/bt2|deckGo/.test(wx0) && /deckRow\s*\(/.test(R('miniprogram/pages/aiask/index.js')) && !/今天先办|我的数/.test(wx0), '6b 提醒行整行可点（deckRow）、带「出处」、不另放动作按钮；页面结构里不写死页签名（页签名走数据 segs，注释不计）');
// 10-29 问164：提醒行去卡（无背景无圆角无阴影无模糊），基础帧本身就是降级帧，旧 .lite .q 去模糊规则随之不必；新断言＝.q／.rmrow 所有规则都不含模糊、阴影，.q 底为 transparent
const wxs = R('miniprogram/pages/aiask/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '');
const qRules = [...wxs.matchAll(/(?:^|\})\s*((?:\.page\.v8(?:\.lite)?\s+)?(?:\.lite\s+)?(?:\.rmrow(?:\.\w+)?|\.q(?:\.[\w-]+)?))\s*\{([^}]*)\}/g)];
ok(qRules.length >= 3 && qRules.every(m => !/backdrop-filter\s*:\s*(?!none)|box-shadow\s*:\s*(?!none)|border-radius\s*:\s*(?!0)/.test(m[2])) && qRules.some(m => m[1] === '.q' && /background:\s*transparent/.test(m[2])), '6c 提醒行去卡：.q／.rmrow 底透明、无模糊无阴影无圆角（基础帧即降级帧，无需另写 lite 去模糊）');
console.log('\n' + (n - bad) + '/' + n + ' 通过' + (bad ? '（有失败）' : '')); process.exit(bad ? 1 : 0);
