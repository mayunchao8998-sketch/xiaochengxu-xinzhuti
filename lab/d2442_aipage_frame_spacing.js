// 2026-10-17 P80/P81/P85/P89/P90 AI 页：顶栏与返回、今天先办纯函数与岗位名单、动作行与新点踩原因、
// 2026-10-31 只换锚点，判据不变：任务12 aiask 去快捷钮／推荐行图标，原「存在」类断言换成「不存在」（只更严）
// 间距扫描四项（A/B/C/D/E）钉子、遮挡／返回／文字／溢出静态钉子。每组带反证（临时改盘上文件，finally 还原）。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path'), cp = require('child_process');
const R = path.join(__dirname, '..', 'miniprogram');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
const rdAbs = p => fs.readFileSync(p, 'utf8');
function loadT() { const p = path.join(R, 'pages/aiask/aitoday.js'); delete require.cache[p]; return require(p); }
function withFile(rel, fn, edit) {
  const p = path.join(R, rel), o = fs.readFileSync(p, 'utf8');
  try { fs.writeFileSync(p, edit(o)); return fn(); } finally { fs.writeFileSync(p, o); loadT(); }
}
// ---- P81 今天先办：顶栏段与岗位名单
function suiteT(tag) {
  const T = loadT();
  ok(T.segsOf('guest').join() === 'ask', tag + '客户只留「问 AI」');
  ok(T.segsOf('wenxi').length === 0 && T.segsOf('').length === 0 && T.segsOf('boss.x').length === 0, tag + '闻喜库和读不到岗位没有段');
  ok(['boss', 'admin', 'keeper', 'purchase', 'sales'].every(r => T.segsOf(r).join() === 'today,ask'), tag + '五个内部岗位两段（问439 撤「我的数」）');
  ok(['boss', 'keeper', 'purchase', 'sales'].every(r => T.entriesOf(r).length === 2) && T.entriesOf('admin').length === 0, tag + '四岗各两个大胶囊入口、运维 0 个（问440／问444）');
  ok(T.entriesOf('guest').length === 0 && T.entriesOf('wenxi').length === 0, tag + '客户和闻喜库没有入口');
  ok(T.numText(1000) === '999+' && T.numText(999) === '999' && T.numText(0) === '0', tag + '待办数 999+');
}
suiteT('');
// ---- P80 顶栏：返回、避让胶囊、热区
const wx = rd('pages/aiask/index.wxml'), v9 = rd('pages/aiask/index.wxss'), ix = rd('pages/aiask/index.wxss'), js = rd('pages/aiask/index.js');
ok(/class="nbk" bindtap="navBack"/.test(wx) && /padding-right:\{\{capR\}\}px/.test(wx) && /padding-top:\{\{sbH\}\}px/.test(wx), 'P80 顶栏有返回、让状态栏、让微信胶囊');
ok(/\.nbk\{[^}]*(width:88rpx|min-width:88rpx)/.test(v9) || /\.nbk\{[^}]*height:88rpx/.test(v9), 'P80 返回钮热区 88rpx');
ok(/navBack\(\)\s*\{[\s\S]{0,260}goHome/.test(js), 'P80 无上一页落本岗首页 goHome');
ok(/class="navph"/.test(wx), 'P90 导航占位在，首块内容不被吸顶盖住');
// ---- P85 动作行与点踩原因
// 10-31 问290：动作行改 Claude 式线条图标（复制、重答菜单）＋气泡下小笔改了再问，不再是文字胶囊
ok(/<view class="ic i-copy[^"]*"[^>]*bindtap="copyMsg"/.test(wx) && /<view class="ic i-retry"[^>]*tap="rtMenuTap"/.test(wx) && /<view class="mpen"[^>]*bindtap="editAsk"/.test(wx) && !/<view class="pl"[^>]*bindtap="(editAgain|copyMsg)"/.test(wx), 'P85 动作行 复制／重新回答 是线条图标，改了再问是气泡下小笔，无文字胶囊');
// 10-29 审核换钉：问164 规格 58 行「删等待行的停止，只留发送钮变停止」；改为钉死：.stopb 不得回来，发送钮生成中显停止图标、读屏为「停止」、点了走 send（内分停止）。
ok(!/class="[^"]*\bstopb\b/.test(wx) && /<view class="sendb [^"]*"[^>]*bindtap="send"[^>]*aria-label="\{\{typing \|\| thinking \? '停止' : '发送'\}\}"><!--[^>]*--><view class="stp" wx:if="\{\{typing \|\| thinking\}\}">/.test(wx), 'P85 生成中发送钮变「停止」，等待行不再另出停止（问164-58）');
ok(/class="egl" wx:if="\{\{thinking && !lite\}\}"/.test(wx), 'P85 生成中边缘彩光，lite 不出');
ok(/BAD_REASONS = \['数不对', '不是我问的', '漏了东西', '太慢'\]/.test(js), 'P85 点踩抽屉原因为新四项');
const cf = rdAbs(path.join(__dirname, '../cloudfunctions/ai/index.js'));
const m = cf.match(/const BAD_REASONS = (\[[^\]]*\])/);
const SV = m ? eval(m[1]) : [];
ok(['数不对', '不是我问的', '漏了东西', '太慢'].every(x => SV.includes(x)), 'P85 服务端收新四项');
ok(['没答到点上', '太啰嗦', '其他'].every(x => SV.includes(x)), 'P85 服务端仍收旧原因');
ok(!SV.includes('随便写') && !SV.includes(''), 'P85 服务端白名单不含未知原因');
// ---- P89 扫描四项（及相邻间距 E）
function scanNow() { return JSON.parse(cp.execSync('python3 ' + path.join(__dirname, 'aipage_scan.py') + ' --json').toString()); }
const S0 = scanNow();
ok(S0.B === 0 && S0.C === 0 && S0.D === 0 && S0.E === 0, 'P89 页边 32、热区 88（宽高都扫）、底条让安全区、相邻可点 ≥16 全为 0：' + JSON.stringify(S0));
ok(S0.A <= 143, 'P89 非 8 倍数不高于本版 143（基线 153）：' + S0.A);
// ---- P90 遮挡／返回／文字／溢出
ok(/safe-area-inset-bottom/.test(ix.match(/\.foot\{[^}]*\}/)[0]) && /\.page\{[^}]*calc\(408rpx \+ env\(safe-area-inset-bottom\)\)/.test(ix), 'P90 固定底条让安全区，页面有底部占位（P83-6 由 340 加到 408，同一正则形状）');
ok(!/\.(num|dgt|cnt|badge|ttn-n|mnum|bign)[\w-]*\{[^}]*text-overflow\s*:\s*ellipsis/.test(ix + v9), 'P90 数字类 class 不带 text-overflow:ellipsis');
ok(/\.nav\{[^}]*position:fixed/.test(v9) && /class="navph"/.test(wx), 'P90 吸顶导航有等高占位');
ok(/nbk/.test(wx) && /nbk/.test(v9), 'P90 自定义导航页有返回');
// ---- P83-6／P83-7 悬浮条不压内容、「内容由AI生成」不压输入框
const pinsP83 = (css, wxml) => {
  const c = css.replace(/\s+/g, ' ');
  const bot = n => ((c.match(/\.foot\{[^}]*bottom:calc\((\d+)rpx \+ env/) || [])[1] | 0) >= n;
  const g = css.match(/\.aigen\{[^}]*\}/)[0];
  return [
    ['P83-6a 消息区底部占位 ≥ 悬浮条整叠（两钮 2×72＋间距 16×2＋输入条实高约 154＋底边 56＋间隙 16）：≥408rpx', ((c.match(/(?:^|[ }])\.page\{[^}]*calc\((\d+)rpx \+ env/) || [])[1] | 0) >= 408],
    ['P83-6b 问207 快捷钮行作废：不再有 .hasq 抬高与占位规则，.foot 底距固定 64rpx', !/\.page\.hasq/.test(c) && ((c.match(/\.foot\{[^}]*bottom:calc\((\d+)rpx \+ env/) || [])[1] | 0) === 64],
    ['P83-7a 输入条底边抬到「内容由AI生成」（行高 28＋顶距 8＋底 10）之上：.foot 底距 ≥56rpx', bot(56)],
    ['P83-7b 「内容由AI生成」仍在 dockq 里、文字一字不改', /<view class="aigen">内容由AI生成<\/view>/.test(wxml) && /text-align:center/.test(g)]
  ];
};
for (const [m, v] of pinsP83(ix, wx)) ok(v, m);
// ---- P83-11 顶部分段滑块收进槽内：滑块高＋2×内缩 ≤ 槽高，四边内缩一致，圆角同心，无负外距
// 2026-11-01 合并预演：问329（用户令）把 AI 页分段控件统一成 app.wxss 的 .segt（槽）／.segi（滑块），页内旧 .segs／.sg 已删；
//   P83-11 的三条断言原样保留，改为对 .segt／.segi 判：槽高＝若声明了 height 则取之，否则＝滑块高＋2×内缩（由内容撑出）
const AX = rd('app.wxss');
const pinsP8311 = css => {
  const c = css.replace(/\s+/g, ' ');
  const num = (re) => ((c.match(re) || [])[1] | 0);
  const segP = num(/\.segt\{[^}]*?padding:(\d+)rpx/), segR = num(/\.segt\{[^}]*?border-radius:(\d+)rpx/);
  const sgH = num(/\.segi\{[^}]*?(?:min-)?height:(\d+)rpx/), sgR = num(/\.segi\{[^}]*?border-radius:(\d+)rpx/);
  const segHdecl = num(/\.segt\{[^}]*?[^-]height:(\d+)rpx/), segH = segHdecl || (sgH + 2 * segP);
  const sg = (c.match(/\.segi\{[^}]*\}/) || [''])[0];
  return [
    ['P83-11a 滑块高＋2×内缩 ≤ 槽高，且内缩 ≥4rpx', segP >= 4 && sgH > 0 && sgH + 2 * segP <= segH],
    ['P83-11b 滑块圆角＝槽圆角−内缩（同心；槽 999 按半高取 ' + (segH / 2) + '，滑块圆角 ' + sgR + '，问113-D）', sgR > 0 && (sgR === segR - segP || sgR === Math.min(segR, segH / 2) - segP || (sgR === 999 && segR === 999))],
    ['P83-11c 滑块无负外距、不按槽沿溢出', !/margin:[^;}]*-\d/.test(sg) && sg.length > 0 && !/position:absolute/.test(sg)]
  ];
};
for (const [m, v] of pinsP8311(AX)) ok(v, m);
// ---- 问031 数格保护文字：列内左右 ≥16rpx、数字不省略号；320pt 以下单位落下一行、数字降档（长数再降）
const pins031 = css => {
  const c = css.replace(/\s+/g, ' ');
  const base = (c.match(/\.page\.v8 \.grid \.gc > \.gv\{[^}]*\}(?= @media \(max-width:340px\))/) || [''])[0];
  const med = (c.match(/@media \(max-width:340px\)\{ \.page\.v8 \.grid \.gc > \.gv\{[^}]*\} \.page\.v8 \.grid \.gc > \.gv\.s\{[^}]*\} \}/) || [''])[0];
  const n = re => ((med.match(re) || [])[1] | 0);
  const pad = x => ((base.match(new RegExp('padding-' + x + ':(\\d+)rpx')) || [])[1] | 0);
  return [
    ['问031a 数格列内左右各留 ≥16rpx、数字不换行不截断', pad('left') >= 16 && pad('right') >= 16 && /white-space:nowrap/.test(base) && /overflow:visible/.test(base) && !/text-overflow/.test(base + med)],
    ['问031b 320pt 以下数字降档（≤32rpx），长数再降（≤24rpx）', n(/\.gv\{[^}]*?font-size:(\d+)rpx/) > 0 && n(/\.gv\{[^}]*?font-size:(\d+)rpx/) <= 32 && n(/\.gv\.s\{[^}]*?font-size:(\d+)rpx/) > 0 && n(/\.gv\.s\{[^}]*?font-size:(\d+)rpx/) <= 24],
    ['问031c 单位写进标签（问031-2）：数字格里不再有 .gu 单位、样式里也无 .gu 规则', !/class="gu"/.test(wx) && !/\.gu\s*\{/.test(css) && /kl: g\.u \? g\.k \+ '（' \+ g\.u \+ '）' : g\.k/.test(js) && (wx.match(/\{\{g\.kl \|\| g\.k\}\}/g) || []).length >= 3]
  ];
};
for (const [m, v] of pins031(ix)) ok(v, m);
// ---- P83-13 悬浮条实高 → 底部占位（输入框长高时占位跟着变；静态 408/528 仍是初始值）
const pinsP8313 = (wxml, jsT, css) => [
  ['P83-13a 输入框挂 bindlinechange，且 onLineChange 触发量高', /<textarea[^>]*class="inp"[^>]*bindlinechange="onLineChange"/.test(wxml) && /onLineChange\(\)\s*\{\s*this\.measureFoot\(\);/.test(jsT)],
  ['P83-13b 根节点占位绑定 footPad（仅「问 AI」页）', /class="v8 page[^"]*"\s+style="\{\{seg === 'ask' && footPad \? 'padding-bottom:' \+ footPad \+ 'px' : ''\}\}"/.test(wxml)],
  ['P83-13c 量 .foot 实高：createSelectorQuery().select(\'.foot\')，占位＝屏高−顶＋16rpx（含 safe-area）并 setData footPad', /createSelectorQuery\(\)\.select\('\.foot'\)\.boundingClientRect/.test(jsT) && /H - \(r\.top \+ lift\) \+ 16 \* W \/ 750/.test(jsT) && /if \(pad !== this\.data\.footPad\) this\.setData\(\{ footPad: pad \}\)/.test(jsT)],
  ['P83-13d 输入与新消息后也量', /onInput\(e\)[^\n]*this\.measureFoot\(\)/.test(jsT) && /this\.setData\(\{ msgs, scrollTo[^\n]*\n\s*KEEP\.save\(this\);\n\s*this\.measureFoot\(\);/.test(jsT)],
  ['P83-13e 静态占位 408 保留作初始值（问207：快捷钮行作废，480 占位随 hasq 一并去掉）', /(?:^|[ }])\.page\{[^}]*calc\(408rpx/.test(css.replace(/\s+/g, ' ')) && !/\.page\.hasq/.test(css)]
];
for (const [m, v] of pinsP8313(wx, js, ix)) ok(v, m);
// ---- 反证
try {
  withFile('pages/aiask/aitoday.js', () => { const T = loadT(); ok(!(T.segsOf('wenxi').length === 0), '反证1：放开岗位名单应被抓到'); },
    o => o.rg("['boss', 'admin', 'keeper', 'purchase', 'sales'].indexOf(role) < 0", 'false'));
  // 反证 2：去掉 .foot 的安全区，D 应非 0
  const p = path.join(R, 'pages/aiask/index.wxss'), o = fs.readFileSync(p, 'utf8');
  try { fs.writeFileSync(p, o.rg('.foot{ position:fixed; left:32rpx; right:32rpx; bottom:calc(64rpx + env(safe-area-inset-bottom));', '.foot{ position:fixed; left:32rpx; right:32rpx; bottom:16rpx;')); ok(scanNow().D > 0, '反证2：底条不让安全区应被扫描抓到'); } finally { fs.writeFileSync(p, o); }
  // 2026-10-18：问077 给停止钮加了 padding:0 24rpx，注入锚点随之更新（原锚点失配致注入空转）
  // 反证 3：给 .stopb 加 margin-left:8rpx，E 应非 0；把 .sendb ::after 去掉，C 应非 0
  const p2 = path.join(R, 'pages/aiask/index.wxss'), o2 = fs.readFileSync(p2, 'utf8');
  // 10-29 审核：问164-58 删了 .stopb，反证 3 改注入动作行文字钮 .pl 间距 32→8，并钉死注入确实生效
  try { const inj3 = o2.rg('.pl{ position:relative; display:flex; align-items:center; height:64rpx; padding:0; margin-right:32rpx;', '.pl{ position:relative; display:flex; align-items:center; height:64rpx; padding:0; margin-right:8rpx;'); ok(inj3 !== o2, '反证3 注入锚点命中'); fs.writeFileSync(p2, inj3); ok(scanNow().E > 0, '反证3：相邻可点间距 8rpx 应被扫描抓到'); } finally { fs.writeFileSync(p2, o2); }
  try { fs.writeFileSync(p2, o2.rg('.sendb::after{', '.zzz::after{').rg('.sendb{ width:64rpx; height:64rpx;', '.sendb{ width:56rpx; height:56rpx;')); ok(scanNow().C > 0, '反证4：发送钮缩回 80rpx 且去掉外扩热区应被扫描抓到'); } finally { fs.writeFileSync(p2, o2); }
  try { fs.writeFileSync(p, rdAbs(p).rg('.page{ min-height:100vh;', '.pagex{ min-height:100vh;').rg('.alink{', '.alink{ margin-left:2rpx;')); ok(scanNow().E > 0, '反证5：2rpx 相邻间距应被扫描抓到'); } finally { fs.writeFileSync(p, o); }
  // 反证 6：服务端白名单放开未知原因
  const pc = path.join(__dirname, '../cloudfunctions/ai/index.js'), oc = rdAbs(pc);
  try { fs.writeFileSync(pc, oc.rg("'太啰嗦', '其他']", "'太啰嗦', '其他', '随便写']")); const m2 = rdAbs(pc).match(/const BAD_REASONS = (\[[^\]]*\])/); ok(eval(m2[1]).includes('随便写'), '反证6：白名单被改动能被读到（用于上方未知原因断言）'); } finally { fs.writeFileSync(pc, oc); }
  // 反证 7：数字类 class 带 ellipsis 应被正则抓到
  const bad = '.num{ overflow:hidden; text-overflow:ellipsis; }';
  ok(/\.(num|dgt|cnt|badge|ttn-n|mnum|bign)[\w-]*\{[^}]*text-overflow\s*:\s*ellipsis/.test(bad), '反证7：数字类 ellipsis 正则能抓到');
  // 反证 8～11：P83-6/7 钉子各自应能抓到退回
  const pw = path.join(R, 'pages/aiask/index.wxss'), ow = fs.readFileSync(pw, 'utf8');
  const redP = (m, f, t) => { try { fs.writeFileSync(pw, ow.split(f).join(t)); ok(ow.indexOf(f) >= 0 && pinsP83(rdAbs(pw), wx).some(x => !x[1]), m); } finally { fs.writeFileSync(pw, ow); } };
  redP('反证8：占位退回 340 应被抓到', 'calc(408rpx + env(safe-area-inset-bottom))', 'calc(340rpx + env(safe-area-inset-bottom))');
  redP('反证9：快捷钮行的抬高规则残留应被抓到', '.dockq{ position:fixed;', '.page.hasq .foot{ bottom:calc(160rpx + env(safe-area-inset-bottom)); }\n.dockq{ position:fixed;');
  redP('反证10：.foot 底距退回 16 应被抓到', 'bottom:calc(64rpx + env(safe-area-inset-bottom)); z-index:20;', 'bottom:calc(16rpx + env(safe-area-inset-bottom)); z-index:20;');
  [['反证12：输入框不监听行数变化', wx.split('bindlinechange="onLineChange"').join(''), js], ['反证13：根节点占位不绑 footPad', wx.rg('footPad ? ', 'false ? '), js], ['反证14：不量 .foot 实高', wx, js.rg("select('.foot')", "select('.fo')")], ['反证15：输入时不再量', wx, js.rg(/(onInput\(e\) \{[^\n]*?)this\.measureFoot\(\);/, '$1')], ['反证16：静态初始占位被删', wx, js, ix.rg('calc(408rpx + env', 'calc(8rpx + env')]].forEach(([m, w2, j2, c2]) => ok(!pinsP8313(w2, j2, c2 || ix).every(x => x[1]), m));
  [['反证17：滑块高度回到 88 与槽齐平（伸出凹槽）', AX.rg('.segt{ display:flex; align-items:stretch;', '.segt{ height:88rpx; display:flex; align-items:stretch;')], ['反证18：滑块圆角与槽不同心', AX.rg('justify-content:center; box-sizing:border-box; border-radius:44rpx; font-size:var(--fs-2); font-weight:400;', 'justify-content:center; box-sizing:border-box; border-radius:24rpx; font-size:var(--fs-2); font-weight:400;')], ['反证19：滑块带负外距', AX.rg('.segi{ position:relative;', '.segi{ margin:0 -4rpx 0 0; position:relative;')], ['反证20：槽内缩被去掉', AX.rg('.segt{ display:flex; align-items:stretch; padding:8rpx;', '.segt{ display:flex; align-items:stretch; padding:0;')]].forEach(([m, c2]) => ok(c2 !== AX && !pinsP8311(c2).every(x => x[1]), m));
  [['反证21：数格列内左右留白去掉', ix.rg('.page.v8 .grid .gc > .gv{ padding-left:16rpx; padding-right:16rpx;', '.page.v8 .grid .gc > .gv{ padding-left:0; padding-right:0;')], ['反证22：数格数字加省略号', ix.rg('white-space:nowrap; overflow:visible; }\n@media (max-width:340px)', 'white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }\n@media (max-width:340px)')], ['反证23：320pt 数字不降档', ix.rg('.gv{ font-size:32rpx; line-height:44rpx; }', '.gv{ font-size:44rpx; line-height:44rpx; }')], ['反证24：把单位又放回数字格（样式里加 .gu 规则）', ix.rg('@media (max-width:340px){', '@media (max-width:340px){ .page.v8 .grid .gc > .gv .gu{ display:block; }')]].forEach(([m, c2]) => ok(c2 !== ix && !pins031(c2).every(x => x[1]), m));
  ok(!pinsP83(ix, wx.split('内容由AI生成').join('内容由 AI 生成')).every(x => x[1]), '反证11：合规文字被改一个字应被抓到');
} finally { loadT(); }
suiteT('复原后 ');
ok(scanNow().E === 0 && scanNow().D === 0, '复原后扫描 D/E 回 0');
console.log(fail ? `❌ d2442 ${fail} 条失败` : `✅ d2442 全部通过（共 ${pass} 条）`);
process.exit(fail ? 1 : 0);
