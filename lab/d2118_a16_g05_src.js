// d2118 · A16：周报 G05 标题行右端补「出处 ›」，点开出封存快照时刻
// 2026-11-05 问583：问566（858a79c04）用户令去掉出处线，本演练反向重钉为「出处已去、快照时刻常显」
const run = require('./_a7lib');
run('d2118 G05 出处', (rd, ok) => {
  const x = rd('pages/report/index.wxml');
  const bh = (x.match(/<view class="bh"><text>亏损风险规格　按最该处理排<\/text>.*?<\/view>/) || [''])[0];
  // 2026-11-05 问583：A16 原钉「标题行补出处 ›、点开出封存快照」与问566 用户口径冲突，照口径反向重钉。
  //   口径出处：台账问566（11-04）用户原话「红色圈住的，不要」（红圈＝AI 卡底部「出处 › …」行，同页亏损风险规格标题行、卖还是压半屏的「出处 ›」一并去），落地提交 858a79c04。
  //   判据同样严：标题行恰好是「标题＋期间角标 rkPer（问1093-09：角标随期间，不再写死上周）」两段、不得再有出处／srcToggle；封存快照的展开块不得回来；快照时刻 rk.asOf 仍须常显（不靠点开）。
  ok(!!bh && !/出处|srcToggle|lnote/.test(bh) && /^<view class="bh"><text>亏损风险规格　按最该处理排<\/text><text class="ch gy">\{\{rkPer\}\}<\/text><\/view>$/.test(bh), 'A16 标题行不再有「出处 ›」（问566 用户令去掉）');
  ok(!/srcOpen === 'rksec'/.test(x) && !/封存周报快照/.test(x.replace(/<!--[\s\S]*?-->/g, '')) && /<view class="stamps" id="rksec"><text class="stp">\{\{rk\.asOf\}\}<\/text><\/view>/.test(x), 'A16 封存快照点开块已去，快照时刻常显');
}, [
  { name: 'A16 放回出处', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace('{{rkPer}}</text></view>\n      <view class="stamps" id="rksec">', '{{rkPer}}</text><text class="lnote" data-k="rksec" bindtap="srcToggle">出处 ›</text></view>\n      <view class="stamps" id="rksec">') : t },
  { name: 'A16 放回封存快照展开块', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace('<view class="stamps" id="rksec"><text class="stp">{{rk.asOf}}</text></view>', '<view class="stamps" id="rksec"><text class="stp">{{rk.asOf}}</text></view><view class="rkh" wx:if="{{srcOpen === \'rksec\'}}"><text class="lk">封存周报快照</text></view>') : t },
]);
