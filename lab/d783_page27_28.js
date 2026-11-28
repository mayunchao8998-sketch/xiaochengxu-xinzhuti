// -*- coding: utf-8 -*-
// d783 · 27 号组（binder/register/request/reqverify/vehicle）与 28 号组（browse/agreement/planexport/pickup-tool；add-tool 外壳不动）视觉落地的静态核
// 变异：MUT=1..6 用 readFileSync 钩子改源码，本演练必须变红（末尾自己 spawn 六次核）。
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const base = path.join(__dirname, '..', 'miniprogram', 'pages');
const MUTS = {
  1: [/vehicle[\\/]index\.wxml$/, '<view class="vk">近 {{days}} 天</view>', '<view class="vsub">近 {{days}} 天</view>'],   // 数格退回文字串
  2: [/reqverify[\\/]index\.wxml$/, 'class="card grp"', 'class="card"'],                                                       // 单张玻璃组丢
  3: [/browse[\\/]index\.js$/, "this.setData({ lite: require('../../utils/lite.js').lite() });", ''],                       // 降级态不设
  4: [/agreement[\\/]index\.wxss$/, 'backdrop-filter:blur(30px) saturate(1.5);', ''],                                          // 玻璃面丢
  5: [/planexport[\\/]index\.wxss$/, 'rgba(104,112,120,.88)', 'rgba(132,108,86,.88)'],                                         // 卡头回暖棕
  6: [/binder[\\/]index\.wxml$/, 'class="hs1"', 'class="hs0"'],                                                                // 装订数格丢
  7: [/planexport[\\/]index\.wxml$/, '<view class="dbar-k">张数</view>', '<view class="dbar-k">张数</view><text>·</text>'],   // 草稿条数格里混进「·」
  8: [/utils[\\/]salebill\.js$/, "' 吨\\n' + saleAmt", "' 吨 · ' + saleAmt"],                                   // 开单确认弹窗合计与金额不分行
  9: [/planexport[\\/]index\.wxml$/, '<view class="fbtn {{salePdfBusy ? \'off\' : \'\'}}" data-f="xlsx" bindtap="doSale">', '<view class="fbtn {{salePdfBusy ? \'off\' : \'\'}}" data-f="xlsx" bindtap="doSale"><view class="fic x">XLS</view>']   // 导出胶囊图标字回来
};
const MUT = process.env.MUT && MUTS[process.env.MUT];
const rd = fs.readFileSync;
if (MUT) fs.readFileSync = function (f) {
  const s = rd.apply(fs, arguments);
  if (!MUT[0].test(String(f))) return s;
  const t = String(s); if (t.indexOf(MUT[1]) < 0) throw new Error('变异钩子找不到原文：' + MUT[1]);
  return t.split(MUT[1]).join(MUT[2]);
};
let bad = 0;
const ok = (c, m) => { if (!MUT || !c) console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = f => fs.readFileSync(path.join(base, f), 'utf8');
// planexport 现为 `let lite = board4.lite(); …android 判断…; this.setData({ lite: lite })`，其余页仍是 `lite: board4.lite()`
const LITEJS = /lite: require\('\.\.\/\.\.\/utils\/lite\.js'\)\.lite\(\)/;   // P084 Codex0003§二7：降级判定统一走 utils/lite.js（含安卓判断），不再各页 board4＋android
for (const p of ['binder', 'register', 'request', 'reqverify', 'vehicle', 'browse', 'agreement', 'planexport']) {
  ok(/lite \? 'lite' : ''/.test(R(p + '/index.wxml')) && LITEJS.test(R(p + '/index.js')) && /\.lite /.test(R(p + '/index.wxss')), p + ' 一 根节点带 lite、js 设 lite、wxss 有降级帧');
}
const bw = R('binder/index.wxml');
ok(/class="hs1"/.test(bw) && /class="hk"/.test(bw) && /class="hn /.test(bw) && /estamp/.test(bw) && /errcard/.test(bw), 'binder 二 数格（标签上数字下）＋已装订章＋红玻璃错误行');
const rq = R('request/index.wxml');
ok(/ih-t/.test(rq) && /ih-n/.test(rq) && /rqdone/.test(rq), 'request 二 货物数格头＋深玻璃完成条');
const rv = R('reqverify/index.wxml'), rvj = JSON.parse(R('reqverify/index.json'));
ok(/class="card grp[ "]/.test(rv) && /class="edot"/.test(rv) && rvj.usingComponents.emptydraw, 'reqverify 二 单张玻璃组＋红玻璃行带点＋空态插画');
const vw = R('vehicle/index.wxml'), vs = R('vehicle/index.wxss');
ok(/class="vk">近 \{\{days\}\} 天/.test(vw) && /class="tkk">计划/.test(vw) && /class="tkk">实发/.test(vw), 'vehicle 二 统计与计划／实发／差是数格，不再「·」串');
// 10-05 修件 依据：派活四「vehicle 空态块无图标→改接 emptydraw，文案不改」——「这一段你看不到」原句、条件原样，载体换成组件
ok(/inHidden\}\}" show="\{\{true\}\}" text="这一段你看不到" \/>/.test(vw) && /wx:if="\{\{error\}\}" bindtap="retry"/.test(vw) && /\.tk\{[^}]*white-space:nowrap[^}]*flex-shrink:0/.test(vs), 'vehicle 三 旧演练约束保留（无权段文案、点错误行重试、客户存货不折行）');
const bws = R('browse/index.wxss');
ok(!/color:var\(--out\)/.test(bws) && !/#A98576/.test(bws), 'browse 二 四言诗与分隔线不再赤陶红');
ok(/image class="seal"/.test(R('browse/index.wxml')) && /厂<\/text><text>边/.test(R('browse/index.wxml')), 'browse 三 印章与四言原文不动');
ok(/\.doc\{[^}]*[; ]backdrop-filter:blur/.test(R('agreement/index.wxss')) && !/FFFDF9|F8F3EA/.test(R('agreement/index.wxss')), 'agreement 二 正文面是近不透明中性玻璃，暖纸色撤');
ok(/user-select/.test(R('agreement/index.wxml')) && /sign/.test(R('agreement/index.wxml')), 'agreement 三 正文可选、落款保留');
const pw = R('planexport/index.wxss');
ok(/\.bp-hd\{[^}]*linear-gradient\(158deg,\s*rgba\(92,170,172,\.34\)/.test(pw) && !/rgba\(104,112,120,\.88\)/.test(pw) && !/rgba\(132,108,86/.test(pw), 'planexport 二 卡头青瓷染色玻璃（问385-01，深石板已撤），暖棕撤');
// 分段条已改为 todaycard 组件：seg=['提货','入库']，bind:seg 接 goSeg
ok(/<todaycard [^>]*seg="\{\{\['提货', '入库'\]\}\}"/.test(R('planexport/index.wxml')) && /bind:seg="goSeg"/.test(R('planexport/index.wxml')) && /goSeg/.test(R('planexport/index.js')), 'planexport 三 提货｜入库分段保留');
const pxm = R('planexport/index.wxml');
ok(!/开单即正式结算/.test(pxm) && !/class="fic /.test(pxm) && !/\.fic\{/.test(pw), 'planexport 五 警示句与导出胶囊图标字已删（规格）');
ok(/dbar-k">存的时间/.test(pxm) && /dbar-k">张数/.test(pxm) && !/·/.test((pxm.match(/<view class="dbar"[^\n]*/) || [''])[0]), 'planexport 五 草稿条存的时间、张数是数格');
ok(/cl-k">吨/.test(pxm) && /cl-k">行/.test(pxm), 'planexport 五 多车装载吨、行是数格');
ok(/'合计 ' \+ saleW \+ ' 吨\\n' \+ saleAmt/.test(fs.readFileSync(path.join(base, '..', 'utils', 'salebill.js'), 'utf8')), 'planexport 五 开单确认弹窗合计吨与金额各占一行');
ok(R('pickup-tool/index.wxss') === pw, 'pickup-tool 四 与 planexport 同步（pgmod）');
if (MUT) process.exit(bad ? 1 : 0);
for (const k of Object.keys(MUTS)) { const r = spawnSync('node', [__filename], { env: Object.assign({}, process.env, { MUT: k }) }); ok(r.status !== 0, '变异 ' + k + (r.status !== 0 ? ' 变红' : ' 没红（演练拦不住）')); }
console.log(bad ? '【d783】❌ 有红' : '【d783】✅ 全过');
process.exit(bad ? 1 : 0);
