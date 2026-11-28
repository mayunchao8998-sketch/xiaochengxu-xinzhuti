'use strict';
// -*- coding: utf-8 -*-
// d8112 · 问1305-27 价差 103（＝93 运费＋10 让价）只在 price.js 的 SPREAD_YUAN 一处；briefDesk／marketBrief 的「采购价＝指导价−价差」都得引它
//   做法：探针模式把各云函数 runtime/price.js 的 SPREAD_YUAN 换成别的数（D8112_PROBE），采购价必须跟着变；写死 103 的实现跟不动即红。
//   正跑：采购价＝建龙价−103（业务口径）；探针跑：采购价＝建龙价−探针值；反证：探针＋把源码改回写死 103（D8112_HARD=1）必须红（本文件无参数运行时自己子进程跑这三种）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8112_q1305_27_spread_single_source.js
const path = require('path'), cp = require('child_process');
const PROBE = process.env.D8112_PROBE ? Number(process.env.D8112_PROBE) : 0;
const HARD = process.env.D8112_HARD === '1';
if (PROBE) {
  const M = require('module'), orig = M.prototype.require;
  M.prototype.require = function (req) {
    const r = orig.apply(this, arguments);
    if (/runtime\/price(\.js)?$/.test(String(req)) && r && r.SPREAD_YUAN !== undefined) return Object.assign({}, r, { SPREAD_YUAN: PROBE });
    return r;
  };
}
const L = require('./load');
const rep = (f, t) => HARD ? [{ from: f, to: t }] : [];
const FACTS = L.load('cloudfunctions/briefDesk/facts.js', { replace: rep('PRC.SPREAD_YUAN', '103') });
const BRIEF = L.load('cloudfunctions/marketBrief/brief.js', { replace: rep('PRC.SPREAD_YUAN', '103') });
const SP = PROBE || 103;
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) bad++; if (!process.env.D8112_QUIET) console.log((c ? '  ✅ ' : '  ❌ ') + m); };
const days = ['2026-11-12', '2026-11-13', '2026-11-16', '2026-11-17', '2026-11-18'], mills = [3045, 3030, 3000, 2970, 2965];
const prices = days.map((d, i) => ({ _id: 'p' + i, date: d, items: [{ diameter: 20, category: '螺纹钢', mill: mills[i] }] }));
const mp = FACTS.marketPart(prices, [], [], '2026-11-18', new Date('2026-11-18T03:00:00Z'));
const row = (mp.price || mp.挂牌价 || mp)[0] || (Array.isArray(mp) ? mp[0] : null);
const bp = BRIEF.pricesPart(prices, '2026-11-18');
const bser = (bp[0] && bp[0]['近20个工作日建龙挂牌价']) || [];
const fRow = (function find(o) { if (!o || typeof o !== 'object') return null; if (o['采购价_元每吨'] !== undefined) return o; for (const k of Object.keys(o)) { const r = find(o[k]); if (r) return r; } return null; })(mp);
ok(!!fRow && fRow['采购价_元每吨'] === 2965 - SP, 'briefDesk 采购价＝建龙价 2965 − 价差 ' + SP + '（实得 ' + (fRow && fRow['采购价_元每吨']) + '）');
ok(bser.length === 5 && bser.every((x, i) => x['采购价'] === mills[i] - SP), 'marketBrief 近 20 日每天采购价＝建龙价 − 价差 ' + SP + '（实得 ' + bser.map(x => x['采购价']).join('、') + '）');
(async () => {
  if (PROBE || HARD) process.exit(bad ? 2 : 0);
  const run = (env) => cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D8112_QUIET: '1' }, env), encoding: 'utf8', timeout: 120000 }).status;
  ok(run({ D8112_PROBE: '104' }) === 0, '探针：价差换成 104，两处采购价跟着变（引的是 price.js 的 SPREAD_YUAN）');
  ok(run({ D8112_PROBE: '104', D8112_HARD: '1' }) !== 0, '反证：源码改回写死 103，探针跑必须红');
  console.log(bad ? '❌ d8112 有 ' + bad + ' 处不对（共 ' + n + ' 项）' : '\n✅ d8112 全部通过（' + n + ' 项）');
  process.exit(bad ? 2 : 0);
})();
