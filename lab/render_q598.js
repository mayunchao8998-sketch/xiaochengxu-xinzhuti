// -*- coding: utf-8 -*-
// 问598：运维进「入库」入口态 375 设备宽出图（一屏 812 高），改前（旧条件只看 showForm：提交条压在入口格和「本月出货」卡上）与改后（formSeen 假：不亮）。
// 页面数据取运维 onShow 跑出来的真 data（只补本月出货卡三个数）；改前帧只把 formSeen 置真，等同旧条件 {{showForm}}。走 render_safe 自检，改前帧如实报出不拦。
// 用法：node lab/render_q598.js 输出目录；同名文件已存在就不覆盖。
const path = require('path'), fs = require('fs');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const { mkPage } = require('./mpload');
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const OUT = process.argv[2];
if (!OUT) { console.error('用法：node lab/render_q598.js 输出目录'); process.exit(2); }
const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, (_, n) => n + 'px') + '"');
const oneScreen = h => h + '<style>html,body{height:1624px;overflow:hidden}*,*::before,*::after{animation:none!important;transition:none!important}</style>';
(async () => {
  wx._store = { user_role: 'admin' };
  const p = mkPage('pages/add/index.js', { call: async () => ({}) });
  p.getTabBar = () => null; p.createIntersectionObserver = undefined;
  p.onLoad && p.onLoad({}); p.onShow();
  await new Promise(r => setImmediate(r)); await new Promise(r => setImmediate(r));
  const d0 = Object.assign({}, p.data, { bootErr: false, bootLoading: false, heroTons: '128.460', heroCars: 12, heroClients: 5 });   // 桩取数为空会落到「加载失败」，按真机拉回来的样子补本月出货卡三个数
  try { p.onUnload(); } catch (e) {}
  if (!(d0.showForm && d0.isSalesView)) throw new Error('运维入口态没复现（showForm ' + d0.showForm + '，isSalesView ' + d0.isSalesView + '）');
  fs.mkdirSync(OUT, { recursive: true });
  const b = await RS.open();
  try {
    for (const [name, seen, allowBad] of [['改前-运维入口态-提交条压卡', true, true], ['改后-运维入口态-不亮', false, false]]) {
      const png = path.join(OUT, name + '-375.png');
      if (fs.existsSync(png)) throw new Error('已有同名图，不覆盖：' + png);
      const r = await RS.shot(b, oneScreen(px(pageHtml('pages/add-tool/index', Object.assign({}, d0, { formSeen: seen }), true))), { w: 750, png, tag: name, allowBad });
      console.log(name + '：相交 ' + r.chk.ovlN + '、undefined ' + r.chk.badN + '、占位 ' + r.chk.phN + '、被盖 ' + r.chk.hideN + ' → ' + r.png);
    }
  } finally { await b.close(); }
  process.exit(0);
})().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
