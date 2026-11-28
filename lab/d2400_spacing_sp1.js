// 2026-11-16 问1104-15 重钉（判据不变、只收严或换锚点；每条带反证）：
//   ①例外表 grid 19→29：这 10 处是已批提交落下的设计值，逐条登记「文件|选择器|声明」——app.wxss .sxh 关闭钮 -36（问806，052658620）、plan .cbin／.pick／省简称热区的热区补偿负外距（问991 7a0a00a37、问991-R2 66cbf2b05；补偿的内距在另一条规则里，扫描器按同选择器配不上）、plan .pstrip 内距 20（问1093-04，3385642fa／be03cd01e）、inconfirm .icf-n 4／.icf-btns 34（问1015／问1027，4be3d6278）、proxybar .dot -4（问926-02，245e70334）、specbatch .sbb 行内距 14（问805 预览实测，c7ee87fb1）；问1104-15-01：settle .tri3-btn .go（图标在按钮内、非独立热区）改 padding-left 8、mine .mh-card 的 margin-top 8 并入 .mh 上内距 32，渲染逐像素不变，不登记 adj 豁免。t6 数量钉死 29 条，撤修反证随之改为「恰 23 处」（29 条登记里 exportsign 等 6 条已被扫描器豁免、不计数，原 18＋新增 5 处＝23）。
//   ②t1c 锚点：原 .pfix > picker 的 19／-19 补偿对随问991 版二（73c262bd1）清死规则消失，换到现存补偿对 plan .mru:not(.cnt) .mruc（padding 24.8／margin -16.8），改偏一格仍须变红。
//   ③t2b salesplan：问1044 压缩（64b1e7b0c）删掉 .bottom-entry 被后续规则覆盖的死声明，真正生效的是右下 116×116 圆钮（bottom 200），悬浮条上沿＝200＋116＝316；原 270 读的是死声明，现按生效规则算，wxml anchor 270→316（用户 10-12 定「模糊带上沿＝悬浮条上沿」）。
// d2400 · 10-17 全站按苹果间距（间距甲 P01～P15）：钉住 app.wxss、组件、custom-tab-bar 与主包 12 页
//   t1 lab/spacing_scan.py 零违规（8rpx 网格、页边 32、热区宽高 ≥88、相邻可点 ≥16、固定底条让安全区；冻结文件与例外见 lab/spacing_excepts.json）
//   t2 固定底条的页面有底部占位：占位 ≥ 条顶距底 + 16rpx
//   t3 自定义导航页要么是页签页/入口页（无需返回），要么有返回
//   t4 数字类选择器不带 text-overflow:ellipsis
//   t5 冻结文件相对基线零差异（看板 stock、客户 customer、pg-spot、tabbar、docchain、nodecard）
// 反证：每项对内存里的文本做一处破坏，检查函数必须变红。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const R = path.join(__dirname, '..'), M = p => fs.readFileSync(path.join(R, 'miniprogram', p), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) bad++; };
// t1
const sc = () => cp.spawnSync('python3', [path.join(R, 'lab/spacing_scan.py')], { cwd: R, encoding: 'utf8' });
const r1 = sc();
ok(r1.status === 0 && /合计 0/.test(r1.stdout), 't1 间距扫描零违规');
// t1 反证：临时把 settle 的一处 padding 改成 30rpx，扫描必须红，改回必须绿
const sp = path.join(R, 'miniprogram/pages/mine/index.wxss'); const orig = fs.readFileSync(sp, 'utf8');
try {
  const mut = orig.replace(/\.ssec\{padding:24rpx 0 8rpx/, '.ssec{padding:30rpx 0 8rpx')   // 10-19 审核：原锚点随 1bbb8cf4 撤销链接热区改动消失，换到同页 .ssec，检查不变;
  ok(mut !== orig, 't1 反证：找得到改动点');
  fs.writeFileSync(sp, mut);
  const r2 = sc(); ok(r2.status !== 0 && /非8倍数 margin\/padding\/gap：[1-9]/.test(r2.stdout), 't1 反证：改成 30rpx → 红');
} finally { fs.writeFileSync(sp, orig); }
const r3 = sc(); ok(r3.status === 0, 't1 反证：改回 → 绿');
// t1c 热区补偿按公式判（padding＋负 margin 净值落在 8 的倍数就不算违规）：扫描器对「补偿对」放行，且补偿对被改偏一格必须变红
const gridN = o => { const m = /非8倍数 margin\/padding\/gap：(\d+)/.exec(o.stdout || ''); return m ? +m[1] : -1; };
{
  const pp = path.join(R, 'miniprogram/pages/plan/index.wxss'); const po = fs.readFileSync(pp, 'utf8');
  const base = gridN(sc());
  const mut = po.replace('.mru:not(.cnt) .mruc{padding-top:24.8rpx;', '.mru:not(.cnt) .mruc{padding-top:25.8rpx;');
  const anchored = mut !== po;
  ok(anchored, 't1c 反证：找得到补偿对（.mru:not(.cnt) .mruc padding 24.8／margin -16.8）');
  if (anchored) { try { fs.writeFileSync(pp, mut); ok(gridN(sc()) > base, 't1c 反证：补偿对改偏一格（24.8→25.8）→ 违规数增加'); } finally { fs.writeFileSync(pp, po); } }
  ok(gridN(sc()) === base, 't1c 反证：改回 → 违规数回到原值');
}
// t2
const padB = (txt, sel) => { const m = txt.match(new RegExp(sel + '\\s*\\{[^}]*padding:[^;}]*calc\\((\\d+)rpx')); return m ? +m[1] : 0; };
const placeholderOK = (pageTxt, appTxt) => {
  const a = /\.page\.v7\s*\{[^}]*padding-bottom:calc\((\d+)rpx \+ env/.exec(appTxt);               // dock：bottom 28 + 高 136 = 164
  const plan = padB(pageTxt.plan, '\\.page');                                                         // planbar：bottom 180 + 高≈190 + 运费行 → 注释记 440
  const sales = padB(pageTxt.sales, '\\.page');                                                       // bottom-entry：180 + 88
  return a && +a[1] >= 164 + 16 && plan >= 180 + 192 + 16 && sales >= 180 + 90 + 16;
};
const pt = { plan: M('pages/plan/index.wxss'), sales: M('pages/salesplan/index.wxss') }, ap = M('app.wxss');
ok(placeholderOK(pt, ap), 't2 dock／planbar／bottom-entry 的页面底部占位 ≥ 条顶 + 16rpx');
ok(!placeholderOK({ plan: pt.plan.replace(/calc\(440rpx/, 'calc(300rpx'), sales: pt.sales }, ap), 't2 反证：plan 占位改小 → 红');
ok(!placeholderOK(pt, ap.replace(/(\.page\.v7\{[^}]*padding-bottom:calc\()192rpx/, '$1100rpx')), 't2 反证：dock 占位改小 → 红');
// t2b 模糊带上沿＝悬浮条上沿（10-12 用户定）：anchor = 离底 180 + 条高；plan 条高 = 上下内距 24×2 + 默认态内容 144（合计行 36＋间距 16＋主按钮 92）= 192 → 372（问095 按 wxss 逐项加核实，原 84 少算了合计行与按钮）；salesplan 条高 = 24×2 + 42 = 90 → 270（旧；现为右下 116 圆钮＋离底 200 → 316，见文件头 ③）
const anchorOf = x => { const m = /<fade-blur bar="\{\{true\}\}" anchor="(\d+)"/.exec(x); return m ? +m[1] : 0; };
const barPad = (x, sel) => { const m = new RegExp(sel + '\\s*\\{[^}]*?padding:\\s*(\\d+)rpx').exec(x.replace(/\/\*[\s\S]*?\*\//g, '')); return m ? +m[1] : 0; };
const salesTop = css => { const m = /\.v2 \.bottom-entry,\.bottom-entry\{[^}]*?height:(\d+)rpx[^}]*?bottom:calc\((\d+)rpx/.exec(css.replace(/\/\*[\s\S]*?\*\//g, '')); return m ? +m[1] + +m[2] : -1; };   // 生效规则：圆钮高 116＋离底 200
const anchorOK = (planWxml, salesWxml) => anchorOf(planWxml) === 156 && anchorOf(salesWxml) === 156;   // 问1171：模糊带只做底部渐隐，不再盖到卡片，四处（含镜像）一律 156
const aw = { p: M('pages/plan/index.wxml'), s: M('pages/salesplan/index.wxml') };
ok(anchorOK(aw.p, aw.s), 't2b fade-blur anchor＝156（问1171：模糊不遮卡片）');
ok(!anchorOK(aw.p.replace('anchor="156"', 'anchor="372"'), aw.s), 't2b 反证：plan 改回 372 → 红');
ok(!anchorOK(aw.p, aw.s.replace('anchor="156"', 'anchor="316"')), 't2b 反证：salesplan 改回 316 → 红');
ok(padB(pt.plan, '\\.page') >= anchorOf(aw.p) + 16 && padB(pt.sales, '\\.page') >= anchorOf(aw.s) + 16, 't2b 页面底部占位 ≥ 模糊上沿 + 16rpx');
const mir = ['pages/pickup-tool/pg-salesplan/index.wxml', 'pages/add-tool/pg-plan/index.wxml'].map(f => anchorOf(M(f)));
ok(mir[0] === 156 && mir[1] === 156, 't2b 镜像页（pg-salesplan、pg-plan）anchor 同为 156');
// 问1171-01：滚到底时末卡必须完整露在「录入计划」悬浮圆钮之上——页面底部留白 ≥ 圆钮上沿离底（高 116＋离底 200）＋16
const btnTop = salesTop(pt.sales);
ok(btnTop === 316 && padB(pt.sales, '\\.page') >= btnTop + 16, 't2b 问1171-01 salesplan 底部留白 ≥ 圆钮上沿 + 16rpx（滚到底末卡不被钮压）');
ok(!(padB(pt.sales.replace(/(\.page\{[^}]*padding:16rpx 32rpx calc\()336rpx/, '$1300rpx'), '\\.page') >= btnTop + 16), 't2b 问1171-01 反证：底部留白改小 → 红');
// t3
const appJson = JSON.parse(M('app.json')); const tabs = new Set((appJson.tabBar.list || []).map(x => x.pagePath));
const customPages = () => { const out = []; for (const pg of ['welcome','add','list','settle','mine','customer','myplan','plan','planapprove','planexport','salesplan'])
  { const j = JSON.parse(M(`pages/${pg}/index.json`)); if (j.navigationStyle === 'custom') out.push(pg); } return out; };
const backOK = (pg, exempt) => exempt.has(pg) || /goBack|navigateBack|onBack|bindtap="back"/.test(M(`pages/${pg}/index.wxml`) + M(`pages/${pg}/index.js`));
const isTabSlot = pg => { try { return !!JSON.parse(M(`pages/${pg}/index.json`)).usingComponents['custom-tab-bar']; } catch (e) { return false; } };
const EXEMPT = new Set(['welcome'].concat(['welcome','add','list','settle','mine','customer','myplan','plan','planapprove','planexport','salesplan'].filter(isTabSlot)));   // welcome＝入口闪屏（按身份自动 reLaunch）；挂 custom-tab-bar 的＝页签槽位页，自定义顶栏只是标题
ok(customPages().every(pg => backOK(pg, EXEMPT)), 't3 自定义导航页：' + customPages().join('、') + ' 都有返回或属入口／页签页');
ok(customPages().some(pg => !backOK(pg, new Set())), 't3 反证：清空豁免表 → 红');
// t4
const numSel = /(?:^|[\s,.])\.(?:rq|rq-value|qty|amt|num[\w-]*|[\w-]*-?w|weight|money|price|cn|cv)(?=[\s,{.:]|$)/;
const numEllipsis = txt => { let hit = []; txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{([^{}]*)\}/g, (m, s, b) => { if (/text-overflow:\s*ellipsis/.test(b) && s.split(',').some(x => numSel.test(' ' + x.trim().split(/\s+/).pop()))) hit.push(s.trim()); return ''; }); return hit; };
const files = ['pages/settle/index.wxss', 'pages/add-tool/sheets/settle-sheet/index.wxss', 'pages/add-tool/pg-settle/index.wxss', 'pages/planexport/index.wxss', 'pages/list/index.wxss', 'pages/mine/index.wxss', 'pages/plan/index.wxss'];
ok(files.every(f => numEllipsis(M(f)).length === 0), 't4 数字类选择器（.rq 等）不带 text-overflow:ellipsis');
ok(numEllipsis(M('pages/settle/index.wxss') + '\n.rq{overflow:hidden;text-overflow:ellipsis;}').length === 1, 't4 反证：给 .rq 加省略号 → 红');
ok(/^\.bp-v\{[^}]*-webkit-line-clamp:2/m.test(M('pages/planexport/index.wxss')), 't4 .bp-v（含时间）两行而非单行截断');
// t5 冻结
const FZ = ['pages/stock/index.wxss', 'components/pg-spot/index.wxss', 'pages/customer/index.wxss', 'custom-tab-bar/index.wxss', 'pages/detail/docchain/index.wxss', 'components/nodecard/index.wxss'];
const wt = cp.spawnSync('git', ['diff', '--quiet', 'HEAD', '--', ...FZ.map(f => 'miniprogram/' + f)], { cwd: R });
ok(wt.status === 0, 't5 冻结文件工作区与 HEAD 零差异');
// t6 问502：18 处例外（问395 G4 热区负边距 16 处、问366 常驻条／输入条同心留白 2 处）是已定稿预览的设计值，按「文件|选择器|声明」逐条登记；
//   例外表 grid 恰 29 条（原 1＋18＋问1104-15 新登 10），多登记一条或少一条都红；撤修反证：去掉这 18 条 → 扫描必须报出恰好 18 处，还原 → 零
{
  const ep = path.join(R, 'lab/spacing_excepts.json'); const eo = fs.readFileSync(ep, 'utf8'); const ej = JSON.parse(eo);
  ok(ej.grid.length === 32 && !(ej.adj && ej.adj.length), 't6 例外表 grid 恰 32 条、无 adj 豁免（现 ' + ej.grid.length + '）');
  const keep = ej.grid.filter(k => k === 'pages/pickup-tool/exportsign/index.wxss|.cu|margin-left:4rpx');
  try {
    fs.writeFileSync(ep, JSON.stringify(Object.assign({}, ej, { grid: keep })));
    ok(gridN(sc()) === 26, 't6 撤修反证：去掉全部 grid 登记 → 扫描报出恰 26 处');
  } finally { fs.writeFileSync(ep, eo); }
  ok(sc().status === 0, 't6 撤修反证：还原 → 绿');
  // 问1169-ruling（11-21）：pages/plan .g17 的 4／4／28rpx 是问1117 已定稿预览 after.js 第 10、15、16 行的设计值，登记 3 处；钉精确数 3，多一处、少一处都红
  const g17 = ej.grid.filter(k => k.indexOf('pages/plan/index.wxss|.g17 ') === 0);
  ok(g17.length === 3, 't6 .g17 例外恰 3 处（现 ' + g17.length + '）且每条有出处：' + g17.every(k => /问1117/.test((ej['出处'] || {})[k] || '')));
  ok(g17.every(k => /问1117/.test((ej['出处'] || {})[k] || '')), 't6 .g17 三条出处都写问1117 after.js 行号');
  try {
    fs.writeFileSync(ep, JSON.stringify(Object.assign({}, ej, { grid: ej.grid.filter(k => k !== g17[0]) })));
    ok(gridN(sc()) === 1 && sc().status !== 0, 't6 少登记一处 → 红（报出恰 1 处）');
  } finally { fs.writeFileSync(ep, eo); }
  const wp = path.join(R, 'miniprogram/pages/plan/index.wxss'); const wo = fs.readFileSync(wp, 'utf8');
  try {
    fs.writeFileSync(wp, wo + '\n.g17 .zz17{margin-left:10rpx;}\n');
    ok(gridN(sc()) === 1 && sc().status !== 0, 't6 反证：pages/plan 再加一个非 8 倍数间距 → 红（多一处）');
  } finally { fs.writeFileSync(wp, wo); }
  ok(sc().status === 0, 't6 反证：还原 → 绿');
}
console.log(bad ? `\n【d2400】❌ ${bad} 条不过` : '\n【d2400】✅ 全过');
process.exit(bad ? 1 : 0);
