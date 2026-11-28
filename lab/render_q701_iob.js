// -*- coding: utf-8 -*-
// 问701：render_q600 的后继——出入库单一组已改成分包异步组件 iob-card（p.data.iob 不存在），改用 e5c5 的 __COMPOV 把组件内部状态塞进去再整页出图
// 问600：集采结算页「出入库单」一组 375 设备宽整页出图三张（集采物采／运维代办集采／山晋国贸物采无此组），走 render_safe 自检。
// 页面跑真 onLoad/onShow；ioBatches 的返回照 cloudfunctions/settle 的结构造数。用法：node lab/render_q600.js 输出目录；同名已存在不覆盖。
const path = require('path'), fs = require('fs');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const { mkPage } = require('./mpload');
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const OUT = process.argv[2];
if (!OUT) { console.error('用法：node lab/render_q600.js 输出目录'); process.exit(2); }
const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, (_, n) => n + 'px') + '"');
const IO = { ok: true, total: 5, batches: [
  { id: 'b3', title: '建龙结算单 10 月下半月', ymd: '2026-11-02', no: 'JC-RK-202610B3', inT: 50.623, outT: 19.0, amountWan: 17.727, inN: 6, outN: 3 },
  { id: 'a1', title: '建龙结算单 10 月上半月', ymd: '2026-10-17', no: 'JC-RK-202610A', inT: 82.4, outT: 60.25, amountWan: 28.916, inN: 9, outN: 5 },
  { id: 'c', title: '建龙结算单 9 月下半月', ymd: '2026-10-02', no: 'JC-RK-202609B', inT: 40, outT: 40, amountWan: 14.2, inN: 4, outN: 4 },
  { id: 'd', title: '建龙结算单 9 月上半月', ymd: '2026-09-17', no: 'JC-RK-202609A', inT: 30, outT: 30, amountWan: 10.5, inN: 3, outN: 3 },
  { id: 'e', title: '建龙结算单 8 月下半月', ymd: '2026-09-02', no: 'JC-RK-202608B', inT: 20, outT: 20, amountWan: 7.1, inN: 2, outN: 2 } ] };
const f3 = n => Number(n).toFixed(3), mdOf = y => y.slice(5);
const IOBVIEW = { iob: { top: IO.batches.slice(0, 2).map(b => ({ id: b.id, title: b.title, md: mdOf(b.ymd), cells: [{ k: '入库（吨）', v: f3(b.inT) }, { k: '出库（吨）', v: f3(b.outT) }, { k: '金额（万元）', v: f3(b.amountWan) }] })), total: IO.batches.length }, unit: '集采分公司' };
const CASES = [
  ['问701-出入库单卡-1-集采物采-375', { role: 'purchase', orgUnit: '集采分公司', name: '集采物采' }, null, true],
  ['问701-出入库单卡-2-运维代办集采-375', { role: 'admin', name: '运维' }, { uid: 'u-jc', role: 'purchase', unit: '集采分公司' }, true],
  ['问701-出入库单卡-3-山晋国贸物采-375', { role: 'purchase', name: '山晋物采' }, null, false] ];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await RS.open();
  try {
    for (const [name, me, proxy, want] of CASES) {
      const png = path.join(OUT, name + '.png');
      if (fs.existsSync(png)) throw new Error('已有同名图，不覆盖：' + png);
      wx._store = { user_role: me.role };
      if (proxy) wx._store.proxy_as = proxy;
      wx.cloud.callFunction = async (o) => ({ result: o && o.data && o.data.action === 'ioBatches' ? IO : {} });
      const p = mkPage('pages/settle/index.js', { me, call: async () => ({}) });
      p.getTabBar = () => null; p.createIntersectionObserver = undefined;
      p.onLoad && p.onLoad({}); p.onShow();
      for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r));
      try { p.onUnload(); } catch (e) {}
      const has = want;   // 出入库单组由组件自取数，这里按场景直接塞组件状态
      globalThis.__COMPOV = want ? { 'iob-card': IOBVIEW } : {};
      const d = Object.assign({}, p.data, { todayOk: false, todayCells: [], todayRow: null, settledErr: '' });   // 桩取数为空会落成「已结算单据没加载出来」，预览无此条   // 预览不画「今天要处理」，桩取数为空会落成占位，渲染时关掉
      const r = await RS.shot(b, px(pageHtml('pages/settle/index', d, true)), { w: 750, png, tag: name });
      console.log(name + '：出入库单组 ' + has + '，相交 ' + r.chk.ovlN + '、undefined ' + r.chk.badN + '、占位 ' + r.chk.phN + '、被盖 ' + r.chk.hideN + ' → ' + r.png);
    }
  } finally { await b.close(); }
  process.exit(0);
})().catch(e => { console.error('❌ ' + e.message); process.exit(1); });
