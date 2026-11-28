// -*- coding: utf-8 -*-
// render_q144 · 问144 价格走势预判卡实渲：用预览同一份演示数据，真 band.js → 真 wxml/wxss → 无头 Chrome 截图。用法：node lab/render_q144.js [输出目录]
const path = require('path'), fs = require('fs'), cp = require('child_process'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { pageHtml } = require('./e5b_expand');
const BC = require('../cloudfunctions/ai/bandcard.js'), V = require('../miniprogram/pages/prices/band.js');
const { G } = require(path.join(process.env.HOME, 'Desktop/预览图/问144-价格走势预判-20261025/演示数据与判断算法.js'));
const OUT = process.argv[2] || path.join(process.env.HOME, 'Desktop/预览图/问144-价格走势预判-20261025/落地核对');
fs.mkdirSync(OUT, { recursive: true });
const REASON = { gx: '近 5 期涨 60.00 元/吨，在库 28.400 吨只够卖 1.6 周，涨势把握低，库存紧先补货。', l12: '近 5 期跌 30.00 元/吨，在库 56.000 吨够卖 12.4 周，先控量，别压货。', l16: '近 20 期在 3,320.00 到 3,360.00 之间走平，在库够卖 5.1 周，先观望。' };
const NAME = { gx: '高线／盘螺', l12: '螺纹钢 12～14', l16: '螺纹钢 16～32' }, CNT = { gx: 2, l12: 2, l16: 5 }, SPEC = { gx: '高线 Φ8×9000', l12: '螺纹钢 Φ12×9000', l16: '螺纹钢 Φ16×9000' };
const CF = { 低: 'lo', 中: 'mid', 高: 'hi' };
const r3 = n => Math.round(n * 1000) / 1000;
function item(g, o) {
  return Object.assign({ spec: SPEC[g.name], label: g.label, sk: g.name, grp: g.name === 'gx' ? 'gx' : g.name, enough: true, n: 27, tons: g.tons, weeks: g.weeks, weekly: g.weekly, last: g.last, lastDate: '2026-10-25',
    low: g.low, high: g.high, trend: '震荡', chg5: g.chg5, chg20: g.chg20, max20: g.max20, min20: g.min20, hit20: g.hit, hitN: g.hitN, E: g.E, z: g.z, dir: g.dir, dhit: g.dhit, hits: g.hits, same5: g.same5, nz5: g.nz5,
    conf: CF[g.conf], horizon: 5, ser20: g.ser, d0: '2026-09-28', fifo: g.fifo, dlo: r3(g.dlo), dhi: r3(g.dhi), dmid: r3(g.dmid), reason: REASON[g.name] }, o || {});
}
function grp(g, o, io) {
  const it = item(g, io);
  return Object.assign({ grp: g.name, name: NAME[g.name], count: CNT[g.name], act: BC.actOf(g.weeks, g.dir, it.conf), tons: g.tons, weeks: g.weeks, rep: it.spec, dlo: it.dlo, dhi: it.dhi, dmid: it.dmid, items: [it] }, o || {});
}
const card = gs => ({ head: BC.headOf(gs), groups: gs });
const [gx, l12, l16] = G;
const full = card([grp(gx), grp(l12), grp(l16)]);
const lack = { spec: '螺纹钢 Φ14×9000', enough: false, n: 2, grp: 'l12' };
const short = grp(l12, { name: NAME.l16, grp: 'l16', count: 1, rep: SPEC.l12 }, { n: 5, hitN: 3, dhit: 0, conf: 'lo', chg20: 0, hits: [true, true, true], reason: '', spec: SPEC.l12 });
short.items[0].grp = 'l16'; short.act = 'watch';   // 预览 03 手绘为观望，但够卖 12.4 周按规格「只按够卖周数」应为控量，预览自相矛盾；此处照预览画版式，差异记入核对表
const lackG = { grp: 'l12', name: NAME.l12, count: 2, act: 'watch', tons: 0, weeks: null, rep: '', dlo: 0, dhi: 0, dmid: 0, items: [lack] };
const nocost = card([grp(gx), grp(l12)]);
const gen = '10-25 06:00';
const view = (c, can) => Object.assign(V.bandView(can ? c : BC.mask(c, false)), { gen, stale: false });
const frames = {
  '01-主卡': { bd: view(full, true) },
  '02-半屏': (() => { const v = view(full, true); return { bd: v, bdSheet: v.groups[1].sheet }; })(),
  '03a-无进价权限': { bd: view(nocost, false) },
  '03b-数据不足样本少': { bd: view(card([lackG, short]), true) },
  '03c-整卡无价': { bd: Object.assign(V.bandView({ head: '暂无挂牌价', groups: [] }), { gen, stale: false }) },
  '03d-半屏无权限': (() => { const v = view(nocost, false); return { bd: v, bdSheet: v.groups[1].sheet }; })()
};
const jobs = [];
for (const k of Object.keys(frames)) {
  const f = path.join(OUT, k + '.html');
  fs.writeFileSync(f, pageHtml('pages/prices/index', Object.assign({ loading: false, rows: [], pending: [], canEdit: false }, frames[k]), false));
  jobs.push(f, path.join(OUT, k + '.png'));
}
cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }) });
console.log('done', OUT, card(full.groups).head, '|', card([lackG, short]).head);
