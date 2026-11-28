// -*- coding: utf-8 -*-
// render_q908 · 问908＋979 专家观点／涨跌依据六格实渲：真 band.js／expert.js → 真 wxml/wxss → 无头 Chrome 截图。用法：UNITSTOCK_LEGACY_NEW=1 node lab/render_q908.js [输出目录]
const path = require('path'), fs = require('fs'), cp = require('child_process'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { pageHtml } = require('./e5b_expand');
const F = require('./g090_fix'), PB = require('../cloudfunctions/ai/priceband.js');
const V = require('../miniprogram/pages/prices/band.js'), EXP = require('../miniprogram/pages/prices/expert.js');
const OUT = process.argv[2] || '/tmp/q908_r'; fs.mkdirSync(OUT, { recursive: true });
// 高线演示序列同 d3797：E 45、z 2.01、偏涨、方向命中 9/20、同向 5/5
const GX = [0, -20, 30, 0, -30, 20, 0, -10, 10, 0, 30, -10, 20, 0, 10, 10, 0, 10, 10, 0, 10, 0, 10, 20, 10, 10, 10];
const days = F.workdays(GX.length + 1, F.DAY); let vv = 3430;
const ps = days.map((d, i) => { if (i) vv += GX[i - 1]; return { diameter: 8, category: '高线', date: d, mill: vv, spread: 103 }; });
const bandOne = PB.priceBand(ps, F.S8, F.DAY, 5);
const it = Object.assign({}, bandOne, { spec: F.S8, label: '高线 Φ8', enough: true, grp: 'gx', tons: 28.4, weeks: 1.6, conf: 'hi', horizon: 5, lastDate: F.DAY, d0: days[0], reason: '' });
const full = { head: '高线偏涨', groups: [{ grp: 'gx', name: '高线／盘螺', count: 1, act: 'cut', tons: 28.4, weeks: 1.6, rep: F.S8, items: [it] }] };
const v = Object.assign(V.bandView(full), { gen: '11-11 06:00', stale: false });
const mk = (id, t, s, o, d, url, kind) => EXP.viewOf({ id, text: t, source: s, org: o, pubText: d, url, kind });
const ex = [mk('a', '示例：本周库存连降，现货价或小幅走强', '来源名称', '机构名称', '11-10', 'https://mp.weixin.qq.com/s/abc', '公众号'),
  mk('b', '示例：需求转弱，价格上方空间有限', '来源名称', '机构名称', '11-08', 'https://example.com/a', '网页'), mk('c', '示例：无链接的一条', '来源名称', '机构名称', '11-07', '', '')];
const frames = {
  'L1-看板专家观点': { bd: v, ex, mrOk: true },
  'L2-无条目整块不出': { bd: v, ex: [], mrOk: true },
  'M1-涨跌依据半屏': { bd: v, bdSheet: v.groups[0].sheet, ex: [] },
  'M2-公众号全文半屏': { bd: v, ex, exSheet: ex[0] },
  'M3-网页全文半屏': { bd: v, ex, exSheet: ex[1] },
  'M4-无链接全文半屏': { bd: v, ex, exSheet: ex[2] }
};
const jobs = [];
for (const k of Object.keys(frames)) {
  const f = path.join(OUT, k + '.html');
  fs.writeFileSync(f, pageHtml('pages/prices/index', Object.assign({ loading: false, rows: [], pending: [], canEdit: false }, frames[k]), false));
  jobs.push(f, path.join(OUT, k + '.png'));
}
cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1400' }) });
console.log('done', OUT);
