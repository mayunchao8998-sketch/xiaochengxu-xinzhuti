// -*- coding: utf-8 -*-
// d725 · 欢迎页印章 A 案（10-04 设计 7ec3833，27-welcome）：问437 浅色页底＋印章原图＋SHANJIN GUOMAO＋玻璃判定条；大白塔撤；.lite 降级
// 变异：MUT=1..5 用 readFileSync 钩子改源码，本演练必须变红（末尾自己 spawn 五次核）。
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const root = path.join(__dirname, '..', 'miniprogram', 'pages', 'welcome');
const MUTS = {
  1: [/index\.wxml$/, '<image class="seal-img" src="/images/seal-logo.png" mode="widthFix" />', '<view class="spta"></view>'],      // 印章换回塔
  2: [/index\.wxss$/, '.seal-img{ width:292rpx;', '.seal-img{ width:520rpx;'],                                                    // 印章放大超原图宽（192px＝384rpx）
  3: [/index\.js$/, "this.setData({ lite: require('../../utils/lite.js').lite() });", ''],                                      // 降级态不设
  4: [/index\.wxss$/, 'background:var(--bg);', 'background:#0D0C0B;'],   // 换回深黑底
  5: [/index\.wxml$/, 'SHANJIN GUOMAO', '']                                                                                        // 英文名缺
};
const MUT = process.env.MUT && MUTS[process.env.MUT];
const rd = fs.readFileSync;
if (MUT) fs.readFileSync = function (f) {
  const s = rd.apply(fs, arguments);
  if (!/welcome[\\/]index\.(wxml|wxss|js)$/.test(String(f)) || !MUT[0].test(String(f))) return s;
  const t = String(s); if (t.indexOf(MUT[1]) < 0) throw new Error('变异钩子找不到原文：' + MUT[1]);
  return t.split(MUT[1]).join(MUT[2]);
};
let bad = 0;
const ok = (c, m) => { if (!MUT || !c) console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = f => fs.readFileSync(path.join(root, f), 'utf8');
const wxml = R('index.wxml'), wxss = R('index.wxss'), js = R('index.js'), json = JSON.parse(R('index.json'));
ok(/<image class="seal-img" src="\/images\/seal-logo\.png"/.test(wxml), '一 印章用现有 seal-logo.png 原图');
ok(/SHANJIN GUOMAO/.test(wxml), '一 印章下一行 SHANJIN GUOMAO');
ok(!/spta|sptalit|spwm|data:image\/svg/.test(wxml + wxss), '一 大白塔／描线字／光爬塔整套已撤');
const w = +(wxss.match(/\.seal-img\{\s*width:(\d+)rpx/) || [])[1];
ok(w > 0 && w <= 384, '二 印章显示宽 ' + w + 'rpx ≤ 原图宽 192px＝384rpx（不放大）');
ok(/\.wrap\{[^}]*background:var\(--bg\);/.test(wxss) && !/\.wrap\{[^}]*(#0D0C0B|radial-gradient)/.test(wxss) && !/spglow|spbr/.test(wxss + wxml), '三 浅色页底（--bg，同看板页底），暖光晕已删');
ok(/\.verdict, \.neterr\{[^}]*backdrop|\.verdict, \.neterr\{[^}]*rgba\(255,255,255,\.62\)/.test(wxss), '三 判定条与网络失败条同一块玻璃');
ok(/\.lite\{ background:var\(--bg\); \}/.test(wxss) && /\.lite \.verdict, \.lite \.neterr\{[^}]*background:rgba\(250,248,244,\.96\)[^}]*box-shadow:none/.test(wxss), '四 .lite：浅色实底、玻璃改实色、无阴影');
ok(/\.seal-en\{[^}]*color:var\(--gray\)/.test(wxss) && /\.vmsg, \.neterr-t\{[^}]*color:var\(--ink\)/.test(wxss) && !/--white-a|--ondark/.test(wxss), '三 浅底上字色：英文字／提示灰、判定字近黑，不留白字');
ok(/lite \? 'lite' : ''/.test(wxml) && /lite: require\('\.\.\/\.\.\/utils\/lite\.js'\)\.lite\(\)/.test(js), '四 低端机走 .lite（10-10 随 Pb 路 P082/P084 lite 统一来源 utils/lite.js，提交 b12411a3）');
ok(json.navigationBarTextStyle === 'black' && json.navigationStyle === 'custom', '五 状态栏文字黑（浅底）');
ok(!/#fff\b|#FFF\b/i.test(wxss.replace(/#FFF3D6/gi, '')), '五 不用纯白 #fff');
ok(['msg', 'hint', 'diag', 'netErr', 'skip'].every(k => new RegExp(k).test(wxml + js)), '六 判定文字、诊断、整屏可点原样保留');
if (MUT) process.exit(bad ? 1 : 0);
for (const k of Object.keys(MUTS)) { const r = spawnSync('node', [__filename], { env: Object.assign({}, process.env, { MUT: k }) }); ok(r.status !== 0, '变异 ' + k + (r.status !== 0 ? ' 变红' : ' 没红（演练拦不住）')); }
console.log(bad ? '【d725】❌ 有红' : '【d725】✅ 全过');
process.exit(bad ? 1 : 0);
