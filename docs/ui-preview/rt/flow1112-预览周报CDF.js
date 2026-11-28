// 10-09 Y 路 18c 预览：领导周报 C（库龄 30 天货值）／D（期末点比较）／F（8 周走势）。
// 不手写页面：回包来自 gen1112-周报CDF.js（真 weeklyreport.js 封存＋serve），页面 data 由真 miniprogram/pages/report/index.js 算——
//   vm 里跑整份页面源码，Page({...}) 拿到页面对象，按 load() 同样的方式调 view() 得 v，弹层帧调页面自己的 agedOpen/noteOpen，切指标调 trendPick；
//   render2.js 再用真 index.wxml/index.wxss 出图。
// 用法：node gen1112-周报CDF.js && node render2.js <out.html> ./flow1112-预览周报CDF.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
const MP = path.resolve(__dirname, '../../../miniprogram');
const PG = path.join(MP, 'pages/report/index.js');
const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'flow1112-周报CDF.json'), 'utf8'));

global.wx = global.wx || { getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, getDeviceInfo: () => ({ benchmarkLevel: 30 }), showToast() {}, navigateTo() {}, switchTab() {}, pageScrollTo() {} };
const req = Module.createRequire(PG);
function pageOf() {   // 每帧一个新页面实例
  let cfg = null;
  const ctx = { require: m => (/utils\/api\.js$/.test(m) ? { call: () => new Promise(() => {}) } : req(m)), Page: o => { cfg = o; }, wx: global.wx, console, setTimeout, Date, Math, JSON };
  vm.runInNewContext(fs.readFileSync(PG, 'utf8') + '\nthis.__view = view;', ctx, { filename: PG });
  const p = Object.assign({}, cfg, { data: JSON.parse(JSON.stringify(cfg.data)) });
  p.setData = function (o) { for (const k of Object.keys(o)) { const ks = k.split('.'); let t = this.data; while (ks.length > 1) { const h = ks.shift(); t = t[h] = Object.assign({}, t[h]); } t[ks[0]] = o[k]; } };
  p.__view = ctx.__view;
  return p;
}
// 照 load() 回包后的那几步：_r、view(r, {fundOk, trendK})、loading:false、stuckN
function frame(r, opt) {
  const o = opt || {}, p = pageOf();
  p.setData({ kind: 'week', fundOk: true, full: true, scopeTag: '公司', lite: !!o.lite, maxDate: '2026-10-11', cStart: '2026-10-05', cEnd: '2026-10-11' });
  p._r = r;
  const v = p.__view(r, { fundOk: p.data.fundOk, trendK: p.data.trendK });
  p.setData({ loading: false, v: v, stuckN: v.stuck.length });
  if (o.trendK) p.trendPick({ currentTarget: { dataset: { k: o.trendK } } });
  if (o.open) p[o.open]();
  return { nav: '经营报告', back: true, scroll: o.scroll || 0, data: JSON.parse(JSON.stringify(p.data)),
    comp: null };   // 弹层 show/title 由 wxml 的 show="{{sheet}}" title="{{sheetTitle}}" 绑定传入
}

const cfg = { title: '10-09 预览 · 领导周报 C/D/F（真页渲染）', rows: [],
  intro: '<div style="padding:32px 48px 0"><h1 style="font-size:26px;margin:0">18c 领导周报 C/D/F · 真页渲染</h1><div style="color:#777;margin-top:6px">render2.js 读 miniprogram/pages/report/index.wxml、index.wxss；页面 data 由真 index.js 的 view()／agedOpen()／noteOpen()／trendPick() 算；回包由真 weeklyreport.js 封存＋serve 出</div></div>' };
cfg.b = { todo: 0 };
const F = {
  'report#inv': [R.normal, { scroll: 1000 }, 'D 正常：较比较期（封存点、口径同）'],
  'report#ver': [R.verOff, { scroll: 1000 }, 'D 版本不同：库存不比、毛利照比'],
  'report#note': [R.verOff, { open: 'noteOpen' }, 'D 在库货值点开：比较点与来源'],
  'report#trend': [R.normal, { scroll: 1300 }, 'F 正常：8 周都有封存'],
  'report#gap': [R.gaps, { scroll: 1300 }, 'F 缺周断开（毛利）'],
  'report#gapv': [R.gaps, { scroll: 1300, trendK: 'value' }, 'F 在库货值：缺周＋旧口径都断开'],
  'report#aged': [R.unpriced, { scroll: 1000 }, 'C 有未计价吨'],
  'report#agedS': [R.unpriced, { open: 'agedOpen' }, 'C 库龄点开：按规格'],
  'report#lite': [R.gaps, { scroll: 1000, lite: true }, '降级帧']
};
for (const [k, [r, o]] of Object.entries(F)) cfg.b[k] = frame(r, o);
cfg.rows.push(['领导周报 C/D/F', '真 report 页 wxml/wxss/js；数据由真 weeklyreport.js 算', 'b', Object.entries(F).map(([k, x]) => [k, x[2]])]);
module.exports = cfg;
