// d114 · 导入页识别出结算单后不许自动跳走（2026-09-19 用户原话：「给人一种莫名奇妙就弹出一个页面的感觉」）。
// 原来：识别出是建龙结算单 → 弹个 toast → 700ms 后 navigateTo 结算页。用户没点任何东西就换了一页。
// 改后：留在原地，卡上给一个明确的按钮自己点。文件仍已传上云，点了照旧自动比对。
// **2026-09-20 再改**：那颗按钮**也不跳页了** —— goSettle 改成就地开 settle-sheet。
// 所以卡上的话和箭头一起跟着改：不再写「结算单请在「结算」页上传」（行为已就地，话还在指路），
// `›` 删掉（不跳走了还留箭头是骗人，跳转总则第 4 条）。**另两张卡仍是真 navigateTo，它们的 › 留着。**
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };

console.log('【d114】导入页：识别出结算单不自动跳');

const js = R('pages/import/index.js'), w = R('pages/import/index.wxml'), ws = R('pages/import/index.wxss');
const jsNc = js.replace(/\/\/[^\n]*/g, '');
// 结算单那一段：从 kind === 'settlement' 到下一个 if (d.kind
const seg = (jsNc.match(/d\.kind === 'settlement'[\s\S]*?if \(d\.kind === 'sfc'\)/) || [''])[0];

console.log('\n① 不再自动跳');
ok(seg && !/setTimeout/.test(seg), '结算单分支里没有 setTimeout 自动跳');
ok(seg && !/navigateTo/.test(seg), '结算单分支里没有 navigateTo');
ok(seg && !/showToast/.test(seg), '也撤了「转去比对」那句 toast（不转了，别再说转）');

console.log('\n② 留在原地，给他一个自己点的出口');
// 断言只看**渲染到屏幕上的字**：先把注释剥掉（否则注释里为了说明而写的「›」「结算」页
// 会被当成界面文案判进去——今天就栽了一次，同「grep 命中 ≠ 用户看得见」）。
const wNc = w.replace(/<!--[\s\S]*?-->/g, '');
const card = (wNc.match(/kind === 'settlement'[\s\S]*?<\/view>\s*<\/view>/) || [''])[0];
ok(/现在对结算/.test(card), '卡上那颗按钮说清这一按会发生什么');
ok(!/›/.test(card) && !/class="zf"/.test(card), '**不带 ›（字符或镜像箭头图标 zf 都不许有）** —— 它已经不跳页了（就地开 settle-sheet），留箭头是骗人');
ok(!/结算」页上传|请在「结算/.test(card), '卡上不再指路去「结算」页（行为已经就地，话不能还停在旧口径）');
ok(!/入库请使用建龙发货明细表/.test(card), '「入库请使用建龙发货明细表」删掉（2026-09-24 灰字复扫，审核 #220 定：照清单 D53 删，原先「留」的裁定作废）');
// 另外两张卡仍是真跳，箭头是对的：一起删才是错的
const cardSfc = (wNc.match(/kind === 'sfc'[\s\S]*?<\/view>\s*<\/view>/) || [''])[0];
const cardPlan = (wNc.match(/kind === 'plan'[\s\S]*?<\/view>\s*<\/view>/) || [''])[0];
ok(/›|<text class="zf"><\/text>/.test(cardSfc) && /navigateTo/.test((js.match(/goSfc\s*\(\)[\s\S]{0,400}/) || [''])[0]), '收发存那张卡是真跳，› 留着');
ok(/›|<text class="zf"><\/text>/.test(cardPlan) && /navigateTo|switchTab/.test((js.match(/goPlan\s*\(\)[\s\S]{0,400}/) || [''])[0]), '提货计划那张卡是真跳，› 留着');
// 行为那一半：goSettle 真的不跳了
ok(!/navigateTo/.test((js.match(/goSettle\s*\(\)[\s\S]{0,500}/) || [''])[0]), 'goSettle 就地开弹层、不再 navigateTo');
ok(/<settle-sheet/.test(w), '导入页挂了 settle-sheet（就地办完的那一半）');
ok(!/没自动跳就点这里/.test(w), '「没自动跳就点这里」这种承认自己会乱跳的话已撤');
ok(!/正在转到结算页/.test(w), '「正在转到结算页比对…」已撤');
ok(/goSettle\s*\(\)/.test(js) && /bindtap="goSettle"/.test(w), '按钮接在 goSettle 上');

console.log('\n③ 省一次上传的便利不能丢');
ok(/settleFileID/.test(js) && /settleFileName/.test(js), 'fileID/文件名照旧交给结算页（点过去仍一进门就比对）');

console.log('\n④ 孤儿样式一并清（踩坑：改口径要连注释、孤儿 CSS 一起清）');
ok(!/kd2/.test(w) && !/\.kd2\b/.test(ws), '.kd2 随「正在转到…」那行一起删干净');

console.log('\n⑤ 另两张（收发存报表 / 提货计划）同样不许自动跳（2026-09-20 设计出卡、代码落 js）');
const segS = (jsNc.match(/d\.kind === 'sfc'[\s\S]*?if \(d\.kind === 'plan'\)/) || [''])[0];
const segP = (jsNc.match(/d\.kind === 'plan'[\s\S]*?if \(d\.kind === 'price'\)/) || [''])[0];
ok(segS && !/setTimeout|navigateTo/.test(segS), '收发存分支不自动跳');
ok(segP && !/setTimeout|navigateTo/.test(segP), '提货计划分支不自动跳');
ok(segS && !/showToast/.test(segS) && segP && !/showToast/.test(segP), '两条 toast 也撤了（预告一个不再发生的跳转更糊涂）');
ok(/去生成报表/.test(w) && /去录入计划/.test(w), '两张卡各给一个自己点的出口');
ok(/goSfc\s*\(\)/.test(js) && /goPlan\s*\(\)/.test(js), 'goSfc / goPlan 两个方法都落了');
// 2026-09-20 当天又改：原来带的 `?from=import` **binder 从来没读过**，他落在装订清单列表上、
// 收发存弹层根本没开（和 mine 那处同一个坑）。统一成 `?sfc=1`，判据跟着改。
// 这条要钉的一直是「**指归档页、不是老的 pages/sfc**」，参数长什么样由 d115 那条专门守。
ok(/binder\/index\?sfc=1/.test(js) && !/\/pages\/sfc\/index/.test(js),
   'goSfc 指归档页并带 sfc=1（收发存能力已并到那儿），不是老的 pages/sfc');
ok(segS && /error: '这是收发存报表/.test(segS), '非库管/领导/运维仍是原地说明、不跳过去看空页（岗位判定保持现状）');
ok(segP && /planFileID/.test(segP), '提货计划的 fileID 照旧交给计划页（少传一遍）');

console.log(bad ? `\n❌ d114 有 ${bad} 处不对` : '\n✅ d114 全部通过');
process.exit(bad ? 1 : 0);
