// d108 · 预付额度环显示 0% 的修复（2026-09-19 用户实机：已用488/预付795 应 61%，却显示 0%）
// 根因：秒开快照存了 fund.pct、没存 ringStyle（环那张图），还原时却把 _ringDrawn 置真，
//       随后 load() 的 drawRing 因"pct 没变"直接 return，环永远画不出来 → 0%。
// 修法两处：① 快照补存 ringStyle（按当前 pct 现算，图数同源）；② 只有快照真带了 ringStyle 才认 _ringDrawn。
// 这类"存了一半状态"的坑只有静态断言拦得住，所以本演练以静态断言为主 + 一段 pct 算式 sanity。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const src = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'stock', 'index.js'), 'utf8');

console.log('【d108】预付额度环 0% 修复');

console.log('\n① pct 算式：used/FL 各组合都算对，尤其用户那一笔');
// 与 stock:403 同式：Math.max(0, Math.round(used / FL * 100))
const pct = (used, FL) => Math.max(0, Math.round(used / FL * 100));
ok(pct(4880810, 7950000) === 61, '已用 488.081万 / 预付 795万 = 61%（不是 0）　得 ' + pct(4880810, 7950000));
ok(pct(0, 7950000) === 0, '一分没用 = 0%');
ok(pct(7950000, 7950000) === 100, '用满 = 100%');
ok(pct(8000000, 7950000) === 101, '超预付 > 100（文字照实，条另夹 0~100）　得 ' + pct(8000000, 7950000));

console.log('\n② 静态：快照必须把 ringStyle 一起存（否则秒开只有数、没有环）');
// boardSnap 的 setStorageSync 块里要出现 ringStyle
// ★ 2026-09-20 第二次踩：这里原来写死 `[\s\S]{0,1500}`，**按字数框窗口**。
// 今天往快照里多补了五个字段加一段说明，`loading: false` 就被挤出 1500 字之外，
// 于是窗口取空、两条断言一起假红 —— **判据被自己的注释长度决定了，这不是判据。**
// 改成按结构取：从 setStorageSync('boardSnap' 起，括号配平到那一对花括号收尾为止。
function snapOf(src) {
  // 2026-10-17 审核：加载提速（eac6b153）快照改成异步 wx.setStorage({ key: 'boardSnap', … data: {…} })，两种写法都认
  let i = src.indexOf("setStorageSync('boardSnap'");
  if (i < 0) i = src.indexOf("setStorage({ key: 'boardSnap'");
  if (i < 0) return '';
  let d = 0;
  for (let k = i; k < src.length; k++) {
    if (src[k] === '{') d++;
    else if (src[k] === '}') { d--; if (d === 0) return src.slice(i, k + 1); }
  }
  return '';
}
const snapBlock = snapOf(src);
ok(/ringStyle\s*:/.test(snapBlock), 'boardSnap 快照对象里存了 ringStyle');
ok(/ringSvg\s*\(/.test(snapBlock), '存的是按当前 pct 现算的环（ringSvg），不是可能滞后的 d.ringStyle');

console.log('\n②b ★ 2026-09-20 同一个坑第二次：只差一个字段 —— 改成通用判据');
// 09-19 补了 ringStyle（环那张图），**环心那个数字 ringPct 没补**：秒开之后图是对的、正中间写着 0%。
// 病根同一句话：`Object.assign({}, snap.d, …)` 还原时带不上没存的键，data 停在初值 0（stock:85），
// 而 ringPct 全项目只有 drawRing 写，drawRing 又被 _ringDrawn 守卫直接 return 掉。
// **所以判据不能再一个一个点名 ——** 点一个补一个，下次加第三份环状态还会漏第三次。
// 改成：**drawRing 用 setData 写出去的每一个键，快照里都必须有。** 从源码里现读，不写死名单。
// ★ 反向验证时抓到：这一段第一版是**空闸** —— 把 ringPct 从快照里删掉，它照样绿。
// 因为我在源码那一行上方写的说明注释里含「ringPct: Math.round(real)」，断言被**自己的注释**满足了。
// （今晚第五次撞上"判据本身是空的"，前四次分别是：同名变量、.foot 宽度、confirm-close 里的 >、
//   全文件搜 underline。**规矩再记一遍：判据只许读代码，先把注释剥掉。**）
const nc = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const snapCode = snapOf(nc);
const drawBlk = (nc.match(/drawRing\(pct\)\s*\{[\s\S]*?\n  \},/) || [''])[0];
ok(!!drawBlk, '取得到 drawRing 的函数体');
const ringKeys = Array.from(new Set(
  (drawBlk.match(/setData\(\{[\s\S]*?\}\)/g) || []).join(' ')
    .match(/(\w+)\s*:/g) || []
).values()).map(x => x.replace(/\s*:$/, ''));
ok(ringKeys.length >= 2, 'drawRing 写出去的键读出来了：' + ringKeys.join('、'));
ringKeys.forEach(function (k) {
  ok(new RegExp('\\b' + k + '\\s*:').test(snapCode),
     '★ drawRing 写的 ' + k + ' 也存进了快照（环是几份状态，快照就得存几份）');
});
ok(ringKeys.indexOf('ringPct') >= 0, '（认一下：ringPct 确实是 drawRing 写的键之一，判据没读空）');

console.log('\n②c 秒开时会显示「假数」的，快照一个都不能少（2026-09-20 第三次踩）');
// ②b 那条只守 drawRing 写的键。今天又发现月度三块牌和今日车流也漏了 ——
// **反向验证当场证明 ②b 守不住它们**（把 mIn 从快照拿掉，d108 照样绿），所以这里单列。
// **判据是「秒开那一瞬间他会不会看到一个错的数」，不是「有没有漏键」**：
//   · mIn/mOut/mDirect 初值是 { cars:0, w:'0.000' } → 闪「0 车 0.000 吨」；
//   · todayIn/todayOut 初值是 { idle:true } → 闪成「今天没有车」。
// 而 trendReady / priceReady / covLabel / cal* 这些**不在这里**：它们初值是 false，
// 界面上对应的是 wx:if **不渲染** —— 那是"晚一点出现"，不是"显示一个假数"，不用补。
['mIn', 'mOut', 'mDirect', 'todayIn', 'todayOut'].forEach(function (k) {
  ok(new RegExp('\\b' + k + ':\\s*d\\.' + k + '\\b').test(snapCode),
     '★ ' + k + ' 存进了快照（不存＝秒开先给他看一个假数，随后才跳到真数）');
});

console.log('\n③ 静态：还原时"认已画环"必须以快照真带 ringStyle 为前提');
ok(/snap\.d\.fund\.pct\s*!==\s*undefined\s*&&\s*snap\.d\.ringStyle/.test(src),
   '_ringDrawn 只在 snap.d.ringStyle 存在时才置真（不虚设、否则 drawRing 被 return 挡掉，环停在空）');

console.log('\n④ 静态：drawRing 仍保留"值没变不重播动画"的优化（别把它误删了）');
ok(/this\._ringDrawn\s*&&\s*this\._lastPct\s*===\s*key/.test(src), 'drawRing 的去重守卫还在（:826）');

console.log(bad ? '\nd108 不通过：' + bad + ' 项' : '\nd108 通过');
process.exit(bad ? 1 : 0);
