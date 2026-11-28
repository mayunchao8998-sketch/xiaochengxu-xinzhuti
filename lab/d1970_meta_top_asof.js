// d1970 · 2026-10-16 J07/C02 收尾（审核裁定）：「● 查了：xxx · 数据截至 HH:MM」在每条回答最上方、结论句之前
//   1 查了行在结论句（.atx）之前，不再放 .afoot 里
//   2 「数据截至」只在有 readAt 时才显示；服务端 readAt＝本次读数的时刻（HH:MM），一张单都没读就是空串，不编时间
//   3 前端只收 HH:MM 形状的 readAt，别的一律当没有
//   4 无痕：这一行放进数格所在的玻璃卡、在数格上方（m1 隐藏、m2 显示）
// 撤修反证：挪回 afoot、「数据截至」不看 readAt、把 readAt 写成假时刻、前端不校验形状，套件必须变红
const fs = require('fs'), path = require('path');
const K = require('./d1900_common');
const { ok } = K;
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
function suite(tag, wx, js, ai, css) {
  const ac = wx.slice(wx.indexOf('<view class="acard {{item.fixed'));
  const iM = ac.indexOf('class="usedw"'), iT = ac.indexOf('<view class="atx">') >= 0 ? ac.indexOf('<view class="atx">') : ac.indexOf('<template is="ansnl"');   // 问069：已查 N 项胶囊在结论之前
  ok('1', iM > 0 && iT > iM && !/class="afoot[^"]*"[^>]*>查了/.test(wx) && /class="usedw" wx:if="\{\{item\.used\}\}"/.test(ac) && !/查了：/.test(wx), tag + '1 已查 N 项胶囊在结论句前，afoot 里不再写查了');
  // 2026-10-17 审核：N10-N14（8ec907b4）答案下又多一处「数据截至」，改成逐处查：每处「数据截至」都挂 wx:if、每个分隔点都挂 wx:if
  const nAs = (wx.replace(/<!--[\s\S]*?-->/g, '').match(/数据截至/g) || []).length, nAsG = (wx.match(/wx:if="\{\{item\.readAt\}\}"><view class="uk">数据截至<\/view><view class="uv uvn">\{\{item\.readAt\}\}<\/view>/g) || []).length;
  const nSep = 0, nSepG = 0;
  // 问085-c2 文稿面板（aiux 合并进来）又有一处「数据截至」：只认 panel.readAt 且带 wx:if，并且 panel.readAt 必须取自消息的 m.readAt（即 item.readAt 的同一个值），不另编时间
  const nAsP = (wx.match(/wx:if="\{\{panel\.readAt\}\}"><view class="psi"><text class="psk">数据截至<\/text><text class="psv">\{\{panel\.readAt\}\}<\/text><\/view>/g) || []).length, panelSrc = /panel: \{[^\n]*?full: false, readAt: m\.readAt \|\| '',/.test(js);
  ok('2a', nAs >= 1 && nAs === nAsG + nAsP && (nAsP === 0 || panelSrc) && !/数据截至 \d/.test(wx) && !/\{\{(?!item\.readAt)[^}]*\}\}<\/view><\/view>[^\n]*数据截至/.test(wx), tag + '2a 数据截至只来自 item.readAt 且带 wx:if');
  ok('2b', /readAt: \(\) => memo\.asOf \? memo\.asOf\.slice\(11, 16\) : ''/.test(ai) && /readAt: env\.readAt\(\)/.test(ai), tag + '2b 服务端 readAt＝取数时刻的 HH:MM，没读过就是空串');
  // 2026-10-17 审核：N08（9b1ed280）readAt 行后又接了 cash 等字段，不再紧跟「 });」，改认行尾逗号或收尾
  const m = js.match(/readAt: (\/\^[^\n]*?\$\/\.test\(String\(d\.readAt \|\| ''\)\) \? String\(d\.readAt\) : '')(?:,| \}\);)/);
  let good = false;
  if (m) { const f = new Function('d', 'return ' + m[1]); good = f({ readAt: '09:41' }) === '09:41' && f({}) === '' && f({ readAt: '23:99x' }) === '' && f({ readAt: '2026-10-16' }) === ''; }
  ok('3', good, tag + '3 前端只收 HH:MM：09:41 保留，缺省、带杂字、整日期都当没有');
  ok('4', /\.page\.incog\{ --ink3:#B3B7BE; \}/.test(css) && /\.page\.incog\{ --ink:#F1F2F4;/.test(css) && /\n\.usedc\{[^}]*color:var\(--ink3\)/.test(css) && /\n\.uk\{[^}]*color:var\(--ink3\)/.test(css) && /\n\.uv\{[^}]*color:var\(--ink\)/.test(css) && !/\n\.(usedc|usedg|usedx|uk|uv)\{[^}]*(background|color:#)/.test(css) && !/class="meta m[12]"/.test(wx), tag + '4 无痕：问164 起已查行无底，无痕下靠令牌变浅（--ink／--ink3 在 .page.incog 里改浅，.usedc／.uk／.uv 走令牌、不写死深色、不套底），旧 m1/m2 已删');
}
(() => {
  console.log('\n【d1970】查了行置顶＋数据截至');
  const a = [R('miniprogram/pages/aiask/index.wxml'), R('miniprogram/pages/aiask/index.js'), R('cloudfunctions/ai/index.js'), R('miniprogram/pages/aiask/index.wxss')];
  suite('', ...a);
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = (name, i, f, t) => {
    const b0 = K.badN(), log = console.log, lines = [], b = a.slice();
    if (a[i].indexOf(f) < 0) { ok('r', false, '反证目标找不到：' + name); return; }
    b[i] = a[i].split(f).join(t);
    console.log = x => lines.push(x);
    try { suite('', ...b); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log;
    const red = lines.filter(l => /❌/.test(l)); K.resetBad(b0);
    ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条');
  };
  rev('面板数据截至不看 readAt', 0, '<view class="psub" wx:if="{{panel.readAt}}">', '<view class="psub">');
  rev('面板 readAt 不取自消息', 1, "full: false, readAt: m.readAt || ''", "full: false, readAt: '09:41'");
  rev('挪回 afoot', 0, '<view class="usedw" wx:if="{{item.used}}">', '<view class="afoot ris" wx:if="{{item.used}}">查了');
  rev('已查行放到结论之后', 0, '<view class="usedw" wx:if="{{item.used}}">', '<view class="usedw2" wx:if="{{item.used}}">');
  rev('数据截至不看 readAt', 0, '<view class="usedx uvw" wx:if="{{item.readAt}}"><view class="uk">数据截至', '<view class="usedx uvw"><view class="uk">数据截至');
  rev('把 readAt 写成假时刻', 2, "readAt: () => memo.asOf ? memo.asOf.slice(11, 16) : ''", "readAt: () => '09:41'");
  rev('前端不校验形状', 1, "readAt: /^\\d{2}:\\d{2}$/.test(String(d.readAt || '')) ? String(d.readAt) : ''", "readAt: String(d.readAt || '09:41')");
  rev('无痕令牌去掉', 3, '.page.incog{ --ink3:#B3B7BE; }', '.page.incog{ --ink3x:#B3B7BE; }');
  rev('已查胶囊写死深色', 3, '.usedc{ display:inline-flex; align-items:center; height:88rpx; padding:0; font-size:24rpx; font-weight:400; color:var(--ink3);', '.usedc{ display:inline-flex; align-items:center; height:88rpx; padding:0; font-size:24rpx; font-weight:400; color:#80848A;');
  K.done('d1970');
})();
