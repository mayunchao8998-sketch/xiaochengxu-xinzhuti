// -*- coding: utf-8 -*-
// d4924 · 问367-2／3 只说品类（盘螺、高线）或「全部规格」的价格走势：按品类标准规格逐个查并成一份，表里带规格列；客户岗仍只回涨跌额；单规格不变。
// 反证 D4924_MUT=off 撤掉批量展开，必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S } = require('./load');
const { seed, PRICE_DAYS } = require('./aieval/seed');
const AFM = process.env.D4924_MUT === 'noassume' ? [{ from: '!AGG_RE.test(q) && ctx.mainSpec)', to: '!AGG_RE.test(q) && false)' }] : process.env.D4924_MUT === 'noagg' ? [{ from: '!AGG_RE.test(q) && ctx.mainSpec)', to: 'ctx.mainSpec)' }] : [];
const rep = process.env.D4924_MUT === 'off' ? [{ from: 'if (!all && !cm) return fn(me, args, today, env);', to: 'return fn(me, args, today, env);' }] : [];
const T2 = load('cloudfunctions/ai/tools2.js', { replace: rep });
let N = 0, K = 0;
const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };
(async () => {
  seed(S);
  [[8, '盘螺', 3500], [10, '盘螺', 3520], [8, '高线', 3400]].forEach(([d, c, b]) => PRICE_DAYS.filter(x => x >= '2026-09-01').forEach((dt, i) => S.prices.push({ _id: 'pl' + d + c + dt, diameter: d, category: c, date: dt, mill: b + (i % 5) * 10, spread: 103, createTime: dt + 'T00:00:00Z' })));
  const env = { prices: async () => S.prices };
  const run = (role, spec) => T2.ANSWER.priceHistory({ role, openid: 'o-' + role }, { spec, from: '2026-09-01', to: '2026-09-20' }, '2026-09-20', env);
  const specs = r => Array.from(new Set((r.table || []).map(x => x.规格))).filter(Boolean);
  let r = await run('boss', '盘螺');
  ok(specs(r).indexOf('盘螺Φ8') >= 0 && specs(r).indexOf('盘螺Φ10') >= 0 && !/没查到|请说是哪个规格|价格库里没有/.test(r.text || ''), '只说盘螺：逐个规格都查到，表里带规格列');
  ok(specs(r).length > 0 && specs(r).every(s => /^盘螺/.test(s)), '只说盘螺：不混进螺纹钢、高线');
  r = await run('boss', '高线');
  ok(specs(r).indexOf('高线Φ8') >= 0 && specs(r).every(s => /^高线/.test(s)), '只说高线：高线规格都查到');
  r = await run('boss', '以上全部规格');
  ok(specs(r).some(s => /^盘螺/.test(s)) && specs(r).some(s => /^高线/.test(s)) && specs(r).some(s => /^Φ/.test(s)), '以上全部规格：螺纹钢、盘螺、高线有价的都在');
  r = await run('boss', '盘螺Φ8');
  ok(specs(r).length <= 1 && /盘螺Φ8/.test(r.text || ''), '单个规格照旧只查它');
  r = await run('guest', '盘螺');
  ok(!/指导价|采购价/.test(JSON.stringify(r.table || [])) && specs(r).length >= 2, '客户岗批量也只回涨跌额，不给任何一天的价');
  const af = load('cloudfunctions/ai/askfirst.js', { replace: AFM });
  // 问666 G18：走势类不点规格改为取本单位主销规格、不反问（mainSpec 由演练给定，真实取数见 d6064）；原问句原样保留，期望改为：不反问、首句点明规格、该规格的价带得出来
  const ctx0 = { allowed: ['getPriceHistory'], today: '2026-09-20', staff: [], custNames: [], history: [], mainSpec: { 盘螺: '盘螺Φ8' } };
  const nw = af.detect('盘螺最近一周价格走势', { role: 'boss' }, ctx0);
  ok(!!nw && !nw.pick && !!nw.narrow && nw.narrow.spec === '盘螺Φ8' && /盘螺Φ8/.test(nw.narrow.lead) && /盘螺Φ8/.test(nw.narrow.q) && nw.narrow.tool === 'getPriceHistory', '盘螺走势不反问，首句点明所取规格');
  const rn = await run('boss', nw && nw.narrow ? nw.narrow.spec : '');
  ok(/盘螺Φ8/.test(rn.text || '') && !/盘螺Φ10/.test(JSON.stringify(rn)) && (rn.table || []).length > 0 && (rn.table || []).every(x => Number(x['指导价（元/吨）']) > 0), '盘螺走势：所取规格（只它）的价带得出来，表里逐日有指导价');
  // 问合计／全部的仍然反问，「全部规格」选项带明说的规格词（原断言内容不变）
  const pk = af.detect('盘螺最近一周价格走势合计', { role: 'boss' }, ctx0);
  const all = pk && pk.pick && pk.pick.opts.find(o => o.t === '全部规格');
  ok(!!all && all.calls[0].args.spec === '全部规格', '反问里「全部规格」选项带明说的规格词，不再空参数（问合计仍反问）');
  console.log('共 ' + N + ' 项，通过 ' + (N - K) + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
