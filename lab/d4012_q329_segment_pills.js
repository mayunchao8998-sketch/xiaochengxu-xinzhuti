// -*- coding: utf-8 -*-
// d4012 · 问329 互斥单选分段胶囊同类 15 处：灰色半透明轨道＋选中白玻璃浮起，旧青瓷实心胶囊零残留
//   钉：app.wxss 共享三类（.segt 轨道／.segi 轨道内项／.segc 独立胶囊）含 .lite 降级；15 处 wxml 都挂共享类；
//   各页 wxss 不再有旧选中态规则；todaycard 是组件（不吃全局类）本地同款须为灰轨道＋白选中。
//   反证：撤一处共享类／回写一条旧青瓷选中规则，必须变红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '../miniprogram');
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
let fails = 0, total = 0;
const ok = (c, m, sink) => { total++; if (!c) { (sink || console).push ? sink.push(m) : (fails++, console.log('❌ ' + m)); } };
// 站点：[号, 说明, wxml, 项匹配（该行含的切换类）, 必须带的共享类, 该处全部 wxss, 不许再出现的旧选中规则]
const SITES = [
  [1, '看板顶卡（问499 b8412abe3 起 bookbar 药丸换成 btop 顶卡，不再是互斥分段；重钉：btop 在、旧 bkpill 药丸及其旧选中规则不得回潮）', 'pages/stock/index', /class="btop bt\{\{index\}\}"(?![\s\S]*class="bkpill)/, ['pages/stock/index'], [/\.bkpill\.on/]],
  [2, '审批页', 'components/pg-approve/index', /class="sg segi \{\{/, ['components/pg-approve/index'], [/\.sg\.on/]],
  [3, '计划审批（问1009／1010 后在 pg-approve）', 'components/pg-approve/index', /class="sg segi \{\{/, ['components/pg-approve/index'], [/\.sg\.on/]],
  [4, '问AI页头', 'pages/aiask/index', /class="sg segi \{\{seg/, ['pages/aiask/index'], [/\.sg\.on/]],
  [5, '问AI确认方式', 'pages/aiask/index', /class="s3 segi \{\{t\.on/, ['pages/aiask/index'], [/\.s3\.on/]],
  [6, '问AI引用弹层', 'pages/aiask/index', /class="cptb segi \{\{/, ['pages/aiask/index'], [/\.cptb\.on/]],
  [7, 'AI 权限页', 'pages/aimem/perm', /class="sf-segb segi \{\{/, ['pages/aimem/perm'], [/\.sf-segb/]],
  [8, 'AI 质检页分段', 'pages/aiqc/index', /class="segi \{\{triF/, ['pages/aiqc/index'], [/\.chip\.on/]],
  [9, 'AI 质检角色', 'pages/aiqc/index', /class="chip segc \{\{roleK/, ['pages/aiqc/index'], [/\.chip\.on/]],
  [10, '今日卡', 'components/todaycard/index', /class="tcsi \{\{/, [], []],
  [11, '库存排序', 'pages/inventory/index', /class="scap segi \{\{/, ['pages/inventory/index'], [/\.scap\.on/]],
  [12, '提货工具车型', 'pages/pickup-tool/index', /class="carchip segc \{\{/, ['pages/pickup-tool/index'], [/\.carchip\.on/]],
  [13, '计划导出车型', 'pages/planexport/index', /class="carchip segc \{\{/, ['pages/planexport/index'], [/\.carchip\.on/]],
  [14, '常用客户', 'pages/add/index', /class="pill2 segc \{\{/, ['pages/add/index'], [/\.pill2\.on\s*\{/, /\.pills \.pill2\.on\{[^}]*(background|box-shadow:var\(--sh-glass)/]],
  [14, '常用客户（工具版）', 'pages/add-tool/index', /class="pill2 segc \{\{/, ['pages/add-tool/index'], [/\.pills \.pill2\.on\{[^}]*(background|box-shadow:var\(--sh-glass)/]],
  [15, '计划草稿选定尺', 'pages/plandraft/index', /class="cp segc/, ['pages/plandraft/index'], [/\.cp\.on/]],
];
const TEAL = /rgba\(\s*(92,\s*170,\s*172|66,\s*146,\s*150|168,\s*204,\s*194|190,\s*231,\s*232|140,\s*170,\s*150)|#(5E785E|486048|436E4D|1F5A5C|2F5F55|CDE5E4|E1F0EF)/i;
function check(R) {   // R(file) 读文件；返回失败清单
  const bad = [];
  const app = R('app.wxss');
  ok(/\.segt\{[^}]*rgba\(120,120,128/.test(app) && /\.segi\.on,\.segc\.on\{[^}]*rgba\(255,255,255,\.98\)/.test(app) && /\.segc\{[^}]*rgba\(120,120,128/.test(app), 'app.wxss 共享三类缺（灰轨道＋白玻璃选中）', bad);
  ok(/\.lite \.segt\{[^}]*#E6E5E3/.test(app) && /\.lite \.segi\.on,\.lite \.segc\.on\{[^}]*#FFFFFF/.test(app) && /\.lite \.segc\{[^}]*#E6E5E3/.test(app), 'app.wxss .lite 降级帧缺（纯浅灰＋白块无模糊）', bad);
  const segBlock = (app.match(/\/\* 问329[\s\S]*$/) || [''])[0];
  ok(segBlock && !TEAL.test(segBlock), 'app.wxss 共享分段块混入青绿色', bad);
  SITES.forEach(([n, name, wx, re, wxssList, olds]) => {
    const w = R(wx + '.wxml');
    ok(re.test(w), '问329 第' + n + '处「' + name + '」wxml 未挂共享分段类', bad);
    wxssList.forEach(f => { const s = R(f + '.wxss'); olds.forEach(o => ok(!o.test(s), '问329 第' + n + '处「' + name + '」wxss 残留旧选中规则 ' + o, bad)); });
  });
  // 轨道容器
  ok(!/class="bookbar segt"/.test(R('pages/stock/index.wxml')) && /wx:for="\{\{bookTops\}\}"/.test(R('pages/stock/index.wxml')), '看板顶卡 bookTops 缺或旧 bookbar 回潮（问499 b8412abe3）', bad);
  ok(/class="seg5 segt"/.test(R('components/pg-approve/index.wxml')) && /class="seg5 segt"/.test(R('components/pg-approve/index.wxml')), '审批 seg5 缺 segt', bad);
  ok(/class="segs segt[ "]/.test(R('pages/aiask/index.wxml')) && /class="seg3 segt"/.test(R('pages/aiask/index.wxml')) && /class="cptr segt"/.test(R('pages/aiask/index.wxml')), '问AI 三处容器缺 segt', bad);
  ok(/class="sf-seg segt"/.test(R('pages/aimem/perm.wxml')), 'AI 权限容器缺 segt', bad);
  ok(/class="sortseg segt"/.test(R('pages/inventory/index.wxml')), '库存排序容器缺 segt', bad);
  ok((R('pages/aiqc/index.wxml').match(/class="segt"/g) || []).length === 3, 'AI 质检页三处分段容器应为 3', bad);
  // 今日卡（组件本地同款）
  const tc = R('components/todaycard/index.wxss');
  ok(/\.tcs\{[^}]*rgba\(120,120,128/.test(tc) && /\.tcsi\.on\{[^}]*rgba\(255,255,255,\.98\)/.test(tc), '今日卡本地分段不是灰轨道＋白选中', bad);
  ok(!/\.tc\.hasg \.tcsi/.test(tc), '今日卡 hasg 旧青瓷选中残留', bad);
  ok(/\.tc\.lite \.tcs\{[^}]*#E6E5E3/.test(tc) && /\.tc\.lite \.tcsi\.on\{[^}]*#FFFFFF/.test(tc), '今日卡 .lite 降级缺', bad);
  // 弹层 .cpt 类撞名（容器与后面的标签 .cpt 同名致分段被改成小标签）：容器已改名
  ok(!/<view class="cpt">/.test(R('pages/aiask/index.wxml')), '问AI 引用弹层容器仍叫 cpt（与标签类撞名）', bad);
  return bad;
}
const bad0 = check(real);
bad0.forEach(m => { fails++; console.log('❌ ' + m); });
console.log('分段胶囊 ' + SITES.length + ' 行（15 处，常用客户含工具版）检查：' + (bad0.length ? '红 ' + bad0.length : '全绿'));
// 反证
const mut = (file, fn) => { const g = f => { const s = real(f); if (f !== file) return s; const t = fn(s); if (t !== s) g.hit = true; return t; }; return g; };   // 命中闸：替换没真改动文件（锚点过期）则 g.hit 不置位，反证记红
const CP = [
  ['撤看板顶卡', mut('pages/stock/index.wxml', s => s.replace('class="btop bt{{index}}"', 'class="btx bt{{index}}"'))],
  ['问AI页头撤 segt', mut('pages/aiask/index.wxml', s => s.replace('class="segs segt ', 'class="segs '))],
  ['撤今日卡灰轨道', mut('components/todaycard/index.wxss', s => s.replace(/rgba\(120,120,128/g, 'rgba(1,1,1'))],
  ['回写看板旧青瓷选中', mut('pages/stock/index.wxss', s => s + '\n.bkpill.on{ background:rgba(168,204,194,.78); }')],
  ['回写审批旧选中', mut('components/pg-approve/index.wxss', s => s + '\n.v2 .sg.on{ background:rgba(190,231,232,.72); }')],
  ['回写质检旧选中', mut('pages/aiqc/index.wxss', s => s + '\n.chip.on{ background:rgba(120,170,160,.45); }')],
  ['共享块混青绿', mut('app.wxss', s => s + '\n.segt{ background:rgba(92,170,172,.3); }')],
  ['撤 .lite 降级', mut('app.wxss', s => s.replace('.lite .segt{', '.lite .segtx{'))],
  ['弹层容器改回 cpt', mut('pages/aiask/index.wxml', s => s.replace('class="cptr segt"', 'class="cpt"'))],
];
CP.forEach(([n, R]) => { const b = check(R); total++; if (!R.hit) { fails++; console.log('❌ 反证「' + n + '」替换未命中（锚点过期或文件未读），反证无效，记红'); return; } if (!b.length) { fails++; console.log('❌ 反证「' + n + '」未变红'); } else console.log('  反证「' + n + '」红 ' + b.length + ' 条'); });
console.log(fails ? '❌ d4012 失败 ' + fails : '✅ d4012 全部通过');
process.exit(fails ? 1 : 0);
