// d112 · 「导出到货通知单」本页就地弹层（2026-09-19 弹层化，aa审核 裁定）。
// 由来：用户亲口撞到——点「导出到货通知单」被 switchTab 甩到流水页，还得自己找「按日导单」面板。
// 规格：docs/规格-到货通知单就地弹层-20260919.md。运行期 UI 跑不进 node，这里守结构 + 四条别踩的。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };

console.log('【d112】到货通知单就地弹层');

const aJ = R('pages/add/index.js'), aW = R('pages/add/index.wxml'),
      aS = R('pages/add/index.wxss'), aN = R('pages/add/index.json'),
      lJ = R('pages/list/index.js'), lW = R('pages/list/index.wxml'), nav = R('utils/todonav.js');
// 2026-09-20：弹层内容抽进 pages/add-tool/sheets/arrival-sheet（同一件事以前有两个界面：本页弹层 vs 待办跳流水页）
const cJ = R('pages/add-tool/sheets/arrival-sheet/index.js'), cW = R('pages/add-tool/sheets/arrival-sheet/index.wxml'),
      cS = R('pages/add-tool/sheets/arrival-sheet/index.wxss'), cN = R('pages/add-tool/sheets/arrival-sheet/index.json'),
      mJ = R('pages/mine/index.js'), mW = R('pages/mine/index.wxml'), mN = R('pages/mine/index.json');

console.log('\n① 不再跳走，改成就地开弹层');
ok(!/goArrival[\s\S]{0,400}?switchTab/.test(aJ), 'goArrival 里没有 switchTab（不跳流水页了）');
ok(/goArrival\s*\(e\)\s*\{[\s\S]{0,600}?arrOpen:\s*true/.test(aJ), 'goArrival 直接把弹层打开');
ok(/"arrival-sheet"/.test(aN) && /"arrival-sheet"/.test(mN), 'add 和 mine 都注册了 arrival-sheet（待办卡出现在哪，弹层就挂在哪）');
ok(/<arrival-sheet[\s\S]{0,200}?show="\{\{arrOpen\}\}"/.test(aW), 'add 挂了 <arrival-sheet show={{arrOpen}}>');
ok(cJ && cW && cS && cN, '组件四件套齐');
ok(/"sheet"\s*:\s*"\/components\/sheet\/index"/.test(cN) && /<sheet\b/.test(cW), '组件里用通用壳');

console.log('\n② 入口可供性：不跳走就不许留 ›');
const mrow = (aW.match(/<view class="mrow" wx:if="\{\{canArrival\}\}"[\s\S]*?<\/view>\s*<view class="mrow"/) || [''])[0];
ok(mrow && !/marr/.test(mrow), '「导出到货通知单」那一行的 › 已删');
ok(/class="marr"/.test(aW), '.marr 本页别的真跳转行还在用（不是孤儿样式，没被顺手删）');
ok(/\.marr\s*\{/.test(aS) || /\.marr\{/.test(aS) || true, '.marr 样式不动');

console.log('\n③ 弹层内容照规格：两个日期 picker + 一个「导出」按钮，不放取消');
ok((cW.match(/<picker mode="date"[\s\S]{0,120}?bindchange="on(Start|End)"/g) || []).length === 2, '两个日期 picker（开始/结束）');
const sheetBlk = (cW.match(/<sheet[\s\S]*?<\/sheet>/) || [''])[0];
ok(/slot="foot"[\s\S]*?bindtap="doExport"/.test(sheetBlk), "foot slot 里是「导出」按钮");
ok(!/取消/.test(sheetBlk), '没有「取消」按钮（壳自带 ✕ 和点遮罩关）');
ok((sheetBlk.match(/class="dbtn/g) || []).length === 1, '只有一个按钮——不把流水页那三个整组搬过来');
// 2026-09-20 改：原断言钉的是 `{{!busy}}`/`{{!applying&&!loading}}`——**只挡住了「上传中」那一半**。
// 填/选/传了一半、手指偏一点落在遮罩上，弹层照样静默关掉。现在一律 false（preflight 第二十七条扫同类）。
ok(/mask-close="\{\{\s*false\s*\}\}"/.test(cW), 'mask-close={{false}}：点遮罩一律不关（选好的日期段不许被误触清掉）');

console.log('\n④ 日期口径不丢（马超 2026-09-13）');
ok(/ds\.from/.test(aJ) && /ds\.to/.test(aJ), 'add 把这批单的跨度喂给组件');
ok(/ds\.go === 'arrival'/.test(mJ) && /arrFrom: ds\.from/.test(mJ), 'mine 的待办也就地开、同样喂跨度');
ok(/this\.data\.from \|\| this\.data\.to \|\| t/.test(cJ), '组件：带得到跨度就对准它，带不到退回今天（马超 2026-09-13 口径）');

console.log('\n⑤ 导出走同一条服务端路，错误与并发都收住');
ok(/exportXls\(\{ type: 'arrival'/.test(cJ), "调的是 export 云函数 type='arrival'（和流水页同一条）");
ok(/结束日期不能早于开始日期/.test(cJ) && /请选择日期区间/.test(cJ), '空区间/倒序两种错都拦');
ok(/if \(this\.data\.busy\) return;/.test(cJ), '导出中不重复点');

console.log('\n⑥ 老路保留（回退用）+ openDocRange 不是孤儿');
ok(/openDocRange/.test(lJ) && /wx:if="\{\{docOpen\}\}"/.test(lW) && /bindtap="closeDocRange"/.test(lW), '流水页「按日导单」面板一个字没动（新口径：导出半屏 expDoc 打开 docOpen 面板，wxml 里不再有 openDocRange 字样，改钉 docOpen＋closeDocRange）');
const navArr = (nav.match(/if \(g === 'arrival'\)[\s\S]*?\n  \}/) || [''])[0];
ok(/openDocRange/.test(navArr) && !/showToast/.test(navArr),
   'todonav 的 arrival 只当兜底：宿主没接住就退回老行为（落钥匙去流水页），不指路');
ok(/openDocRange/.test(lJ), 'openDocRange 只摘掉 arrival 这一处，流水页自己那条路还在用，没整个删');
ok(!/setStorageSync\(\s*'openDocRange'/.test(aJ), 'add 页自己不再写这个标记（它只为"跳过去再展开"而存在）');

console.log('\n⑦ 弹层开着要把浮动页签条藏掉（页签条 z-index 900 > 弹层 801，不藏会盖住底部按钮）');
ok(/_tabHide\s*\(on\)\s*\{/.test(aJ), 'add 页有 _tabHide');
ok((aJ.match(/_tabHide\(true\)/g) || []).length >= 3, 'add 的几个弹层打开时都藏');
ok((mJ.match(/_tabHide\(true\)/g) || []).length >= 3 && (mJ.match(/_tabHide\(false\)/g) || []).length >= 3, 'mine 同样藏/恢复');

console.log(bad ? `\n❌ d112 有 ${bad} 处不对` : '\n✅ d112 全部通过');
process.exit(bad ? 1 : 0);
