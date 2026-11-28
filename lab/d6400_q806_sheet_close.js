// d6400 · 问806 全站半屏右上关闭钮
// 断言：①共用 sheet 组件：关闭钮 88×88 中性玻璃圆（热区≥88）、叉用集中图标 .zx、点了发 close；全站无宿主再 hide-close
//       ②标题→表头距离照预览（顶到钮 40、钮 88、钮到内容 16）
//       ③自写半屏（清单 114～116、118～162）逐个有关闭钮、处理函数存在、遮罩点击原样保留；下拉手势原样保留
//       ④不加底色；闻喜库（pages/wxtask）零改动
// 反证：删一个钮／热区改 80／加回 hide-close／遮罩点击被删／钮里写实心色／wxtask 混入 sxb，都必须变红
// 用法：node lab/d6400_q806_sheet_close.js
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'); const MP = path.join(ROOT, 'miniprogram');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rdReal = f => fs.readFileSync(path.join(MP, f), 'utf8');
const walk = (d, o = []) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) { if (n !== 'node_modules') walk(p, o); } else o.push(p); } return o; };
const ALL = walk(MP).map(p => path.relative(MP, p));
const notWx = f => !/^pages\/wxtask\//.test(f);

// 自写半屏表：[文件, 关闭处理函数, 遮罩保留的写法（原样应仍在）, 标题是否让位]
const OWN = [
  ['pages/aiask/index.wxml', 'closeExport', 'class="scrim" bindtap="closeExport"'],
  ['pages/aiask/index.wxml', 'closeDrawer', 'class="scrim" bindtap="closeDrawer"'],
  ['pages/aiask/index.wxml', 'snapClose', 'class="scrim" bindtap="snapClose"'],
  ['pages/aiask/index.wxml', 'upClose', 'class="scrim" bindtap="upClose"'],
  ['pages/aiask/index.wxml', 'closeSrc', 'class="scrim" bindtap="closeSrc"'],
  ['pages/aiask/c88.wxml', 'closeC88', 'class="scrim" bindtap="closeC88"'],
  ['pages/aiask/snap/index.wxml', 'locChoose', 'class="scrim"'],
  ['pages/aiask/snap/index.wxml', 'srcClose', 'class="scrim" bindtap="srcClose"'],
  ['pages/aiask/hist/index.wxml', 'exClose', 'class="hmk" bindtap="exClose"'],
  ['pages/aiask/hist/index.wxml', 'shClose', 'class="hmk" bindtap="shClose"'],
  ['pages/aiask/hist/index.wxml', 'sheetClose', 'class="hmk" bindtap="sheetClose"'],
  ['pages/aiask/hist/sess/index.wxml', 'menuClose', 'class="sc3" bindtap="menuClose"'],
  ['pages/aiask/hist/sess/index.wxml', 'focusCancel', 'class="sc3" bindtap="focusCancel"'],
  ['pages/aiask/hist/sess/index.wxml', 'packClose', 'class="sc3" bindtap="packClose"'],
  ['pages/aimem/index.wxml', 'closeAll', 'class="scrim" bindtap="closeAll"'],
  ['pages/aigrant/index.wxml', 'cancelRevoke', 'class="sc3" bindtap="cancelRevoke"'],
  ['pages/ledgerdraft/index.wxml', 'closeShare', 'class="sc3" bindtap="closeShare"'],
  ['pages/ledgerdraft/index.wxml', 'closeNotes', 'class="sc3" bindtap="closeNotes"'],
  ['pages/aistats/index.wxml', 'closeQuota', 'class="qmask" wx:if="{{qOpen}}" bindtap="closeQuota"'],
  ['pages/aistats/index.wxml', 'gvRollClose', 'class="rsmask" wx:if="{{gvOpen}}" bindtap="gvRollClose"'],
  ['pages/aistats/index.wxml', 'closeRun', 'class="rsmask" wx:if="{{rsOpen}}" bindtap="closeRun"'],
  ['pages/aistats/index.wxml', 'closeExam', 'bindtap="closeExam" catchtouchmove="noop"></view>\n    <view class="sxh rsheet"'],
  ['pages/prices/index.wxml', 'closeBd', 'class="bd-dim" wx:if="{{bdSheet}}" bindtap="closeBd"'],
  ['pages/opsfix/plancols.wxml', 'closeSheet', 'class="mask" wx:if="{{sheet}}" bindtap="closeSheet"'],
  ['pages/aitrade/remind.wxml', 'closeSheet', 'class="mask" wx:if="{{sheet}}" bindtap="closeSheet"'],
  ['pages/aitrade/detail.wxml', 'dfClose', 'class="mask" wx:if="{{df}}" bindtap="dfClose"'],
  ['pages/aitrade/detail.wxml', 'vfClose', 'class="mask" wx:if="{{vf}}" bindtap="vfClose"'],
  ['pages/aitrade/detail.wxml', 'dpClose', 'class="mask" wx:if="{{dp}}" bindtap="dpClose"'],
  ['pages/inventory/index.wxml', 'closeBatch', 'class="mask" wx:if="{{batchOpen}}" bindtap="closeBatch"'],
  ['pages/list/index.wxml', 'closeF', 'class="dmask" wx:if="{{fOpen}}" catchtap="closeF"'],
  ['pages/list/index.wxml', 'closeSheet', 'class="dmask" wx:if="{{sheetOpen}}" bindtap="closeSheet"'],
  ['pages/list/index.wxml', 'closeExp', 'class="xmask" wx:if="{{expOpen}}" bindtap="closeExp"'],
  ['pages/list/index.wxml', 'closeX', 'class="xmask" wx:if="{{exOpen}}" bindtap="closeX"'],
  ['pages/list/index.wxml', 'closeDocRange', 'class="dmask" wx:if="{{docOpen}}" bindtap="closeDocRange"'],
  ['pages/list/index.wxml', 'closeUnitPick', 'class="dmask" wx:if="{{uOpen}}" catchtap="closeUnitPick"'],
  ['pages/stock/index.wxml', 'closeKpi', 'class="kmask" wx:if="{{kpiSheet}}" bindtap="closeKpi"'],
  ['pages/detail/index.wxml', 'closeActConfirm', 'wx:if="{{actConfirmOpen}}" catchtap="closeActConfirm"'],
  ['pages/docedit/index.wxml', 'closeNotes', 'class="mask" wx:if="{{noteSheet || verSheet}}" catchtap="closeNotes"'],
  ['pages/docedit/index.wxml', 'closeVer', 'class="mask" wx:if="{{noteSheet || verSheet}}" catchtap="closeNotes"'],
  ['pages/plandraft/index.wxml', 'sheetClose', 'class="mask" wx:if="{{sheet}}" bindtap="sheetClose"'],
  ['pages/plandraft/index.wxml', 'fullCancel', 'class="mask" wx:if="{{fullShow}}" bindtap="fullCancel"'],
  ['pages/arbook/terms/index.wxml', 'close', 'class="mask" bindtap="close"'],
  ['pages/arbook/pay/index.wxml', 'close', 'class="mask" bindtap="close"'],
  ['pages/arbook/statement/index.wxml', 'closeSheet', 'class="mask" bindtap="closeSheet"'],
  ['pages/arbook/collect/index.wxml', 'closeSheet', 'class="mask" bindtap="closeSheet"'],
  ['pages/import/index.wxml', 'onOvrCancel', 'class="ovr-mask" wx:if="{{ovrShow}}" catchtap="onOvrCancel"'],
  ['components/ai-confirm/index.wxml', 'onClose', 'class="acf-mask" wx:if="{{show}}" catchtap="onClose"']
];
// 原本已有右上关闭钮、本次改成同款玻璃圆的（行内版 sxb-in）
const INLINE = [];
const INLINE_OLD = [
  ['pages/aiask/index.wxml', 'snapClose'], ['pages/prices/index.wxml', 'closeBd'],
  ['pages/list/index.wxml', 'closeDocRange'], ['pages/list/index.wxml', 'closeUnitPick']
];

function run(rd, files, tag) {
  const r = [];
  const T = (c, m) => r.push([!!c, m]);
  const sxml = rd('components/sheet/index.wxml'), sw = rd('components/sheet/index.wxss'), sjs = rd('components/sheet/index.js');
  const app = rd('app.wxss');
  // ① 共用 sheet 组件
  T(/<view class="sheet-x"[^>]*catchtap="onClose"[^>]*><text class="zx"><\/text><\/view>/.test(sxml), 'sheet 组件：右上钮发 onClose，叉＝集中图标 .zx（不另画第二份）');
  T(!/sheet-xi/.test(sxml + sw), 'sheet 组件：没有第二份自画叉（无 .sheet-xi）');
  const rule = (css, sel) => { const m = css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}')); return m ? m[1] : ''; };
  const sx = [...sw.matchAll(/\.sheet-x\{([^}]*)\}/g)].map(m => m[1]).join(' ');
  T(/width:88rpx/.test(sx) && /height:88rpx/.test(sx), 'sheet 组件：关闭钮本体 88×88rpx（热区≥88）');
  const gl = app.replace(/\n\s*/g, ' ');
  const glass = (gl.match(/\.sxb,\.sheet-x\{([^}]*)\}/) || [])[1] || '';
  T(/border-radius:999rpx/.test(glass) && /width:88rpx; height:88rpx/.test(glass) && /linear-gradient\(180deg,#FFFEFD,#F0EDE8\)/.test(glass), '钮底（.sxb,.sheet-x 共一份）：圆形、88×88、白→灰渐变（照预览，下缘约 233 的灰，不是白→白）');
  T(/box-shadow:var\(--sh-ring\)/.test(glass) && !/rgba\(255,255,255,\.(78|34)\)/.test(glass), '钮底：只有细灰环（--sh-ring），无软影、无白→白渐变');
  T(/\.sheet-x\{[^}]*linear-gradient[^}]*box-shadow[^}]*\}/.test(sw) && /\.sheet-x \.zx\{[^}]*mask:url/.test(sw), 'sheet 组件自己写全钮底与叉线（问1111：组件样式隔离，app.wxss 进不来，不能只靠 app.wxss；d6897 另有反证）');
  const zxr = (gl.match(/\.sxb \.zx,\.sheet-x \.zx\{([^}]*)\}/) || [])[1] || '';
  T(/font-size:var\(--fs-3\)/.test(zxr) && /color:var\(--xink\)/.test(zxr) && /stroke-width='2\.25'/.test(zxr) && /M6 6l12 12M18 6L6 18/.test(zxr) && /stroke-linecap='round'/.test(zxr), '叉：同一路径，线宽 2.25/24×32rpx＝3rpx、圆头、色 --xink（专用 #2A251C，不被 .v 主题类覆盖），共用一份（.sxb 与 .sheet-x）');
  const lastRule = (css, sel) => { const a = [...css.matchAll(new RegExp('(?:^|\\n)' + sel.replace(/\./g, '\\.') + '\\s*\\{([^}]*)\\}', 'g'))]; return a.length ? a[a.length - 1][1] : ''; };
  const gm = rule(sw, '.sheet-grab'), hd = lastRule(sw, '.sheet-hd'), bd = rule(sw, '.sheet-band');
  const num = (s, k) => { const m = s.match(new RegExp(k + ':\\s*(\\d+)rpx')); return m ? +m[1] : NaN; };
  const gmt = parseInt((gm.match(/margin:\s*(\d+)rpx/) || [])[1]), gh = num(gm, 'height');
  const hdPad = (hd.match(/padding:\s*(\d+)rpx 32rpx (\d+)/) || []);
  T(gmt + gh + +hdPad[1] === 40, '标题行：半屏顶到关闭钮 40rpx（抓手 ' + gmt + '＋' + gh + '＋行内上距 ' + hdPad[1] + '）照预览');
  T(num(hd, 'min-height') === 88, '标题行高 88rpx（关闭钮占满）');
  T(num(bd, 'margin-bottom') === 16 && /padding-bottom:\s*0/.test(bd), '关闭钮到表头 16rpx、头带下无多余内距（标题→表头距离照预览，不再多出约 30rpx）');
  T(!/hideClose/.test(sjs) && !/hideClose/.test(sxml), 'sheet 组件：hideClose 机关已拆（问1111：叉无条件渲染，不许藏）');
  const users = files.filter(f => /\.wxml$/.test(f) && notWx(f)).filter(f => /hide-close|hideClose/.test(rd(f)) && !/^components\/sheet\//.test(f));
  T(users.length === 0, '全站无宿主再 hide-close／hideClose（共用半屏一律有右上关闭钮）' + (users.length ? '：' + users.join(',') : ''));
  T(/bindtap="onMask"/.test(sxml) && /bindtouchstart="pStart" bindtouchend="pEnd"/.test(sxml) && /maskClose/.test(sjs), 'sheet 组件：点遮罩收起（onMask）与抓手下拉（pStart/pEnd）原样保留');
  // ③ 自写半屏
  T(/\.sxb\.sxb\{ position:absolute; top:40rpx; right:32rpx/.test(app), 'app.wxss：.sxb.sxb 在半屏右上（顶 40rpx、右 32rpx；双类提权，不被页内 .x>view{position:relative} 盖掉）');
  T(/--xink:\s*#2A251C/.test(app) && !/\.v7,[^{]*\{[^}]*--xink/.test(app), 'app.wxss：--xink 专用叉色 #2A251C 在 page{}，.v7～.v33 不覆盖');
  T(/\.sxh\.sxo\{[^}]*overflow:hidden !important/.test(app) && /\.sxs\{[^}]*overflow-y:auto/.test(app), 'app.wxss：.sxo 宿主自己不滚、.sxs 内容区滚（钮固定在半屏头部）');
  [['pages/plandraft/index.wxml', 2], ['pages/ledgerdraft/index.wxml', 2], ['pages/aigrant/index.wxml', 1], ['pages/arbook/collect/index.wxml', 1], ['pages/arbook/pay/index.wxml', 1], ['pages/arbook/statement/index.wxml', 1]].forEach(([f, n]) => { const t = rd(f); T((t.match(/class="sxh sxo /g) || []).length === n && (t.match(/class="sxs"/g) || []).length === n, f + '：滚动宿主 ' + n + ' 个都挂 sxo＋内容区 sxs（钮不随内容滚走）'); });
  T(/class="kstitle sxt sxj"/.test(rd('pages/stock/index.wxml')) && !/sxsp/.test(rd('pages/stock/index.wxml')), 'stock kpi：标题挂 sxt（中线与钮对齐），不再占 sxsp 一行');
  T(!/sxb-in/.test(app) && files.filter(f => /\.wxml$/.test(f) && notWx(f)).every(f => !/sxb-in/.test(rd(f))), '全站没有 .sxb-in 行内钮（一律右上 .sxb）');
  T(/\.sxh\.sxh\{ padding-top:40rpx !important; \}/.test(gl.replace(/\s+/g, ' ').replace(/\{ /g, '{ ')) || /\.sxh\.sxh\{\s*padding-top:40rpx !important/.test(app), 'app.wxss：.sxh 半屏顶内距 40（钮顶距 40，抓手改绝对定位不占位）');
  T(/\.sxh \.grab,[^{]*\{[^}]*position:absolute !important; top:16rpx/.test(app), 'app.wxss：.sxh 内抓手改绝对定位（顶 16）');
  const sxtr = (app.match(/\.sxt\.sxt\{([^}]*)\}/) || [])[1] || '';
  T(/display:flex/.test(sxtr) && /align-items:center/.test(sxtr) && /min-height:88rpx/.test(sxtr) && /margin:0 0 16rpx !important/.test(sxtr) && /padding:0 128rpx 0 0 !important/.test(sxtr), 'app.wxss：.sxt 标题行 88 高、居中（与钮中线对齐）、到下一块 16、右让钮位');
  T(/\.sxsp\{ height:88rpx; margin-bottom:16rpx; \}/.test(app), 'app.wxss：.sxsp 无标题半屏留 88＋16');
  T(['view', 'scroll-view', 'text', 'form', 'input', 'textarea', 'button', 'picker'].every(t => app.includes('.sxt.sxt + ' + t + ',') && (app.includes('.sxsp + ' + t + ',') || app.includes('.sxsp + ' + t + '{'))) && /\+ picker\{ margin-top:0 !important; \}/.test(app) && /\.sxt\.sxt \+ view:empty,\.sxt\.sxt \+ scroll-view:empty\{ display:none !important; \}/.test(app), 'app.wxss：标题行后一块上距归 0（钮到内容正好 16）');
  T(!/\+ \*/.test(app), 'app.wxss：不用 * 通配（开发者工具 wxss 编译器不认，preflight 第十一项红）');
  T(!/(^|\n)\.sheet\{[^}]*position:relative/.test(rd('pages/arbook/collect/index.wxss') + '\n' + rd('pages/arbook/pay/index.wxss') + '\n' + rd('pages/arbook/statement/index.wxss') + '\n' + rd('pages/arbook/terms/index.wxss')), 'arbook 四页的 .sheet 保持 position:fixed（没有被改成 relative）');
  OWN.forEach(([f, h, mk]) => {
    const s = rd(f), dir = path.posix.dirname(f), js = files.filter(x => path.posix.dirname(x) === dir && /\.js$/.test(x)).map(rd).join('\n') + (f === 'pages/aiask/c88.wxml' ? rd('pages/aiask/index.js') : '');
    const inline = INLINE.some(([a, b]) => a === f && b === h);
    const re = new RegExp('<view class="' + (inline ? 'sxb-in' : 'sxb') + '"[^>]*bindtap="' + h + '"[^>]*aria-label="关闭"><text class="zx"></text></view>');
    T(re.test(s), f + '：' + h + ' 关闭钮在（' + (inline ? '行内' : '右上') + '）');
    const fn = h === 'onClose' ? /onClose\s*[(:]/ : new RegExp('\\b' + h + '\\s*(\\(|:)');
    T(fn.test(js), f + '：' + h + ' 处理函数存在');
    T(s.includes(mk), f + '：遮罩点击原样保留（' + mk.slice(0, 42).replace(/\n/g, ' ') + '…）');
  });
  // 每个 .sxb 所在半屏：容器挂 sxh；同半屏内要么有 .sxt 标题行要么有 .sxsp
  files.filter(f => /\.wxml$/.test(f) && notWx(f)).forEach(f => {
    const t = rd(f); if (!/class="sxb"/.test(t)) return;
    const n1 = (t.match(/class="sxb"/g) || []).length, nh = (t.match(/class="sxh /g) || []).length, nt = (t.match(/class="[^"]*\bsxt\b[^"]*"/g) || []).length + (t.match(/class="sxsp"/g) || []).length;
    T(nh >= n1 || /^components\/ai-confirm/.test(f) && nh >= 1, f + '：每个 .sxb 半屏容器都挂 sxh（' + nh + '／' + n1 + '）');
    T(nt >= n1, f + '：每个 .sxb 半屏都有 .sxt 标题行或 .sxsp（' + nt + '／' + n1 + '）');
  });
  // 钮数不少于表项数（同一文件多个半屏各有各的）
  const byFile = {}; OWN.forEach(([f]) => byFile[f] = (byFile[f] || 0) + 1);
  Object.keys(byFile).forEach(f => { const n = (rd(f).match(/class="sxb(?:-in)?"/g) || []).length; T(n >= byFile[f], f + '：关闭钮 ' + n + ' 个 ≥ 清单 ' + byFile[f] + ' 个半屏'); });
  // 下拉手势原样（带 pull 的宿主未被改）
  T(/pull="\{\{true\}\}"|pull/.test(rd('pages/aiask/index.wxml')), 'aiask：带 pull 的半屏宿主仍在（下拉收起保留）');
  // ④ 闻喜库
  const wx = files.filter(f => /^pages\/wxtask\//.test(f));
  T(wx.length > 0 && wx.every(f => !/sxb|sxsp|sxt\b|sheet-x/.test(rd(f))), '闻喜库 pages/wxtask 无任何关闭钮改动痕迹（' + wx.length + ' 个文件）');
  // 反例/不加底色
  const zones = OWN.map(([f]) => f).filter((v, i, a) => a.indexOf(v) === i);
  T(zones.every(f => !/class="sxb[^"]*"[^>]*style="[^"]*background/.test(rd(f))), '关闭钮上无行内底色');
  return r;
}
let files = ALL, rd = rdReal;
console.log('\n【d6400】问806 半屏右上关闭钮');
let res = run(rd, files);
res.forEach(([c, m]) => ok(c, m));
// 冻结区：与基点比对（基点在则查）
let baseOk = false;
try { const o = execFileSync('git', ['-C', ROOT, 'diff', '--name-only', '071bde778', 'HEAD', '--', 'miniprogram/pages/wxtask'], { encoding: 'utf8' }); baseOk = true; ok(o.trim() === '' || require('./_wx1017.js').only1017('071bde778'), '闻喜库对基点 071bde778 零差异（git diff 为空；仅问1017 出货单位两笔那几行除外，见 lab/_wx1017.js）'); } catch (e) { console.log('  ⚠ 基点不在本仓，跳过 git 比对（d869 哈希钉仍在 preflight）'); }

// ===== 反证 =====
console.log('\n  —— 反证（必须变红）——');
const expectRed = (name, mut) => {
  const cache = {};
  const rd2 = f => (f in cache ? cache[f] : (cache[f] = mut(f, rdReal(f))));
  const rs = run(rd2, ALL); const red = rs.filter(x => !x[0]).length;
  ok(red > 0, '反证：' + name + ' → 红 ' + red + ' 处');
};
expectRed('删掉 aistats 额度半屏的关闭钮', (f, s) => f === 'pages/aistats/index.wxml' ? s.replace(/<view class="sxb"[^>]*bindtap="closeQuota"[^>]*>.*?<\/view>/, '') : s);
expectRed('sheet 关闭钮热区改 80rpx', (f, s) => f === 'components/sheet/index.wxss' ? s.replace(/width:88rpx !important; height:88rpx/, 'width:80rpx !important; height:80rpx') : s);
expectRed('某宿主加回 hide-close', (f, s) => f === 'pages/plan/index.wxml' ? s.replace('<sheet neutral="{{true}}"', '<sheet hide-close="{{true}}" neutral="{{true}}"') : s);
expectRed('list 选客户半屏遮罩点击被删', (f, s) => f === 'pages/list/index.wxml' ? s.replace('catchtap="closeF" catchtouchmove="noop"', 'catchtouchmove="noop"') : s);
expectRed('关闭钮改实心色块', (f, s) => f === 'app.wxss' ? s.replace('linear-gradient(180deg,#FFFEFD,#F0EDE8)', '#1F5A5C') : s);
expectRed('钮顶距回到 32', (f, s) => f === 'app.wxss' ? s.replace('top:40rpx; right:32rpx', 'top:32rpx; right:32rpx') : s);
expectRed('叉线宽回到 2rpx（1.5/24）', (f, s) => f === 'app.wxss' ? s.replace("stroke-width='2.25'", "stroke-width='1.5'") : s);
expectRed('叉色回到字面值', (f, s) => f === 'app.wxss' ? s.replace('color:var(--xink); vertical-align:0; -webkit-mask', 'color:#3D3A35; vertical-align:0; -webkit-mask') : s);
expectRed('钮底回到白→白渐变加软影', (f, s) => f === 'app.wxss' ? s.replace('linear-gradient(180deg,#FFFEFD,#F0EDE8); box-shadow:var(--sh-ring)', 'linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.34)); box-shadow:var(--sh-float)') : s);
expectRed('标题行改回单类选择器且去掉 16 间距', (f, s) => f === 'app.wxss' ? s.replace('margin:0 0 16rpx !important; padding:0 128rpx 0 0 !important', 'padding:0 128rpx 0 0') : s);
expectRed('某半屏漏挂 sxh', (f, s) => f === 'pages/aimem/index.wxml' ? s.replace('class="sxh sheet"', 'class="sheet"') : s);
expectRed('某半屏标题行漏挂 sxt', (f, s) => f === 'pages/aigrant/index.wxml' ? s.replace('class="sht sxt sxc"', 'class="sht sxc"') : s);
expectRed('list 按日导单改回行内 sxb-in', (f, s) => f === 'pages/list/index.wxml' ? s.replace('class="dtt dtt-x sxt"><text>按日导单</text>', 'class="dtt dtt-x"><text>按日导单</text><view class="sxb-in"></view>') : s);
expectRed('arbook sheet 被改成 relative', (f, s) => f === 'pages/arbook/pay/index.wxss' ? s + '\n.sheet{ position:relative; }' : s);
expectRed('app.wxss 又用 * 通配', (f, s) => f === 'app.wxss' ? s + '\n.sxt.sxt + *{ margin-top:0; }' : s);
expectRed('叉色退回 --numink（会被 .v 主题类覆盖成 #25272A）', (f, s) => f === 'app.wxss' ? s.replace('color:var(--xink); vertical-align:0; -webkit-mask', 'color:var(--numink); vertical-align:0; -webkit-mask') : s);
expectRed('.sxb 退回单类（被 .xsheet>view 盖成 relative）', (f, s) => f === 'app.wxss' ? s.replace('.sxb.sxb{ position:absolute', '.sxb{ position:absolute') : s);
expectRed('plandraft 滚动宿主漏 sxo', (f, s) => f === 'pages/plandraft/index.wxml' ? s.replace('class="sxh sxo sh"', 'class="sxh sh"') : s);
expectRed('arbook pay 内容区 sxs 被去掉', (f, s) => f === 'pages/arbook/pay/index.wxml' ? s.replace('<view class="sxs">', '<view>') : s);
expectRed('stock kpi 标题回到 sxsp 占行', (f, s) => f === 'pages/stock/index.wxml' ? s.replace('<view class="kstitle sxt sxj">', '<view class="sxsp"></view><view class="kstitle">') : s);
expectRed('间距归 0 规则漏掉 input', (f, s) => f === 'app.wxss' ? s.split('.sxt.sxt + input,').join('') : s);
expectRed('闻喜库混入关闭钮', (f, s) => /^pages\/wxtask\/index\.wxml$/.test(f) ? s + '<view class="sxb"></view>' : s);
expectRed('标题→表头距离回到多 30rpx（band 下内距 16→48）', (f, s) => f === 'components/sheet/index.wxss' ? s.replace('padding-bottom:0; margin-bottom:16rpx', 'padding-bottom:48rpx; margin-bottom:16rpx') : s);
console.log(bad ? '\n❌ d6400 有 ' + bad + ' 处红' : '\n✓ d6400 全过');
process.exit(bad ? 1 : 0);
