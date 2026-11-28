// d1850 · 2026-10-15 图标彩色（用户 10-15「图标彩色通过，开工」；规格 docs/设计/图标彩色-20261015/规格.md）
// 2026-10-31 只换锚点，判据不变：任务12 aiask 去快捷钮／推荐行图标，原「存在」类断言换成「不存在」（只更严）
// 钉住：各落点（我的页宫格/寄存货/设置行、入库页与工具页圆钮、全局 v7、流水页标签图标、AI 页快捷钮与欢迎图标）
//   ① 图标线色 = 色表色值、线宽 1.8   ② 玻璃淡染 = 该色 ×32% / ×16% 预算 rgba（不用 color-mix）、再叠白玻璃   ③ lite 降级 = 该色 20% 混白实底 + 该色 38% 边、无图层渐变
//   ④ 不留实色块（我的页 10-11 的 iOS 系统色块已撤）  ⑤ mine .ginv（F15）与 stock .ginv 分开   ⑥ AI 蓝 #3E6FD8 原样在
// 2026-11-02 清红二1102 项2（审核授权 11-02）：② 段十枚（add、add-tool 两页的 gplan/gexp/gimp/gpool/gwait）改钉页内真实类 .page.v7.v7 .mic.g*，线色 #7A7E80、线宽 1.8；
//   反证 --bug：把两页的 .page.v7.v7 .mic.g 退回旧选择器 .menucard .mic.g → ② 段必红
// 用法：node lab/d1850_icon_color_spots.js（反证已内置：定稿被改回旧写法即红）
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
const F = { F01:'#6B63C9',F02:'#3E9484',F03:'#9566BE',F04:'#C5627E',F05:'#C28B3A',F06:'#4A8FB8',F07:'#6A9A4E',F08:'#A8764A',F09:'#D27A54',F10:'#8F8A3C',F11:'#B5588F',F12:'#3F7FBF',F13:'#D6A03A',F14:'#6E8CA0',F15:'#5A9E7A',F16:'#E0803A' };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lite = h => '#' + rgb(h).map(v => ('0' + Math.round(v * .2 + 255 * .8).toString(16)).slice(-2).toUpperCase()).join('');
const tint = h => 'linear-gradient(180deg,rgba(' + rgb(h) + ',.32),rgba(' + rgb(h) + ',.16)),linear-gradient(180deg,rgba(255,255,255,.66),rgba(255,255,255,.38))';
// 找「选择器里含 sel 这一项」的全部规则块
function rules(css, sel) {
  const out = []; const re = /(^|\n)([^{}\n]*)\{([^}]*)\}/g; let m;
  while ((m = re.exec(css))) if (m[2].split(',').some(x => x.trim() === sel)) out.push(m[3]);
  return out;
}
function svgOf(block) {
  const m = /url\("data:image\/svg\+xml;base64,([^"]+)"\)/.exec(block);
  if (m) return Buffer.from(m[1], 'base64').toString();
  const u = /url\("data:image\/svg\+xml,([^"]+)"\)/.exec(block);
  return u ? decodeURIComponent(u[1]) : '';
}
const stroke = s => { const m = /stroke='(#[0-9A-Fa-f]{6})'/.exec(s); return m ? m[1].toUpperCase() : ''; };
const width = s => { const m = /stroke-width='([0-9.]+)'/.exec(s); return m ? m[1] : ''; };
function glyph(css, sel, key, opt) {
  const rs = rules(css, sel); const c = F[key]; const lab = sel + ' → ' + key + ' ' + c;
  const b = rs.find(x => /background-image/.test(x) && !/lite/.test(sel));
  if (!b) { ok(false, lab + '：没找到规则'); return; }
  const s = svgOf(b);
  ok(stroke(s) === c.toUpperCase() && width(s) === '1.8', lab + '：线色＝色值、线宽 1.8');
  if (!opt || !opt.bare) ok(b.includes(tint(c)), lab + '：淡染 ×32%/×16% 预算 rgba 叠白玻璃');
}
function liteRule(css, sel, key, base) {
  const c = F[key]; const rs = rules(css, sel);
  if (!base) {   // 全局 v7（app.wxss）照旧：lite 自带图标层
    const b = rs.find(x => /background-image/.test(x));
    if (!b) { ok(false, sel + ' lite：没找到规则'); return; }
    ok(stroke(svgOf(b)) === c.toUpperCase() && b.includes('background-color:' + lite(c)) && b.includes('rgba(' + rgb(c) + ',.38)') && !/linear-gradient/.test(b), sel + ' lite：' + lite(c) + ' 实底、边 38%、图标仍彩色、无渐变层');
    return;
  }
  // 问594（11-06）：我的页 lite 不再重复内嵌 SVG（主包体积闸），沿用 base 规则的图标层、两渐变层尺寸置 0 0。只换写法，判据不变：
  //   线色仍从 base 规则 SVG 解码核；base 须是「图标层在前＋两层渐变」；lite 须只有一条、钉死尺寸 36rpx,0 0,0 0、实底、边 38%，不得另写 background-image／渐变。
  const b0 = rules(css, base).find(x => /background-image/.test(x)) || '';
  const order = /background-image:url\("data:image\/svg\+xml[^"]+"\),linear-gradient\([^;]*\),linear-gradient\([^;]*\);/.test(b0);
  const lb = rs.length === 1 ? rs[0] : '';
  ok(rs.length === 1 && order && stroke(svgOf(b0)) === c.toUpperCase() && lb === 'background-size:36rpx 36rpx,0 0,0 0;background-color:' + lite(c) + ';border-color:rgba(' + rgb(c) + ',.38)' && !/background-image|linear-gradient/.test(lb), sel + ' lite：' + lite(c) + ' 实底、边 38%、图标仍彩色（沿用 ' + base + ' 图标层）、渐变层置 0');
}

console.log('\n【d1850】图标彩色各落点');
const unfix = c => c;   // 问1293-03：旧 --bug 开关（退回 .menucard 选择器）随①②③重钉作废，反证改为文末自测
// 反证 --bug2（问594）：我的页 lite 渐变层不置 0、底色写错 → ③ 段必红
const unfix2 = c => c;   // 同上：旧 --bug2 作废
const app = rd('app.wxss'), mine = unfix2(rd('pages/mine/index.wxss')), add = unfix(rd('pages/add/index.wxss')), addt = unfix(rd('pages/add-tool/index.wxss')), list = rd('pages/list/index.wxss'), ai = rd('pages/aiask/index.wxss');

// 问1293-03（11-22）：①②③ 三段原钉的是问807／问815 之前的“各页内嵌彩色线稿＋淡染渐变＋lite 实底”规格，已被问807（全站线稿一份定义在 styles/icons.wxss，线宽 1.5 墨色 #1F1E1D）
//   与问815（我的页业务工具改彩色染色玻璃、线稿走 --ic 遮罩；用户 11-08「行」，d6310 问828 用户批准「改检查、上彩色」）取代。依据数：线宽 1.5、墨色 #1F1E1D、--c 共 15 格逐个钉色、
//   底块 rgba(var(--c),.16)、描边 --white-a11、遮罩 36rpx；入库页／工具页 6 类图标 0 条彩色规则。照最终定稿重钉，且只更严：新增“其他页零彩色规则”“icons.wxss 6 类 --ic 墨色线稿齐”“mine 页 15 格色值逐个对”。
//   反证：chk() 是纯函数，自测里把定稿改回旧写法或多／少／错一处，都必须变红（见文末 ⑥）。
const icons = rd('styles/icons.wxss');
const MWANT = { gprice: '210,122,84', gquote: '210,122,84', gappr: '194,139,58', gsettle: '143,138,60', gbill: '197,98,126', gclimit: '181,88,143', gsfc: '63,127,191', gbinder: '63,127,191', grpt: '63,127,191', grep: '63,127,191', grecap: '138,116,176', gext: '168,118,74', gmine: '90,158,122', gmore: '110,140,160', gnotice: '214,160,58' };
const V7N = ['gplan', 'gnew', 'gimp', 'gpool', 'gwait', 'gexp'];
// 返回失败项文字数组；srcs = { app, add, addt, mine, icons }
function chk(s) {
  const f = [];
  const must = (c, m) => { if (!c) f.push(m); };
  // ① 全局 v7 圆钮（app.wxss）：问807 后是无底无描边的裸线稿钮，线稿由 icons.wxss 供给
  must(/\.page\.v7 \.mic\{[^}]*background-color:transparent;border:0;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none/.test(s.app), '① .page.v7 .mic 须透明、无描边、无阴影、无模糊');
  must(!/\.mic\.g(?!ai\b)\w+/.test(s.app), '① app.wxss 不许有彩色 .mic.gxxx 规则（问828(c)）');
  must(/\.page\.v7\.lite \.mic\{box-shadow:none;[^}]*backdrop-filter:none/.test(s.app), '① lite 无阴影无模糊');
  must(/\.page\.v7 \.hero2 \.mrow\.big \.mic\{[^}]*--isz:42rpx/.test(s.app) && !/\.page\.v7 \.hero2 \.mrow\.big \.mic\{[^}]*background-size/.test(s.app), '① 大钮只改图标尺寸变量');
  // ② 入库页／工具页：6 类图标全墨色线稿，页内零彩色规则，圆钮无描边无阴影
  [['add', s.add], ['add-tool', s.addt]].forEach(a => {
    V7N.forEach(g => must(!new RegExp('\\.mic\\.' + g + '\\b').test(a[1]), '② ' + a[0] + ' 页不许有 .mic.' + g + ' 规则（线稿只在 icons.wxss，墨色）'));
    must(!/--c:\d/.test(a[1]), '② ' + a[0] + ' 页无 --c 色值');
    must(/\.page\.v7\.v7 \.mic,\.page\.v7\.v7 \.hero2 \.mrow\.big \.mic\{ border:0; box-shadow:none; -webkit-backdrop-filter:none; backdrop-filter:none; filter:none; \}/.test(a[1]), '② ' + a[0] + ' 页圆钮无描边无阴影无滤镜');
  });
  V7N.forEach(g => {
    const r = (s.icons.match(new RegExp('\\.mic\\.' + g + '\\{--ic:url\\("data:image/svg\\+xml,[^"]+"\\)')) || [''])[0].replace(/%3C/g, '<').replace(/%3E/g, '>').replace(/%23/g, '#');
    must(/stroke='#1F1E1D'/.test(r) && /stroke-width='1\.5'/.test(r) && /stroke-linecap='round'/.test(r) && /fill='none'/.test(r), '② icons.wxss .mic.' + g + ' 须墨色 #1F1E1D、线宽 1.5、圆头、不填充');
  });
  must(/\.mic\.gimp,\.mic\.gwait,\.mic\.gpool,\.mic\.gnew,\.mic\.gexp,\.mic\.gplan[^{]*\{background-image:var\(--ic\)/.test(s.icons), '② icons.wxss 6 类由 background-image:var(--ic) 出图');
  // ③ 我的页：15 格 --c 逐个钉死；染色玻璃底；--ic 遮罩线稿；描边；去光泽；lite 无阴影无模糊；无 setcard 残留
  const got = {};
  (s.mine.match(/(?:\.tgi \.mic\.g\w+,?)+\{--c:\d+,\d+,\d+\}/g) || []).forEach(r => { const col = r.match(/--c:([\d,]+)/)[1]; (r.match(/\.mic\.(g\w+)/g) || []).forEach(x => { got[x.slice(5)] = col; }); });
  const diff = Object.keys(MWANT).filter(k => got[k] !== MWANT[k]).concat(Object.keys(got).filter(k => !(k in MWANT)));
  must(diff.length === 0, '③ mine --c 与问815 定稿 15 格不一致：' + diff.join(','));
  must(/\.tgi \.mic:not\(\.gai\)\{border:1rpx solid var\(--white-a11\);background-color:rgba\(var\(--c\),\.16\);background-image:none;/.test(s.mine), '③ 底块 rgba(var(--c),.16)＋描边 --white-a11＋不叠墨色线稿');
  must(/\.tgi \.mic:not\(\.gai\)::before\{[^}]*background:rgb\(var\(--c\)\);-webkit-mask:var\(--ic\) center\/36rpx 36rpx no-repeat;mask:var\(--ic\) center\/36rpx 36rpx no-repeat\}/.test(s.mine), '③ 线稿 ::before 同色遮罩 36rpx');
  must(/\.lite \.tgi \.mic:not\(\.gai\),\.lite \.uscard \.mic\{box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none\}/.test(s.mine), '③ lite 无阴影无模糊');
  must(s.mine.indexOf('setcard') < 0, '③ 无 setcard 残留');
  return f;
}
const SRC = { app, add, addt, mine, icons };
const real = chk(SRC);
real.forEach(m => ok(false, m));
ok(real.length === 0, '问815／问807 定稿：入库页／工具页墨色线稿零彩色规则 ＋ icons.wxss 6 类墨色 1.5 ＋ 我的页 15 格 --c／染色玻璃／遮罩／lite 全对（chk 0 项失败）');
// 反证：定稿被改回旧写法／多少错一处，chk 必须有红
const mut = (k, a, b) => { const t = Object.assign({}, SRC); if (t[k].indexOf(a) < 0) { ok(false, '反证锚点未命中：' + a.slice(0, 40)); return; } t[k] = t[k].split(a).join(b); ok(chk(t).length > 0, '反证：' + k + ' 改回旧写法／改一处 → chk 变红（' + a.slice(0, 28) + '…）'); };
mut('mine', '.tgi .mic.gmore{--c:110,140,160}', '.tgi .mic.gmore{--c:111,140,160}');
mut('mine', 'background-color:rgba(var(--c),.16);background-image:none;', 'background-color:rgba(var(--c),1);background-image:none;');
mut('mine', '-webkit-mask:var(--ic) center/36rpx 36rpx no-repeat;mask:var(--ic) center/36rpx 36rpx no-repeat}', '}');
mut('mine', '.lite .tgi .mic:not(.gai),.lite .uscard .mic{box-shadow:none;', '.lite .tgi .mic:not(.gai),.lite .uscard .mic{');
mut('add', '.page.v7.v7 .mic,.page.v7.v7 .hero2 .mrow.big .mic{ border:0;', '.page.v7.v7 .mic.gplan{background-image:linear-gradient(rgba(1,2,3,.3),rgba(1,2,3,.2))}\n.page.v7.v7 .mic,.page.v7.v7 .hero2 .mrow.big .mic{ border:0;');
mut('addt', '.page.v7.v7 .mic,.page.v7.v7 .hero2 .mrow.big .mic{ border:0;', '.mic.gexp{--c:1,2,3}\n.page.v7.v7 .mic,.page.v7.v7 .hero2 .mrow.big .mic{ border:0;');
mut('app', '.page.v7.lite .mic{box-shadow:none;', '.page.v7 .mic.gplan{color:red}\n.page.v7.lite .mic{box-shadow:none;');
mut('icons', "stroke='%231F1E1D'", "stroke='%236B63C9'");

ok(!/color-mix/.test(app + mine + ai + add + addt + list), '五个文件里没有 color-mix');


ok(!/#(34C759|FF9500|FF2D55|007AFF|AF52DE|5856D6|00C7BE|A2845E|3A3A3C|30B0C7|FFCC00|8E8E93|FF3B30)\b/i.test(mine.replace(/\/\*[\s\S]*?\*\//g, '')), '我的页 10-11 的 iOS 系统色实色块已全撤');
ok(/\.tgi \.mic:not\(\.gai\)::after[^{]*\{display:none\}/.test(mine), '去掉光泽层 ::after（只剩规格里的玻璃参数）');
ok(!/\.mic\.gai\{[^}]*linear-gradient\([^}]*rgba\(62,111,216/.test(mine) && /\.tgi \.mic\.gai\{[^}]*background-color:transparent/.test(mine), '智能体头像 .gai 原样（透明、不进玻璃淡染）');
const stockInv = fs.readFileSync(path.join(MP, 'pages/stock/index.wxss'), 'utf8');
ok(stroke(svgOf((stockInv.match(/\.gicon\.ginv\{[^}]*\}/) || [''])[0])) !== F.F15.toUpperCase(), 'stock .gicon.ginv（库存，看板冻结）不是 mine .ginv 的色（F15）');

console.log('\n④ #10 流水页标签小图标（裸图标，不加玻璃）');
const d1 = (list.match(/\.dicon\.yuan\{[^}]*\}/) || [''])[0], d2 = (list.match(/\.dicon\.inv\{[^}]*\}/) || [''])[0];
ok(stroke(svgOf(d1)) === F.F10.toUpperCase() && width(svgOf(d1)) === '1.8', '.dicon.yuan → F10 ' + F.F10);
ok(stroke(svgOf(d2)) === F.F04.toUpperCase() && width(svgOf(d2)) === '1.8', '.dicon.inv → F04 ' + F.F04);

console.log('\n⑤ #1 #2 AI 页');
const QK = { stock: 'F02', arrivals: 'F02', myPlans: 'F01', wxTasks: 'F01', mySales: 'F04', week: 'F12', month: 'F12', price: 'F09' };
// 问173（10-29 用户「全是卡片，太多了」，Fable 裁「快捷钮去方块底，线性图标 48＋字 24」）：快捷钮图标去淡染玻璃底，只剩扁平线性图标；
//   线色＝色值、线宽 1.8 照旧查，淡染／lite 实底两条换成「无渐变层、无底色」（比原先多查 background-color）
function flatQi(css, sel, key, isLite) {
  const c = F[key]; const rs = rules(css, sel); const b = rs.find(x => /background-image/.test(x));
  if (!b) { ok(false, sel + '：没找到规则'); return; }
  ok(stroke(svgOf(b)) === c.toUpperCase() && width(svgOf(b)) === '1.8', sel + ' → ' + key + ' ' + c + (isLite ? ' lite' : '') + '：线色＝色值、线宽 1.8');
  const bare = b.replace(/base64,[^"]+/g, '');
  ok(!/linear-gradient|rgba\(|background-color|box-shadow|backdrop-filter/.test(bare), sel + (isLite ? ' lite' : '') + '：扁平线性图标，无渐变层、无底色、无阴影（问173）');
}
// 问207 用户 10-31 令：四个图标快捷钮作废，快捷钮样式与节点整体删除；原「线色／无底／tapQuick＋.qi」断言改成「不存在」（只更严，不放宽）
ok(!/\.quick\b|\.qk-(stock|arrivals|myPlans|wxTasks|mySales|week|month|price)\b/.test(ai.replace(/\/\*[\s\S]*?\*\//g, '')), '问207 无图标快捷钮：wxss 无 .quick／.qk-* 图标规则');
const aw = rd('pages/aiask/index.wxml');
ok(!/class="quick"|class="qp qk-|<view class="qi">/.test(aw) && !/cic-\{\{/.test(aw), '问207 无图标快捷钮：wxml 无 .quick／.qk-／.qi／cic- 节点');
// 问168（10-29 用户「像 Claude 一样…给用户选择，点下一步」「开工」）：答案里的建议胶囊 .qp（s.label）已换 pick-list 选项行（.pk-r，无图标无底）；
//   这里改查：旧 s.label 胶囊不再出现、整页只剩 imp 一个裸 .qp（问207：快捷钮已无）、建议走 pick-list
ok((aw.match(/class="qp"/g) || []).length === 0 && !/wx:for-item="s"[^>]*bindtap="tapQuick">\{\{s\.label\}\}<\/view>/.test(aw) && /<pick-list wx:if="\{\{item\.done && item\.pk && item\.kind !== 'stepcard'\}\}"[^>]*bindpick="tapPick"/.test(aw) && (aw.match(/class="qp qk-/g) || []).length === 0, '答案里的建议胶囊 .qp（s.label）已换 pick-list、没加图标');
ok(/\.gst\{color:#3E6FD8\}/.test(ai) && /\.gico\{background:linear-gradient\(180deg,rgba\(62,111,216,\.32\)/.test(ai), '#2 欢迎 ✦：AI 蓝 #3E6FD8 线＋同色淡染玻璃');
ok(/\.page\.v8\.lite \.gico\{background:#D8E2F7/.test(ai) && lite('#3E6FD8') === '#D8E2F7', '#2 lite：#D8E2F7 实底');
// 2026-10-17 收窄：a79504b3（N10-A）、452daf04（N14b）在 aiask 加的 .fwp、.qcn 字色和 lite .bt2 底色是文字与按钮色，不是图标线色；
//   aiask 只查图标规则行（.qi、.gico、.gst），其余落点照旧整份查
const aiIcon = ai.split('\n').filter(l => /\.(qi|gico|gst)\b/.test(l)).join('\n');
ok(!/color-mix/.test(ai) && !/#6E655A|#43464A/i.test(aiIcon + add + addt + app.split('\n').filter(l => /\.mic\.g(imp|plan|exp|pool|wait)/.test(l)).join('\n').replace(/base64,[^"]+/g, '')), '线色里没有旧的 #6E655A/#43464A 灰（url 内已逐个解码核过）');

console.log('\n' + (bad ? '❌ 失败 ' + bad : '✅ 全部通过'));
process.exit(bad ? 1 : 0);
