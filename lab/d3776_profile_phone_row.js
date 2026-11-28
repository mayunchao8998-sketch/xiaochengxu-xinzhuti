// d3776 · 账号资料页手机号一条：号码不被盖、已验证与换号按钮不叠（静态断言＋反证）
// 钉住：
//   1 号码（.ap-pn）与其容器（.ap-num）不换行、不绝对定位，且不被挤缩（flex-shrink:0），11 位永远显示全
//   2 已验证标（.ap-ok）、换号按钮（.ap-pill）都在文档流里（本体不是 position:absolute），空间有保留：
//     手机号一条（.ap-ph）允许折行（flex-wrap:wrap）、按钮靠右（margin-left:auto）、不被挤缩、热区宽度 ≥ 88rpx
//   3 所有 getPhoneNumber 按钮的文案不含「：」，换号按钮文案为「更换手机号」；闻喜库旧样式分支（冻结）剥掉不测，另断言它仍是原文案
//   4 同类行扫一遍：详情页「改」「等领导批」不被挤缩且「改」热区撑到 88rpx；工牌卡号码不换行不被挤缩
// 反证：取 HEAD 版（改前）的注册页 wxml／wxss 回灌同一套断言，必须变红；
//       再把现版的 .ap-pn 的 nowrap 抹掉，也必须变红。
// 用法：node lab/d3776_profile_phone_row.js
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const head = f => execFileSync('git', ['show', 'HEAD:' + f], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
const REG_WXML = 'miniprogram/pages/register/index.wxml', REG_WXSS = 'miniprogram/pages/register/index.wxss';

// 取某个类名本体的所有规则正文（只认 .cls 或 .cls,.x 这种本体，不含 ::before/::after 等伪元素与后代选择器）
function body(css, cls) {
  const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  while ((m = re.exec(css))) {
    const sels = m[1].split(',').map(s => s.trim());
    if (sels.indexOf('.' + cls) >= 0) out.push(m[2]);
  }
  return out.join(';');
}
const has = (b, re) => re.test(b.replace(/\s+/g, ' '));

// 闻喜库岗位落到本页的旧样式整块是冻结件（d869／d1782 w1 钉死），不在本次修改和断言范围；先剥掉再测
const WX_A = "me.role === 'wenxi'}}\">", WX_B = "me.role !== 'wenxi'}}\">";
function stripWenxi(w) { const a = w.indexOf(WX_A), b = w.indexOf(WX_B); return (a < 0 || b < a) ? w : w.slice(0, a) + w.slice(b); }
function check(wxml, css) {
  wxml = stripWenxi(wxml);
  const bad = [];
  const t = (c, m) => { if (!c) bad.push(m); };
  const pn = body(css, 'ap-pn'), num = body(css, 'ap-num'), ok = body(css, 'ap-ok'), pill = body(css, 'ap-pill'), ph = body(css, 'ap-ph'), l = body(css, 'ap-l');
  // 1 号码
  t(has(pn + ';' + num, /white-space:\s*nowrap/) && has(pn, /white-space:\s*nowrap/), '号码 .ap-pn 没有 nowrap');
  t(has(num, /white-space:\s*nowrap/), '.ap-num 没有 nowrap');
  t(!has(pn, /position:\s*(absolute|fixed)/) && !has(num, /position:\s*(absolute|fixed)/), '号码或其容器绝对定位');
  t(has(pn, /flex-shrink:\s*0/), '号码 .ap-pn 会被挤缩（缺 flex-shrink:0）');
  // 2 已验证标与按钮
  t(!has(ok, /position:\s*(absolute|fixed)/), '已验证标绝对定位');
  t(!has(pill, /position:\s*(absolute|fixed)/), '换号按钮本体绝对定位');
  t(has(ok, /flex-shrink:\s*0/), '已验证标会被挤缩');
  t(has(pill, /flex-shrink:\s*0/), '换号按钮会被挤缩');
  t(has(ph, /flex-wrap:\s*wrap/), '手机号一条不能折行，窄屏会叠');
  t(has(pill, /margin:\s*0 0 0 auto/), '换号按钮不靠右（缺 margin-left:auto）');
  const mw = pill.match(/min-width:\s*(\d+)rpx/);
  t(mw && +mw[1] >= 88 && +mw[1] % 8 === 0, '换号按钮最小宽度不足 88rpx');
  t(has(l, /min-width:\s*0/) && has(l, /flex:\s*1 1 auto/), '.ap-l 没有保留号码自身宽度（flex:1 1 auto）');
  // 3 文案
  const btns = wxml.match(/<button[^>]*getPhoneNumber[^>]*>[^<]*<\/button>/g) || [];
  t(btns.length >= 4, 'getPhoneNumber 按钮少于 4 个：' + btns.length);
  btns.forEach(b => { const tx = b.replace(/<[^>]+>/g, ''); t(!/[：:]/.test(tx), '按钮文案含冒号：' + tx); });
  t(!/换个号/.test(wxml), '仍有「换个号」文案');
  t((wxml.match(/>更换手机号<\/button>/g) || []).length === 1, '「更换手机号」应出现在方向 A 编辑态');
  return bad;
}

let bad = 0;
const say = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d3776】账号资料手机号一条');
const wxml = rd(REG_WXML), wxss = rd(REG_WXSS);
const now = check(wxml, wxss);
say(now.length === 0, '现版注册页手机号一条全部过关' + (now.length ? '：' + now.join('；') : ''));
// 闻喜库旧样式分支原样不动（仍是基线文案）
{ const a = wxml.indexOf(WX_A), b = wxml.indexOf(WX_B); const seg = wxml.slice(a, b);
  say(a > 0 && b > a && seg.indexOf('>换个号：重新验证 ›</button>') > 0, '闻喜库旧样式分支未改（仍是原文案）'); }
// 号码在 wxml 里确有两处（编辑态与首次注册态），且都在 .ap-num 里
say((wxml.match(/class="ap-num"/g) || []).length === 2 && (wxml.match(/class="ap-pn"/g) || []).length === 2, '两处手机号一条都用 .ap-num／.ap-pn');
// 4 同类行
const dx = rd('miniprogram/pages/detail/index.wxss'), uc = rd('miniprogram/components/usercard/index.wxss');
say(has(body(dx, 'fix'), /flex-shrink:\s*0/) && has(body(dx, 'fix'), /white-space:\s*nowrap/), '详情页「改」不被挤缩');
say(/\.fix::after\{[^}]*top:\s*-24rpx[^}]*bottom:\s*-24rpx/.test(dx.replace(/\s+/g, '')) || /\.fix::after\{[^}]*top:-24rpx;bottom:-24rpx/.test(dx.replace(/\s+/g, '')), '详情页「改」热区上下各撑 24rpx（≥88rpx）');
say(has(body(dx, 'fxw'), /flex-shrink:\s*0/), '详情页「等领导批」不被挤缩');
say(has(body(dx, 'v'), /min-width:\s*0/), '详情页值列 .v 可收缩（min-width:0），不顶掉右侧按钮');
say(has(body(uc, 'wk-ph'), /white-space:\s*nowrap/) && has(body(uc, 'wk-ph'), /flex-shrink:\s*0/), '工牌卡号码不换行不被挤缩');
say(has(body(uc, 'wk-go'), /flex-shrink:\s*0/), '工牌卡「账号资料 ›」不被挤缩');

// 反证一：改前（HEAD）的注册页必须被测红
let oldW, oldC;
try { oldW = head(REG_WXML); oldC = head(REG_WXSS); } catch (e) { oldW = null; }
if (oldW) {
  // HEAD 可能已含本次修复（提交之后）；此时改走还原版：把现版手工退回旧写法
  let o = check(oldW, oldC);
  if (o.length === 0) {
    oldC = wxss.replace(/\.ap-pn\{[^}]*\}/, '.ap-pn{ font-size:32rpx; font-weight:700; color:#25272A; }').replace(/flex-wrap:\s*wrap;/, '');
    oldW = wxml.replace(/更换手机号/g, '换个号：重新验证 ›');
    o = check(oldW, oldC);
  }
  say(o.length > 0, '反证：旧代码回灌后断言变红（' + o.length + ' 条：' + o.slice(0, 3).join('；') + '…）');
}
// 反证二：现版抹掉 nowrap
const noNowrap = check(wxml, wxss.replace(/(\.ap-pn\{[^}]*?)white-space:nowrap;?/, '$1'));
say(noNowrap.some(x => /nowrap/.test(x)), '反证：抹掉号码 nowrap 后变红');
// 反证三：把按钮改成绝对定位
const absPill = check(wxml, wxss.replace('.ap-pill{\n  position:relative;', '.ap-pill{\n  position:absolute;'));
say(absPill.some(x => /绝对定位/.test(x)), '反证：换号按钮改绝对定位后变红');
// 反证四：文案带冒号
const colon = check(wxml.replace(/更换手机号/, '换号：重新验证'), wxss);
say(colon.some(x => /冒号/.test(x)), '反证：按钮文案带「：」后变红');

console.log(bad ? '\n❌ d3776 有 ' + bad + ' 项未过' : '\n✅ d3776 全过');
process.exit(bad ? 1 : 0);
