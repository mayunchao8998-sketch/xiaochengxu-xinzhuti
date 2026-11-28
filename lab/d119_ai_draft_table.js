// d119 · 「问 AI」里直接给一张能填的表（2026-09-20，规格 docs/规格-问AI里直接给表-20260920.md）。
// 原来：AI 把草稿填好了，界面却渲染成一句「请到「计划」页核对无误后提交」——**AI 干完活还派个活给人**。
// 现在：表就在气泡里，他改两个数、点提交，不离开这一页。
// 红线：**表是 AI 给的、数是他改的、提交是他点的**；走现有 submitPlan，服务端校验一条不减。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', p), 'utf8'); } catch (e) { return ''; } };

console.log('【d119】问 AI 里直接给表');

const js = R('miniprogram/pages/aiask/index.js'), w = R('miniprogram/pages/aiask/index.wxml'),
      ws = R('miniprogram/pages/aiask/index.wxss'), as = R('cloudfunctions/ai/assistant.js');

console.log('\n① AI 不再指路（判据：凡回复里出现「请到 XX 页」都是没干完活）');
ok(!/请到「计划」页/.test(as), 'assistant.js 两句「请到「计划」页…」都删了');
ok(/已按你说的填好，改一下就能提交。/.test(as), '有规格：「已按你说的填好，改一下就能提交」');
ok(/没认准是哪个规格，你点一下选。/.test(as), '没规格：「没认准是哪个规格，你点一下选」——不再交白卷还派活');
const draftBlk = (as.match(/if \(intent === 'planDraft'\)[\s\S]*?(?=\n  if \(intent === 'docStatus'\))/) || [''])[0];   // 截到下一个意图分支前；返回尾巴现在带 gate，不再固定以 needConfirm 收尾
ok(/needConfirm: true/.test(draftBlk), '草稿块取到了、且仍带 needConfirm: true（提交要人点）');
['rows', 'planDate', 'projectName', 'address', 'customerName', 'truckNo', 'driver', 'driverPhone'].forEach(f => {
  ok(new RegExp(f).test(draftBlk), '草稿内容一个字没动：仍下发 ' + f);
});

console.log('\n② 表在气泡里、规格只能选不能打');
ok(/<picker class="dtc spec"[\s\S]{0,200}?bindchange="onDraftSpec"/.test(w), '规格是 picker（钢材规格手打必错，从源头堵）');
ok(/specNames: SPEC_NAMES/.test(js), 'specNames 与计划页同一份 utils/specs.js，不另抄一份');
ok(!/<input[^>]*data-k="spec"/.test(w), '没有任何手打规格的输入框');
ok(!/class="dstar"/.test(w) && /specAI/.test(js), '✦ 不再显示（P051 照 23-aiask 定稿草稿表无 ✦；标黄＝没把握仍在）');
ok(/specLow/.test(js) && /low/.test(w) && /\.dtv\.low\{/.test(ws), '没把握的整格标黄（同 ai-confirm 那一套，不新造符号）');

console.log('\n③ 表里的字段够提交（照服务端校验补齐，少一项按钮点下去必被拒）');
ok(/data-k="price"/.test(w) && /quotePrice: Number\(r\.price\)/.test(js), '每行有单价（api:3199 missingSalePrice 必填）');
ok(/bindchange="onDraftSales"/.test(w) && /salesNames/.test(js), '业务经理是 picker 选的（api:3211 必填；名字打错单子就归错人）');
ok(/data-k="driverIdNo"/.test(w), '司机证件号（api:3125 填了车牌就四项全要）');
ok(/data-k="projectName"/.test(w) && /data-k="address"/.test(w), '项目名称 + 项目地点（api:3203/3204 必填）');

console.log('\n④ 红线：AI 不许自己提交，服务端校验一条不减');
ok(/bindtap="onDraftSubmit"/.test(w), '提交是他点的');
ok(/(call|submitFlow)\('submitPlan'/.test(js), '走现有 submitPlan，不新造服务端口');
ok(!/submitPlan/.test(as), 'AI 那头只给草稿，不碰提交');
const sub = (js.match(/onDraftSubmit\(e\)[\s\S]*?\n  \},/) || [''])[0];
ok(!/force|skip|bypass/i.test(sub), '前端没有任何绕过服务端校验的开关');

console.log('\n⑤ 容错三问（2026-09-20 用户：有油门就得有刹车）');
ok(/onDraftAgain/.test(js) && /填错了/.test(w), '问1 提交完发现填错了 → 原地「照这张再提一张」，不用去别处找');
const catchSub = (js.match(/\}\)\.catch\(err => \{\n      const g = this\._form\(d\.id\)[\s\S]*?\n    \}\);/) || [''])[0];
// 钉点跟现行写法（问189～191 起失败原因只认中文原文、否则给固定中文兜底）：就地写 form.err，且这段失败处理里不出现 toast
ok(/g\.form\.err = \(typeof em === 'string' && \/\[\\u4e00-\\u9fa5\]\/\.test\(em\)\) \? em : '提交没成功/.test(catchSub) && !/showToast/.test(catchSub) && /dterr/.test(w), '问2 提交失败 → 就地写在表上，表原样留着（他填的数一个不丢），不用 toast 一闪而过');
ok(/if \(form\.busy \|\| form\.okCode\) return;/.test(js), '问3 点重复 → 提交中和提交过都不再提（防重复下单）');
ok(/onDraftDelRow[\s\S]{0,300}一辆车至少留一行货/.test(js), '删到一行不让再删，不给他制造一张空表');
ok(/if \(!rows\.length\) rows\.push/.test(js), '一个规格都没认出来也给一张空表——AI 交白卷不能再派活给人');

console.log('\n⑥ 多车：一张表按车分段（一张计划就是一张计划，不拆两张表）');
ok(/onDraftAddCar/.test(js) && /再加一车/.test(w), '有「再加一车」');
ok(/cars\.length > 1/.test(w), '单车时不显示车号那一层（不为统一让单车的人多看一行）');
ok(/trucks: cars/.test(js), '提交时按 trucks[] 走，和 submitPlan 同形（界面形状＝数据形状）');
ok(/MAX_CAR_TONS/.test(js), '单车上限沿用 utils/specs.js 的 MAX_CAR_TONS，不写死');

console.log('\n⑦ 键盘不能盖住表（这一页底部有输入条）');
const inputs = w.match(/<input[^>]*>/g) || [];
const tbl = inputs.filter(x => /onDraftCell|onDraftField|onDraftCar/.test(x));
ok(tbl.length >= 8 && tbl.every(x => /cursor-spacing="160"/.test(x)), '表里每个 input 都带 cursor-spacing="160"（共 ' + tbl.length + ' 个）');

console.log(bad ? `\n❌ d119 有 ${bad} 处不对` : '\n✅ d119 全部通过');
process.exit(bad ? 1 : 0);
