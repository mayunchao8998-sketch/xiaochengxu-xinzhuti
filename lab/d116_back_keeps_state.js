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
ok(/locN: 0/.test(refill) && /focusCode: ''/.test(refill), '回填全量列表的那次 setData 里一并复位 locN/focusCode');
ok(px.indexOf('locN: 0') < px.indexOf('applyTodoLocate()'), '复位发生在 applyTodoLocate 之前（有新定位会再设回去，不误伤）');

console.log('\n② myplan / salesplan：重建列表沿用上次的展开态');
ok(!/open: false/.test(mp), 'myplan 不再写死 open:false');
ok(/openWas\[p\._id\]/.test(mp) && /\(this\.data\.plans \|\| \[\]\)\.forEach/.test(mp), 'myplan 重建前先记住上次展开了哪几张');
ok(!/open: false/.test(sp), 'salesplan 两段都不再写死 open:false');
ok(/poolOpen\[p\._id\]/.test(sp) && /openWas && openWas\[p\._id\]/.test(sp), 'salesplan 计划池/我的计划各自沿用');

console.log('\n②之二 myplan 点卡展开点了没反应（顺带查出的真 bug）');
ok(/setData\(\{ plans: plans, shown:/.test(mp), 'toggle 同时更新 plans 和 shown（wxml 渲染的是 shown，只改 plans 等于没改）');

console.log('\n③ list：返回不清空、不回顶');
ok(/refreshKeep\s*\(cb\)/.test(ls), '有 refreshKeep（原地重取）');
const onshow = (ls.match(/onShow\(\)[\s\S]*?onUnload/) || [''])[0];
ok(!/this\.reload\(\)/.test(onshow), 'onShow 和实时推送回调都不再调 reload（那个第一步就 list: []）');
ok((onshow.match(/refreshKeep\(\)/g) || []).length >= 2, '两条路（节流失效、远端推送）都走 refreshKeep');
const rk = (ls.match(/refreshKeep\s*\(cb\)[\s\S]*?\n  \},/) || [''])[0];
ok(rk && !/list: \[\]/.test(rk), 'refreshKeep 里没有清空列表');
ok(/pages > 3/.test(rk), '翻过 3 页以上不自动重取（2026-09-16 加节流就是为了治卡顿，别把卡顿换回来）');
ok(/seq !== \(this\._flowSeq \|\| 0\)/.test(rk), '和 reload 共用 _flowSeq 令牌：换月后回来的旧结果作废');
ok(/buildDays\(rows, this\.data\.flt\)/.test(rk), '筛选沿用当前的，不重置');
ok(/catch\([\s\S]{0,60}this\.reload\(cb\)/.test(rk), '取失败退回老路，不停在过期数据上');

console.log('\n④ 审核判了不做的那条，保持现状（不许有人"顺手修好"）');
ok(/this\.setData\(\{ sheetOpen: false \}\)/.test(ls), 'list:goDetail 跳转前仍主动关浮层（主动关≠丢，返回自己弹回来更烦）');

console.log('\n⑤ 正面样板不许被改坏');
// 只看 onShow 自己那几句：live.start(() => this.load()) 是"远端真变了才重取"，不算返回时自我覆盖
const cuShow = (cu.match(/onShow\(\)\s*\{[\s\S]*?\},\n\s*onHide/) || [''])[0].replace(/live\.start\([\s\S]*?\);/, '');
ok(cuShow && !/this\.load\(/.test(cuShow), 'customer 的 onShow 本身仍不调 load（十页里唯一完全符合的一页，当正面样板）');

console.log(bad ? `\n❌ d116 有 ${bad} 处不对` : '\n✅ d116 全部通过');
process.exit(bad ? 1 : 0);
