// d126 · 「我的」页设置收纳（2026-09-20）。规格：docs/规格-设置页收纳与客户动线-20260920.md。
// 病根：业务入口和设置项平铺在同一页，「退出登录」在最底、**「切换页签视图」这种运维调试项
// 和「指导价」这种日常业务并列摆着**——他点错了会以为自己权限被改了。
// 做法：设置做成**本页半屏弹层**，不新建路由（新建 pages/settings 虽不碰 5 个 tabBar 槽，但仍是加路由）。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };
const seen = p => R(p).replace(/<!--[\s\S]*?-->/g, '');

console.log('【d126】设置收纳');

// 2026-11-02 清红二1102 项3（审核授权 11-02）：经营报告入口随 10-29 用户令「运维全部功能可用」改走 canBossReport（boss||admin），
//   钉三处：mine wxml 入口完整写法、mine js canBossReport、aimem/moretools.js 的 report 行；原 bossOnly 两条（只认 boss、不含 admin）不动
//   反证 --bug：三处分别退回 bossOnly／只认 boss → 对应断言必红
const BUG = process.argv.includes('--bug');
const unfix = (t, a, b) => BUG ? t.split(a).join(b) : t;
const js = unfix(R('pages/mine/index.js'), "canBossReport: role === 'boss' || role === 'admin',", "canBossReport: role === 'boss',"), w = unfix(seen('pages/mine/index.wxml'), "canBossReport && moreMode !== 'ops'", "bossOnly && moreMode !== 'ops'"), ws = R('pages/mine/index.wxss'), n = R('pages/mine/index.json');
const app = R('app.json');

console.log('\n① 不新建路由');
ok(!/pages\/settings/.test(app), 'app.json 里没有 pages/settings（连新路由都不加）');
ok(/"sheet"/.test(n) && /<sheet[\s\S]{0,120}show="\{\{setOpen\}\}"/.test(w), '做成本页半屏弹层');

console.log('\n② 四个现有方法一个没改，只挪了调用位置（回退＝把这几行搬回页面）');
['goProfile', 'openNotice', 'pickRole', 'logout'].forEach(m => {
  ok(new RegExp('\\b' + m + '\\s*\\(').test(js), 'js 里 ' + m + ' 还在');
  ok(new RegExp('bindtap="' + m + '"').test(w), '弹层里接的是同一个 ' + m);
});
ok(/openSettings\(\) \{ this\.setData\(\{ setOpen: true \}\)/.test(js) && /closeSettings\(\)/.test(js),
   '只加了两个纯显示态方法');

console.log('\n③ › 的语义：开弹层的不带，真跳页的才带');
// 问596：旧判据“底部设置面板里 .mrow 那一行不带 marr”→ 新判据“业务工具末格 .tgi 不带 marr/sarr/›（它开半屏，不跳页）”，
// 并新增：整页不再有 .mrow 设置行（挡住面板回流）、收进半屏的三行显隐条件原样、开另一张半屏的“清理本机缓存”不带 ›。不算放宽：不带 › 的判据没松，只换了承载它的节点，还多了三条。
const entry = (w.match(/<view class="tgi" bindtap="openSettings">[\s\S]*?<\/view><\/view>/) || [''])[0];
ok(entry && !/marr|sarr|›/.test(entry), '「设置」那一格不带 ›（它开半屏，不跳页）');
ok(!/<view class="mrow"[^>]*bindtap="openSettings"/.test(w) && !/setcard/.test(w), '底部设置面板撤了：整页无 .mrow 设置行、无 setcard（问596）');
{
  const sh = w.slice(w.indexOf('title="设置"'));
  ok(/<view class="srow" wx:if="\{\{canAiSet \|\| isAdmin \|\| canAiMem \|\| canPref \|\| canRemindCfg\}\}" bindtap="goToolSet">AI 与提醒设置<text class="sarr"><text class="zf"><\/text><\/text>/.test(sh), 'AI 与提醒设置在设置半屏里，显隐条件原样、带 ›（跳页）');
  ok(/<view class="srow" wx:if="\{\{canClr\}\}" bindtap="clrOpen">清理本机缓存<\/view>/.test(sh), '清理本机缓存在设置半屏里，canClr 不变、不带 ›（开另一张半屏）');
  ok(/<view class="srow" wx:if="\{\{canRecent\}\}" bindtap="goOps" data-p="recent">我的最近操作<text class="sarr"><text class="zf"><\/text><\/text>/.test(sh), '我的最近操作在设置半屏里，canRecent 不变、带 ›（跳页）');
}
// 2026-09-20：这一页现在有两个 <sheet>（前面多了「封账关闭」那个），
// 原来取第一个就取错了 —— **按标题认，别按顺序认**（顺序会被下一个加弹层的人改掉）。
const sheetBlk = (w.match(/<sheet[^>]*title="设置"[\s\S]*?<\/sheet>/) || [''])[0];
['goProfile', 'openNotice', 'openPrivacy', 'openService'].forEach(m => {
  const row = (sheetBlk.match(new RegExp('<view class="srow" bindtap="' + m + '">[^<]*<text class="sarr"><text class="zf"><\/text><\/text>')) || [''])[0];
  ok(!!row, m + ' 那行带 ›（真跳页）');
});
// 2026-09-20 改：「当前岗位」那一行**整个撤了**，所以这里从"它长什么样"改成"它不该还在"。
// 撤的理由（实测，不是审美）：它显示的 roleName 和用户卡岗位标（mine/index.wxml:11）**是同一个变量**，
// 同一个值在同一屏出现两次；而且**两处都跟着本机视角走**（pickRole 切视角时一起改），
// **不是服务端岗位** —— 它不是"看出自己真实身份"的那张牌（我一度以为是，实测推翻了）。
// 走查 R9 要的「别让运维看不到自己现在是什么岗位」，用户卡那个岗位标已经做到了。
// 规格 1.2 原来把它摆进运维块，与 R9（用户走查过、更早）冲突 → **以 R9 为准，改规格不改代码**，
// 规格里留了逐字更正记录。
ok(!/当前岗位/.test(sheetBlk), '「当前岗位」那一行已撤（和用户卡岗位标是同一个变量，同屏重复）');
ok(/roleName/.test(R('pages/mine/index.wxml').split('<sheet')[0]), '用户卡上仍然看得到当前岗位（R9 要的那件事没丢）');

console.log('\n④ 运维调试项不和日常业务并列');
// 2026-09-20 重做：小标题从「运维」两个字改成一句话。**这不是换个说法，是补上它原来没说的事** ——
// 「运维」只说了"这归谁用"，没说"这是干什么的"，而这一段最容易被误解成「改权限」
// （同文件注释里自己写着「他点错了会以为自己权限被改了」）。判据跟着改：
// 钉的是**这段小标题得把"不改权限"说出来**，不是钉那两个字。
ok(/<view class="ssec swsec">切换页签视图<\/view>/.test(sheetBlk),
   '小标题「切换页签视图」；「只影响你自己看到的页签，不改任何人的权限」1.16 删（D137）——切换时的确认弹窗里仍说「只改本机看到的页签，不改你的实际权限」'); // 2026-09-23 待办 1.16（用户定「提示语全部删掉」，清单 docs/清单-删除提示语）：这句删了——与本条旧「留」判定冲突，已报审核裁
ok(/wx:if="\{\{isAdmin\}\}"/.test(sheetBlk), '只有运维看得到');

console.log('\n⑤ 退出登录：最底、红字、与上面隔开（本弹层唯一不可逆的动作）');
ok(sheetBlk.indexOf('class="sout"') > sheetBlk.indexOf('bindtap="pickRole"'), '在最底');
ok(/\.sout\{[\s\S]*?color:var\(--red\)/.test(ws) && /border-top/.test((ws.match(/\.sout\{[\s\S]*?\}/) || [''])[0]), '红字 + 上方有分隔线');

console.log('\n⑥ 业务入口一个不动（它们是他每天要点的）');
['goSettle', 'goSfc', 'goBinder', 'openInbound'].forEach(m => {
  if (new RegExp('\\b' + m + '\\s*\\(').test(js)) ok(new RegExp('bindtap="' + m + '"').test(w), m + ' 仍在「我的」页上，没被收进设置');
});
ok(!new RegExp('<sheet[\\s\\S]*bindtap="goSettle"[\\s\\S]*</sheet>').test(w), '业务入口没混进设置弹层');

console.log('\n⑦ 搬走之后的孤儿样式一并清（改口径要连孤儿样式一起清）');
['.cur ', '.curtabs', '.rl ', '.rn ', '.rd ', '.rc ', '.logout'].forEach(c => {
  ok(ws.indexOf('\n' + c) < 0, c.trim() + ' 已删（三块设置项搬走后它就没人用了）');
});

console.log('\n⑧ 领导「我的」页精简（2026-09-20 用户提）——**只藏领导那边，运维一项不动**');
// 运维是顶班排查的角色，看得越全越好；藏的是领导那一屏。
// 为什么另起 bossOnly 而不改 isBoss：isBoss 是 `boss || admin`，待办红点那条链在用它（mine:88/:308），
// 动它会连带改掉别的行为。**加一个标比改一个标安全。**
const wNc = w;   // 本文件顶上的 seen() 已经剥过注释
// 第一版写的是 /bossOnly: role === 'boss'/ —— **空闸**：它是 `role === 'boss' || role === 'admin'`
// 的子串，把 admin 混进来照样绿（反向验证当场抓到）。判据要钉到这一行**结束**为止。
ok(/bossOnly: role === 'boss',/.test(js), "★ bossOnly 只认 boss（这一行到逗号为止，不许再接 || admin）");
ok(!/bossOnly:[^,\n]*admin/.test(js), '★ bossOnly 里没有 admin —— 要藏的只是领导那一屏，运维一项不动');
ok(/isBoss: role === 'boss' \|\| role === 'admin'/.test(js), '★ isBoss 一个字没改（红点那条链还在用它）');
[['goSfc', '收发存报表'], ['goBinder', '装订清单']].forEach(function (x) {
  ok(new RegExp('wx:if="\\{\\{canSfc && !bossOnly\\}\\}" bindtap="' + x[0] + '"').test(wNc),
     x[1] + '：领导那边收起来，库管/运维照旧');
});
// 2026-09-23 待办 1.6 M3：这两行从业务卡挪进设置弹层（bindtap 改成先关设置再去的 setAiStats / setSeal），仍只给运维
ok(/wx:if="\{\{isAdmin\}\}" bindtap="setAiStats"/.test(wNc), 'AI 使用统计：只剩运维');
ok(/wx:if="\{\{isAdmin\}\}" bindtap="setSeal"/.test(wNc), '封账关闭：只剩运维');
// 2026-09-23 待办 1.12 G4：两行换成宫格上方两块大数字 .rq，判定原样
// 10-06 方向三定稿：两块大数是 .rq 表头一行的两格（.rqi），条件挂在 .rq 上
const adminApplyCells = (/<view class="rq" wx:if="\{\{isBoss && !bossOnly\}\}">\s*(<view class="rqi" bindtap="goApprove">[\s\S]*?<\/view><\/view>\s*){2}<\/view>/.test(wNc)) ? [1, 2] : [];
ok(adminApplyCells.length === 2, '新版成对数格：注册申请 / 改单申请两块只给运维，权限条件不变');
ok(/<view class="tgi" wx:if="\{\{canBossReport && moreMode !== 'ops'\}\}" bindtap="goReport"><view class="mic grpt"><\/view><view class="tgt">经营报告<\/view><\/view>/.test(wNc), '★ 「经营报告」宫格：wx:if="{{canBossReport && moreMode !== \'ops\'}}" 完整写法（领导＋运维，ops 模式进「更多」）');
ok(/\n\s*canBossReport: role === 'boss' \|\| role === 'admin',/.test(js), "★ canBossReport 只认 boss 与 admin（这一行到逗号为止，不许再接别的岗位）");
const mtJs = unfix(R('pages/aimem/moretools.js'), 'report: !!(m === \'ops\' && f.canBossReport)', 'report: !!(m === \'ops\' && f.bossOnly)');
ok(/report: !!\(m === 'ops' && f\.canBossReport\),/.test(mtJs) && /wx:if="\{\{report\}\}" bindtap="goReport"/.test(seen('pages/aimem/moretools.wxml')), '★ 「更多」页 report 行：只在 ops 模式且 canBossReport 时出，接 goReport');
// 这条是我一小时前刚写的，随后被「跳转统一走 go()」那一批改掉了 ——
// **改口径先搜一遍演练里有没有断言钉着旧写法**，这次撞的是自己刚立的那条。
ok(/goReport\(\) \{ go\('navigateTo', '\/pages\/report\/index'/.test(js),
   'goReport 指向 report 页，且走统一的 go() 兜底');
ok(/\.mic\.grpt[,{]/.test(ws), '图标补了 .mic.grpt（原样抄 stock 的 .gicon.grpt，同一件事别长两个样）');

console.log(bad ? `\n❌ d126 有 ${bad} 处不对` : '\n✅ d126 全部通过');
process.exit(bad ? 1 : 0);
