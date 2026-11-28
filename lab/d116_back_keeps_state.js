// d116 · 「从哪来，回哪去」（SKILL.md §0.5 二 / 京东惯例：列表→详情→返回，滚动位置、筛选、展开态都要保住）。
// 2026-09-20 排查出 7 处会丢，aa审核 裁三处做、一处不做。这条守住那三处别回潮。
// 机制前提：navigateTo 不销毁原页，返回走 onShow——所以丢的都是"页面在 onShow 里把自己覆盖了"。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };

console.log('【d116】返回之后状态保不保得住');

const px = R('pages/planexport/index.js'), mp = R('pages/myplan/index.js'),
      sp = R('pages/salesplan/index.js'), ls = R('pages/list/index.js'), cu = require('./pagesrc').readPageSrc('pages/customer/index.js');

console.log('\n① planexport：横幅不许比筛选活得久（界面不许说谎）');
const refill = (px.match(/loading: false, error: false,[\s\S]{0,400}?\}\);/) || [''])[0];
ok(/locN: 0/.test(refill) && !/focusCode/.test(refill), '回填全量列表的那次 setData 里复位 locN；focusCode 不在这里清（2026-09-28 C3 验收收窄：onShow 自动重载不清）');
ok(/onPullDownRefresh\(\) \{ this\.setData\(\{ focusCode: '' \}\)/.test(px) && /retry\(\) \{ this\.setData\(\{ focusCode: '' \}\)/.test(px) && /locAll\(\) \{ this\.setData\(\{ locN: 0, focusCode: '' \}\)/.test(px), '用户主动刷新（下拉、重试、看全部）照清 focusCode（守 09-20 口径本意）');
ok(px.indexOf('locN: 0') < px.indexOf('applyTodoLocate()'), '复位发生在 applyTodoLocate 之前（有新定位会再设回去，不误伤）');

console.log('\n② myplan / salesplan：重建列表沿用上次的展开态');
ok(!/open: false/.test(mp), 'myplan 不再写死 open:false');
ok(/openWas\[p\._id\]/.test(mp) && /\(this\.data\.plans \|\| \[\]\)\.forEach/.test(mp), 'myplan 重建前先记住上次展开了哪几张');
ok(!/open: false/.test(sp), 'salesplan 两段都不再写死 open:false');
ok(/poolOpen\[p\._id\]/.test(sp) && /openWas && openWas\[p\._id\]/.test(sp), 'salesplan 计划池/我的计划各自沿用');

console.log('\n②之二 myplan 点卡展开点了没反应（顺带查出的真 bug）');
ok(/setData\(\{ plans: plans, shown:/.test(mp), 'toggle 同时更新 plans 和 shown（wxml 渲染的是 shown，只改 plans 等于没改）');

console.log('\n③ list：返回不清空、不回顶');
// 2026-10-17 审核：R14（60f4c53a）静默刷新给 refreshKeep 加第二参 opts，调用改 refreshKeep(null, …)，下面三处正则跟上
ok(/refreshKeep\s*\(cb(, opts)?\)/.test(ls), '有 refreshKeep（原地重取）');
const onshow = (ls.match(/onShow\(\)[\s\S]*?onPullDownRefresh/) || [''])[0];
ok(!/this\.reload\(\)/.test(onshow), 'onShow 和实时推送回调都不再调 reload（那个第一步就 list: []）');
ok((onshow.match(/refreshKeep\((null, [^)]*)?\)/g) || []).length >= 2, '两条路（节流失效、远端推送）都走 refreshKeep');
const rk = (ls.match(/refreshKeep\s*\(cb(, opts)?\)[\s\S]*?\n  \},/) || [''])[0];
ok(rk && !/list: \[\]/.test(rk), 'refreshKeep 里没有清空列表');
// 2026-10-10 F 路（Codex 0003 F-3）：「超 3 页整页 reload」改为按游标分次取到原处、设上限 FLOW_KEEP_ROWS / FLOW_KEEP_CALLS（行为演练见 d1211）
ok(!/pages > 3/.test(rk) && /acc\.length < FLOW_KEEP_ROWS && n < FLOW_KEEP_CALLS/.test(rk), '翻得深也原地重取，但有条数 / 请求数上限（卡顿不换回来）');
ok(/seq !== \(this\._flowSeq \|\| 0\)/.test(rk), '和 reload 共用 _flowSeq 令牌：换月后回来的旧结果作废');
// 2026-10-16：E03 流水加了客户／规格收窄，buildDays 多一个第三参 fOf(this.data)——沿用当前的（flt 与客户／规格收窄都取页上现值），仍不许重置
ok(/buildDays\(acc, this\.data\.flt(, fOf\(this\.data\))?\)/.test(rk), '筛选沿用当前的，不重置');
ok(!/catch\([\s\S]{0,300}this\.reload\(cb\)/.test(rk) && /catch\([\s\S]{0,300}error: '加载失败：'/.test(rk), '取失败不静默回第一页：原列表不动、出加载失败（F-3）');

console.log('\n④ 审核判了不做的那条，保持现状（不许有人"顺手修好"）');
// 2026-10-25 问106-7（5a563cdb）流水页重做后，goDetail 的 setData 在 sheetOpen:false 之外并关摘录层 exOpen/ex；
// 判定仍钉在 goDetail 函数体内：必须有 sheetOpen: false 且紧接 navigateTo 详情，不放宽到全文件任意位置
ok(/goDetail\(\) \{[\s\S]{0,260}this\.setData\(\{ sheetOpen: false(, exOpen: false, ex: null)? \}\)[\s\S]{0,120}navigateTo/.test(ls), 'list:goDetail 跳转前仍主动关浮层（主动关≠丢，返回自己弹回来更烦）');

console.log('\n⑤ 正面样板不许被改坏');
// 只看 onShow 自己那几句：live.start(() => this.load()) 是"远端真变了才重取"，不算返回时自我覆盖
const cuShow = (cu.match(/onShow\(\)\s*\{[\s\S]*?\},\n\s*onHide/) || [''])[0].replace(/live\.start\([\s\S]*?\);/, '');
ok(cuShow && !/this\.load\(/.test(cuShow), 'customer 的 onShow 本身仍不调 load（十页里唯一完全符合的一页，当正面样板）');

console.log(bad ? `\n❌ d116 有 ${bad} 处不对` : '\n✅ d116 全部通过');
process.exit(bad ? 1 : 0);
