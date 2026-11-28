// d1961 · 2026-10-16 J07 无痕提问·页面接线（静态核对页面源码）
//   1 输入栏模板左端有幽灵开关（bindtap=toggleIncog），两处用到 inbar 的地方都传了 incog
//   2 开启后页面带 incog 类、顶部出「无痕」标签；切换时清空对话
//   3 无痕下提问带 incognito:true；点赞／点踩的句子不写本地存储
//   4 页面样式：.page.incog 转暗灰 + .lite 降级帧；无痕状态不写任何本地存储
// 撤修反证：不带 incognito、无痕下仍写本地反馈、去掉 .lite 降级帧，套件必须变红
const fs = require('fs'), path = require('path');
const K = require('./d1900_common');
const { ok } = K;
const B = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const rd = f => fs.readFileSync(path.join(B, f), 'utf8');
function suite(tag, js, wx, css, l6) {
  if (l6 === undefined) l6 = rd('x1024_l6.js');
  const tpl = (wx.match(/<template name="inbar">[\s\S]*?<\/template>/) || [])[0] || '';
  // 审核 10-19：520c415d（问081 顶栏一排）把无痕开关从输入栏幽灵钮搬到顶部一排 .hdb；输入栏模板里不许再有第二个入口
  const hd = (wx.match(/<view class="chathd">[\s\S]*?<view class="hdr">[\s\S]*?<\/view>\s*<\/view>\s*<\/view>/) || [])[0] || '';
  // 问980（11-11）：无痕开关入口总闸关闭——页面模板里一个入口都没有（顶部一排、输入栏都不许有），入口只经「添加」半屏的 INCOG_SHOW 总闸出，闸关着；功能代码原样保留
  ok('1', tpl.length > 0 && wx.indexOf('toggleIncog') < 0 && tpl.indexOf('class="ghost') < 0 && !/bindtap="toggleIncog"/.test(hd) && /const INCOG_SHOW = false;/.test(l6) && /if \(INCOG_SHOW && d\.role !== 'guest'\) rows\.push\(\{ k: 'incog'/.test(l6) && /if \(k === 'incog'\) \{ this\.toggleIncog\(\); return; \}/.test(js), tag + '1 无痕入口：页面模板零入口、总闸关着、闸后入口与处理仍在');
  { const all = (wx.match(/is="inbar"/g) || []).length;   // 问081 后只剩一处用到 inbar，凡用到的都必须传 incog
    ok('1b', all >= 1 && (wx.match(/is="inbar" data="\{\{[^}]*\bincog\b[^}]*\}\}"/g) || []).length === all, tag + '1b 每处 inbar 都传 incog（现 ' + all + ' 处）'); }
  ok('2', /\{\{incog \? 'incog' : ''\}\}/.test(wx) && /t: d\.incog \? '关闭无痕' : '无痕'/.test(l6) && /toggleIncog\(\) \{[\s\S]*?incog: !this\.data\.incog,[^}\n]*? msgs: \[\]/.test(js), tag + '2 页面带 incog 类、添加半屏里入口文案「无痕／关闭无痕」、切换清空对话');
  ok('3', /if \(this\.data\.incog\) req = Object\.assign\(\{\}, req, \{ incognito: true \}\)/.test(js), tag + '3 无痕下请求带 incognito:true');
  ok('3b', (js.match(/if \(this\.data\.incog\) \{[^\n]*已记下/g) || []).length === 2, tag + '3b 点赞、点踩两处无痕下不写本地存储');
  ok('4', /\.page\.incog\{[^}]*linear-gradient/.test(css) && /\.page\.v8\.incog\.lite\{/.test(css) && /\.page\.incog \.hdb\{[^}]*color:#F1F2F4/.test(css) && /\.page\.incog \.hdb \.gi\{[^}]*invert/.test(css), tag + '4 暗灰页面 + .lite 降级帧（页面）＋顶部一排钮在无痕下的浅色字、图标反白');
  ok('4d', /\.page\.incog \.acard\.plain, \.page\.v8\.incog\.lite \.acard\.plain\{[^}]*padding:0;[^}]*background:none;[^}]*border:none/.test(css), tag + '4d 无痕下 AI 回答是无底色纯文字（plain 压过无痕玻璃规则，常规与简版）');
  ok('4e', /\.page\.v8\.incog \.gwrap\{[^}]*border:0\.5px solid rgba\(255,255,255,\.18\)[^}]*border-radius:\s*24rpx[^}]*overflow:hidden[^}]*background:linear-gradient\(180deg,rgba\(255,255,255,\.18\)/.test(css) && /\.page\.v8\.incog\.lite \.gwrap\{[^}]*background:rgba\(255,255,255,\.12\)/.test(css) && !/\.page\.incog \.grid \.gc\{ border-right-color/.test(css), tag + '4e 无痕下数格＝圆角半透明玻璃（问469 圆角 32 改卡档 24、线 0.5px；常规渐变、简版纯色），不是方角通栏带');
  ok('4c', /\.hdr\{[^}]*display:flex/.test(css) && /\.hdr \.hdb \+ \.hdb\{[^}]*margin-left:\s*(1[6-9]|[2-9][0-9])rpx/.test(css) && /\.page\.incog \.chathd\{[^}]*padding-right:\s*0/.test(css), tag + '4c 无痕开关与「新对话」同在右侧一排（问081 520c415d），间距 ≥ 16rpx 不重叠');
  const tg = (js.match(/toggleIncog\(\) \{[\s\S]*?\n  \},/) || [])[0] || '';
  ok('4b', tg.indexOf('Storage') < 0, tag + '4b 开关逻辑不碰本地存储');
}
(() => {
  console.log('\n【d1961】J07 页面接线');
  const js = rd('index.js'), wx = rd('index.wxml'), css = rd('index.wxss');
  suite('', js, wx, css);
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, f) => {
    const b0 = K.badN(), log = console.log, lines = [];
    console.log = x => lines.push(x);
    try { f(); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  rev('不带 incognito', () => suite('', js.replace('{ incognito: true }', '{}'), wx, css));
  rev('无痕下仍写本地反馈', () => suite('', js.split('if (this.data.incog) { wx.showToast').join('if (false) { wx.showToast'), wx, css));
  rev('去掉 .lite 降级帧', () => suite('', js, wx, css.replace('.page.v8.incog.lite{', '.page.v8.xx.lite{')));
  rev('无痕开关压住新对话', () => suite('', js, wx, css.replace('.hdr .hdb + .hdb{ margin-left:16rpx; }', '')));
  rev('输入栏模板里又长出第二个无痕入口', () => suite('', js, wx.replace('<view class="dotst"', '<view class="ghost" bindtap="toggleIncog"></view><view class="dotst"')   /* 2026-10-24 审核：L327 输入条去掉 snapb，插入点改到输入条里唯一的 dotst */, css));
  rev('入口总闸被打开', () => suite('', js, wx, css, rd('x1024_l6.js').replace('const INCOG_SHOW = false;', 'const INCOG_SHOW = true;')));
  rev('页面模板里又长出无痕入口', () => suite('', js, wx.replace('<view class="dotst"', '<view bindtap="toggleIncog"></view><view class="dotst"'), css));
  rev('无痕下顶部钮字色丢了', () => suite('', js, wx, css.replace('.page.incog .hdb{ color:#F1F2F4; }', '')));
  rev('无痕下 AI 回答变灰条', () => suite('', js, wx, css.replace('.page.incog .acard.plain, .page.v8.incog.lite .acard.plain{', '.page.incog .acardx.plain{')));
  rev('无痕数格变方角通栏', () => suite('', js, wx, css.replace('border:0.5px solid rgba(255,255,255,.18); border-radius:24rpx; overflow:hidden; background:linear-gradient(180deg,rgba(255,255,255,.18)', 'border:0.5px solid rgba(255,255,255,.18); border-radius:0; overflow:hidden; background:linear-gradient(180deg,rgba(255,255,255,.18)')));
  K.done('d1961');
})();
