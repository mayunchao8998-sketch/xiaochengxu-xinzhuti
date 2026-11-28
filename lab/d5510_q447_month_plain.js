// 问447 方案一：看板「N 月进出」三数直接落在页面底上（三列等分、列内居中——问549 用户「不居中」后由左对齐改回居中，问583 重钉；原为列内左对齐；标签灰在上、数字墨色、车数小字在下；二轮修1102 项5 照 问447-整屏.png 由居中改左对齐），
// 不做卡／底色／分隔线／玻璃带／流光，旧深色翻牌和三色小球去掉；.lite 同样无卡；间距 24／56 走 8 的倍数。
// 判据 chk(wxml, wxss) 先对真树必须全过，再对各种「改坏」变体逐个必须红（反证）。
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'miniprogram', 'pages', 'stock');
const WXML = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf-8');
const WXSS = fs.readFileSync(path.join(dir, 'index.wxss'), 'utf-8');
const rule = (css, sel) => { css = css.replace(/\/\*[\s\S]*?\*\//g, ''); const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m; while ((m = re.exec(css))) { if (m[1].split(',').map(x => x.trim()).includes(sel)) out.push(m[2]); } return out.join(';'); };
function chk(wxml, wxss) {
  const bad = [];
  const a = wxml.indexOf('月进出'), b = wxml.indexOf('class="ust');
  const blk = a >= 0 && b > a ? wxml.slice(a, b) : '';
  if (!blk) return ['找不到月进出块'];
  if (/fflap|fhalf|ffold|fdrop|mflip|mdot|mflap/.test(blk)) bad.push('块内还有旧深色翻牌／小球');
  if (/class="mm( |")/.test(blk) === false) bad.push('缺 .mm 容器');
  const cols = blk.match(/<view class="mc">/g) || [];
  if (cols.length !== 3) bad.push('不是三列');
  const lab = ['入库（吨）', '出库（吨）', '直发（吨）'];
  const cs = blk.split('<view class="mc">').slice(1);
  lab.forEach((t, i) => { const c = cs[i] || ''; const ip = c.indexOf('class="ml">' + t), nn = c.indexOf('class="mn">'), sc = c.indexOf('class="ms">'); if (!(ip >= 0 && nn > ip && sc > nn)) bad.push('第 ' + (i + 1) + ' 列须为 标签在上、数字居中、车数在下'); });
  if (!/\{\{mIn\.w\}\}/.test(blk) || !/\{\{mOut\.w\}\}/.test(blk) || !/\{\{mDirect\.w\}\}/.test(blk)) bad.push('数据 mIn/mOut/mDirect.w 丢');
  if (!/\{\{mIn\.cars\}\} 车/.test(blk) || !/\{\{mOut\.cars\}\} 车/.test(blk) || !/\{\{mDirect\.cars\}\} 车/.test(blk)) bad.push('车数丢');
  if (!/b4\.lite \? 'lite'/.test(blk)) bad.push('.lite 类丢');
  const mm = rule(wxss, '.mm'), mc = rule(wxss, '.mm .mc'), ml = rule(wxss, '.mm .ml'), mn = rule(wxss, '.mm .mn'), ms = rule(wxss, '.mm .ms'), lt = wxss.match(/\.mm\.lite[^{]*\{[^}]*\}/g);
  const all = mm + mc + ml + mn + ms + rule(wxss, '.mm.sm .mn') + rule(wxss, '.mm.xs .mn');
  if (!/display:\s*flex/.test(mm)) bad.push('.mm 须 flex');
  // 问583：问549（11-04 用户原话「不居中」，adaeb4d29 改居中、d5922 钉）取代问447 二轮修1102 项5 的左对齐；判据同样严：三列等分＋列内居中，且块内任何一层不许再出 left/right
  if (!/flex:\s*1\b/.test(mc) || !/text-align:\s*center/.test(mc)) bad.push('三列须等分且列内居中（问549）');
  if (!/text-align:\s*center/.test(mc) || /text-align:\s*(left|right)/.test(all)) bad.push('列内须居中（问549）');
  if (!/font-size:\s*24rpx/.test(ml) || !/font-size:\s*22rpx/.test(ms)) bad.push('标签 24rpx、车数 22rpx（照定稿）');
  if (!/color:\s*var\(--gray\)/.test(ml)) bad.push('标签须灰');
  if (!/color:\s*var\(--numink\)/.test(mn) || !/font-weight:\s*600/.test(mn)) bad.push('数字须墨色粗');
  if (/background|box-shadow|border|backdrop-filter|filter|animation|gradient/.test(all) || lt) bad.push('不许底色／卡／线／阴影／玻璃／流光');
  const sm = rule(wxss, '.mm.sm .mn'), xs = rule(wxss, '.mm.xs .mn');
  if (!/font-size:\s*56rpx/.test(mn) || !/font-size:\s*48rpx/.test(sm) || !/font-size:\s*40rpx/.test(xs)) bad.push('数字字号三档 56／48／40');
  if (!/\.length > 7/.test(blk) || !/\.length > 6/.test(blk)) bad.push('字号档位判断丢');
  if (!/margin-bottom:\s*56rpx/.test(mm)) bad.push('数字到未结算条须 56rpx');
  if (!/\.glabel\.mmg\s*\{[^}]*padding-bottom:\s*24rpx/.test(wxss)) bad.push('标题到数字须 24rpx');
  if (!/\{{mMon}\} 月进出<text class="mcapy">\{\{mYear\}\} 年<\/text>/.test(wxml)) bad.push('标题丢');
  // 8 的倍数
  for (const m of all.matchAll(/(-?\d+)rpx/g)) { const n = +m[1]; if (n % 8 && !/font-size|line-height/.test(all.slice(Math.max(0, m.index - 20), m.index))) bad.push('rpx 非 8 倍数 ' + m[0]); }
  if (/(^|[^\w-])(#[0-9a-fA-F]{3,8}|rgba?\()/.test(all)) bad.push('字面颜色须用 var(--…)');
  // 旧样式不许残留
  if (/\.mflap|\.mdot|@keyframes lampglow|\.mrow\{|\.mcell\{|\.mk\{/.test(wxss)) bad.push('旧翻牌／小球样式残留');
  return bad;
}
let fail = 0; const t = (n, c) => { if (!c) { fail++; console.log('❌ ' + n); } else console.log('✓ ' + n); };
const real = chk(WXML, WXSS); t('真树全过' + (real.length ? '：' + real.join('；') : ''), real.length === 0);
const R = (s, a, b) => s.replace(a, b);
const muts = [
  ['回到深色翻牌', () => [R(WXML, '<view class="mc"><view class="ml">入库', '<view class="mc"><view class="fflap"></view><view class="ml">入库'), WXSS]],
  ['加三色小球', () => [R(WXML, '<view class="mc">', '<view class="mc"><view class="mdot in"></view>'), WXSS]],
  ['加底色', () => [WXML, R(WXSS, '.mm{ display:flex;', '.mm{ background:#fff; display:flex;')]],
  ['加卡片阴影', () => [WXML, R(WXSS, '.mm{ display:flex;', '.mm{ box-shadow:0 0 0 1rpx #000; display:flex;')]],
  ['加分隔线', () => [WXML, R(WXSS, '.mm .mc{ flex:1;', '.mm .mc{ border-right:1rpx solid #ccc; flex:1;')]],
  ['加玻璃模糊', () => [WXML, R(WXSS, '.mm{ display:flex;', '.mm{ backdrop-filter:blur(14px); display:flex;')]],
  ['加流光动画', () => [WXML, R(WXSS, '.mm{ display:flex;', '.mm{ animation:x 1s; display:flex;')]],
  // 问583：随问549 反证改为「改回左对齐」「数字单独左对齐／右对齐」
  ['改回左对齐', () => [WXML, R(WXSS, 'text-align:center; }\n.mm .ml', 'text-align:left; }\n.mm .ml')]],
  ['数字单独左对齐', () => [WXML, R(WXSS, '.mm .mn{ margin-top:8rpx;', '.mm .mn{ text-align:left; margin-top:8rpx;')]],
  ['车数单独右对齐', () => [WXML, R(WXSS, '.mm .ms{ margin-top:8rpx;', '.mm .ms{ text-align:right; margin-top:8rpx;')]],
  ['车数字号回 24', () => [WXML, R(WXSS, '.mm .ms{ margin-top:8rpx; font-size:22rpx;', '.mm .ms{ margin-top:8rpx; font-size:24rpx;')]],
  ['数字字重降 500', () => [WXML, R(WXSS, 'line-height:64rpx; font-weight:600;', 'line-height:64rpx; font-weight:500;')]],
  ['标签不在上（数字在前）', () => [R(WXML, '<view class="ml">入库（吨）</view><view class="mn">{{mIn.w}}</view>', '<view class="mn">{{mIn.w}}</view><view class="ml">入库（吨）</view>'), WXSS]],
  ['标签不灰', () => [WXML, R(WXSS, '.mm .ml{ font-size:24rpx; line-height:32rpx; color:var(--gray);', '.mm .ml{ font-size:24rpx; line-height:32rpx; color:var(--out);')]],
  ['数字不墨色', () => [WXML, R(WXSS, 'color:var(--numink); white-space:nowrap; font-variant', 'color:var(--in); white-space:nowrap; font-variant')]],
  ['丢字号分档', () => [WXML.split('.length > 7').join('.length > 9'), WXSS]],
  ['间距 56 改 40', () => [WXML, R(WXSS, 'margin-bottom:56rpx', 'margin-bottom:40rpx')]],
  ['标题间距 24 改 16', () => [WXML, R(WXSS, '.glabel.mmg{ padding-bottom:24rpx; }', '.glabel.mmg{ padding-bottom:16rpx; }')]],
  ['.lite 加底色', () => [WXML, WXSS + '\n.mm.lite{ background:rgba(234,242,242,.86); }']],
  ['丢车数', () => [R(WXML, '{{mIn.cars}} 车', ''), WXSS]],
  ['丢数据', () => [R(WXML, '{{mDirect.w}}', '0'), WXSS]],
  ['丢 .lite 类', () => [R(WXML, "{{b4.lite ? 'lite' : ''}}\" wx:if=\"{{!isSalesV}}\">\n    <view class=\"mc\">", "\" wx:if=\"{{!isSalesV}}\">\n    <view class=\"mc\">"), WXSS]],
  ['丢标题', () => [R(WXML, '{{mYear}} 年', ''), WXSS]],
  ['数字字面色', () => [WXML, R(WXSS, 'color:var(--numink); white-space', 'color:#2A251C; white-space')]],
  ['非 8 倍数间距', () => [WXML, R(WXSS, 'margin-bottom:56rpx', 'margin-bottom:50rpx')]],
];
for (const [n, f] of muts) { const [w, s] = f(); t('反证红：' + n, (w !== WXML || s !== WXSS) && chk(w, s).length > 0); }
console.log(fail ? '❌ d5510 失败 ' + fail : '✓ d5510 通过');
process.exit(fail ? 1 : 0);
