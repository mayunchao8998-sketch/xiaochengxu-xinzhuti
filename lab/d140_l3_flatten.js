// d140 · iOS 27 L3 收尾四件（2026-09-20 设计 1 出规格、aa审核 逐条批）：
//   一 压平「浅灰容器里套浅灰控件」3 处
//   二 plan 浮条底部留白 340 → 440（实测账，见 d136）
//   三 A 类漏网 6 处（**原来那把尺子有盲区**）
//   四 次按钮档 4 处统一（**次按钮原来比主按钮还亮，是反的**）
//
// ★ 这条演练里最值得留给下一个人的一句，是第三节那把尺子：
//   **尺子按「长什么样」写，就只能量到长成那样的。**
//   原尺子要「白底 + 一道**白**描边」，于是「白底 + **暖灰**描边」那一整类整个没被扫到。
//   按「**它是不是控件**」写才量得全 —— 控件的凭据在 wxml（有没有 bindtap、是不是 input/textarea），
//   不在 wxss 的描边颜色里。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
// 取一条规则的规则体（剥注释后按花括号配平），判据只读代码
const rule = (file, sel) => {
  const css = R(file).replace(/\/\*[\s\S]*?\*\//g, '');
  const m = new RegExp('(^|\\n)\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[\\s{,])[^{}]*\\{').exec(css);
  if (!m) return '';
  const st = css.indexOf('{', m.index);
  let d = 0;
  for (let k = st; k < css.length; k++) {
    if (css[k] === '{') d++;
    else if (css[k] === '}') { d--; if (d === 0) return css.slice(st, k + 1).replace(/\s+/g, ' '); }
  }
  return '';
};
const GRAY = 'rgba(118,112,104,.10)';

console.log('【d140】L3 收尾四件');

console.log('\n① 三处容器撤底 —— 换一圈细描边，**分组不能丢**');
[['pages/plan/index.wxss', '.cbk', '一辆车＝一块，多车计划靠它分车'],
 ['pages/wxtask/index.wxss', '.wt-truck', '一辆车＝一块'],
 ['pages/wxtask/index.wxss', '.wt-acts', '操作区＝一块']].forEach(function (x) {
  const b = rule(x[0], x[1]);
  ok(/background:none;/.test(b), x[1] + '：底撤了（里面套着同值浅灰，三层浅色压一层）');
  ok((x[0].indexOf('wxtask') >= 0 ? /box-shadow:inset 0 0 0 1rpx rgba\(120,110,96,\.16\)/ : /box-shadow:var\(--sh-ring\)/).test(b),   // 闻喜库冻结，仍是原字面值
     '★ ' + x[1] + '：换成一圈细描边，**分组还在**（' + x[2] + '）—— 只撤底不加线会把几块读成一串平行的行');
  ok(!new RegExp('background:' + GRAY.replace(/[.()]/g, '\\$&')).test(b), x[1] + ' 不再是浅灰底');
});
// 不许顺手动别的
// 2026-09-23 待办 1.13 F1（普查定稿 ③ 车辆卡，用户选定）：车卡改卡包车卡式，.cbk 按定稿改成贴边 + 36rpx 圆角——原「不许动」这条由定稿接替
{ const css = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'plan', 'index.wxss'), 'utf8');
  ok(/\.cbk\{[^}]*padding:0 !important[^}]*border-radius:32rpx !important/.test(css), '.cbk 按 1.13 定稿：padding 0、圆角 32rpx（③ 车辆卡）'); }
ok(/filter:opacity\(\.58\)/.test(R('pages/wxtask/index.wxss')), '.wt-truck.done 那套 filter 保留');
ok(/\.wt-actrow\{[\s\S]{0,200}border-bottom:1rpx solid/.test(R('pages/wxtask/index.wxss')), '.wt-actrow 分隔线保留');

console.log('\n② 浮条留白 440（这条的判据本身在 d136，这里只认一眼）');
ok(/calc\(440rpx \+ env\(safe-area-inset-bottom\)\)/.test(R('pages/plan/index.wxss')), '.page 留白 440');

console.log('\n③ A 类漏网 6 处 —— 撤白底和白高光，**描边一概保留或补上**');
[['pages/detail/index.wxss', '.alertack', '「知道了」按钮'],
 ['pages/detail/index.wxss', '.wbscan', '扫磅单'],
 ['pages/detail/index.wxss', '.cmslot', '传照片的空格子'],
 ['pages/detail/index.wxss', '.trkadd', '加运输照片'],
 ['pages/planexport/index.wxss', '.wbscan', '扫磅单（另一页同一件东西）'],
 ['pages/detail/index.wxss', '.sealwhy', 'textarea　填盖章原因']].forEach(function (x) {
  const b = rule(x[0], x[1]);
  ok(b.indexOf(GRAY) >= 0, x[1] + '（' + x[2] + '）换成浅灰');
  ok(!/inset 0 1rpx 0 rgba\(255,255,255/.test(b),
     x[1] + '：白高光撤了（那是玻璃的壁厚，L3 不用玻璃就没出处）');
  ok(/box-shadow:[^;]*var\(--sh-ring\)/.test(b),
     '★ ' + x[1] + '：描边在 —— 它是「这儿能点/这儿能填」的唯一边界');
});
// .sealwhy 那条是**补**不是撤：它原来一道边都没有
ok(/box-shadow:var\(--sh-ring\)/.test(rule('pages/detail/index.wxss', '.sealwhy')),
   '★ .sealwhy 的描边是**补上去的**（原来一道边都没有，换浅灰后会跟卡糊在一起）');

console.log('\n④ 次按钮档：四处一个配方（原来四种白、三种描边、两种粗细）');
const SUBS = [['pages/plan/index.wxss', '.pbtn.sub'], ['pages/binder/index.wxss', '.save.ghost'],
              ['pages/wxtask/index.wxss', '.wt-btn.ghost']];
SUBS.forEach(function (x) {
  const b = rule(x[0], x[1]);
  ok(b.indexOf('background:' + GRAY) >= 0, x[1] + '：浅灰底（原来比主按钮还亮，是反的）');
  ok((x[0].indexOf('wxtask') >= 0 ? /box-shadow:inset 0 0 0 1rpx rgba\(120,110,96,\.16\), 0 1rpx 3rpx rgba\(70,60,50,\.06\)/ : /box-shadow:var\(--sh-ring\),var\(--sh-float\)/).test(b),
     '★ ' + x[1] + '：同一条描边 + 同一道外影（1rpx，不是 2rpx）');
  ok(!/rgba\(255,255,255/.test(b), x[1] + '：白高光和白底都没了');
  ok((x[0].indexOf('wxtask') >= 0 ? /font-weight:500/ : /font-weight:600/).test(b), x[1] + '：字重（闻喜库冻结仍 500，其余问113-H 收 600）');
});
// 尺寸一律不动
ok(/font-size:var\(--fs-3\)/.test(rule('pages/plan/index.wxss', '.pbtn.sub')) && /margin-top:16rpx/.test(rule('pages/plan/index.wxss', '.pbtn.sub')),
   '.pbtn.sub 的字号和外边距保留（尺寸照 C30，不在这一档管辖内）');
// 问894 体积回压：.btn-reject 无任何 wxml／js 引用（死规则），整条删；改钉「已不存在」，次按钮档其余三处照旧
ok(!/btn-reject/.test(R('pages/salesplan/index.wxss')), '★ .btn-reject 死规则已删（wxml／js 无引用）');
// 状态行不许动
// 2026-10-18 改钉：问071（7a752c38）按压两条曲线把小控件缩放统一为 .97 并挂 var(--pr)，原 .96 已被取代；判据改严为缩放＋曲线都要在，旧 .96 反证必须红
{ const SP = R('pages/salesplan/index.wxss'), pin = t => /\.btn-claim:active\{\s*transform:scale\(\.97\);\s*transition:var\(--pr\);/.test(t);
  ok(pin(SP), ':active 状态行＝问071 小控件档 .97＋按压曲线');
  ok(!pin(SP.replace(/transform:scale\(\.97\);\s*transition:var\(--pr\);/, 'transform:scale(.96); transition:var(--pr);')), '反证：退回旧 .96 应被抓到'); }
ok(/\.wt-btn\.off\{ opacity:\.45/.test(R('pages/wxtask/index.wxss')), '.off 状态行没动');

console.log('\n⑤ 切换页签视图重做（2026-09-20，用户原话「丑死了」）');
const mj = R('pages/mine/index.js'), mw = R('pages/mine/index.wxml');
const mjNc = mj.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
// ★ roles 在**两个地方**构造：render 里一处、pickRole 切完角色又重建一处。
// **只改一处的话，切一次角色那串页签就没了** —— 今晚 d117 已经因为「两份要一致只改了一份」抓过两次。
const builds = mjNc.match(/roles:\s*ORDER\.map\([\s\S]*?\}\)\),/g) || [];
ok(builds.length === 2, '★ roles 确实有两处构造（找到 ' + builds.length + ' 处）—— 判据没读空');
builds.forEach(function (b, i) {
  ok(/tabs:\s*tabsOf\(\w+\)\.map\(t => t\.text\)\.join\('　'\)/.test(b),
     '★ 第 ' + (i + 1) + ' 处也带上了 tabs —— 只改一处，切一次角色页签串就没了');
});
// 界面那一半
ok(/class="ssec swsec">切换页签视图</.test(mw) && /不改你的实际权限/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram', 'pages', 'mine', 'index.js'), 'utf8')),
   '小标题的半句 1.16 删（D137）；「不改权限」这句担心仍在切换确认弹窗里说'); // 2026-09-23 待办 1.16（用户定「提示语全部删掉」，清单 docs/清单-删除提示语）：这句删了——与本条旧「留」判定冲突，已报审核裁
ok(/class="swt">\{\{item\.tabs\}\}/.test(mw),
   '★ 每行画出了页签串 —— **它叫「切换页签视图」，原来屏幕上一个页签都没有**');
ok(/class="swcur" wx:if="\{\{item\.on\}\}"/.test(mw), '「当前」是紧跟名字的小标，不是右边一行灰字');
const ws2 = R('pages/mine/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
ok(/\.swrow\.on\{[^}]*box-shadow:var\(--sh-ring\)/.test(ws2),
   '★ `.srow.on` 原来**在 wxss 里根本没定义** —— 那是「当前标记不明显」的全部原因，现在补上了整块琥珀描边');
ok(/\.swrow\{[^}]*background:rgba\(118,112,104,\.10\)/.test(ws2),
   '底用 .10 那一档（规格原写 .06，压在近白弹层底上只有约 1.05:1，比它要解决的问题还弱）');
ok(/\.swrow\{[^}]*border-bottom:none/.test(ws2),
   '★ 去掉分隔线改成块 —— **真正把两类东西分开的是形状，不是底色**（.10 在近白底上也只有 1.12:1）');
ok(!/swicon|swimg/.test(ws2 + mw), '不加图标（七个角色七张图是新造资产，而这是一年点不了几次的运维工具）');
ok(/pickRole\(e\)/.test(mjNc) && /bindtap="pickRole"/.test(mw), 'pickRole 方法本身一个字没动');

console.log(bad ? '\n❌ d140 有 ' + bad + ' 处不对' : '\n✅ d140 全部通过');
process.exit(bad ? 1 : 0);
