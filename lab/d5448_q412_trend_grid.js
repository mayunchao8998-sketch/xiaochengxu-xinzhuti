// -*- coding: utf-8 -*-
// d5448 · 问412：价格走势回答＝结论一句＋六格数格；数字等宽；中文与英文、数字交界补半角空格。
//   m1 工具给六格（最低、均价、变价、采购价、价差、涨跌），标签带单位，数＝正文同一份数
//   m2 前端收满六格、六格时正文只留第一句（展示层折叠，字不改）；不足六格不折
//   m3 中英数交界补空格，日期、年月日号、「第」后的数不拆；单号原样
//   m4 数字等宽（tabular-nums）在回答正文与数格上
// 用法：node lab/d5448_q412_trend_grid.js
const path = require('path'), fs = require('fs');
require('./load');
const T = require(path.join(__dirname, '../cloudfunctions/ai/tools2.js'));
const A = require(path.join(__dirname, '../miniprogram/pages/aiask/aiText.js'));
const js = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.wxss'), 'utf8');
(async () => {
  let bad = 0;
  const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  const rows = []; for (let i = 0; i < 30; i++) { const d = new Date(Date.UTC(2026, 9, 2 + i)).toISOString().slice(0, 10); rows.push({ diameter: 12, category: '螺纹钢', date: d, mill: 3225 - (i > 20 ? 10 : 0) - (i === 5 ? 20 : 0) }); }
  const env = { prices: async () => rows };
  const r = await T.ANSWER.priceHistory({ role: 'boss' }, { spec: 'Φ12×12000', from: '2026-10-02', to: '2026-11-01' }, '2026-11-01', env);
  const cs = (r.data && r.data.cells) || [];
  ok(cs.map(c => c.k).join() === '最低（元/吨）,平均指导价（元/吨）,变价（次）,采购价（元/吨）,价差（元/吨）,涨跌（元/吨）', 'm1 六格标签带单位：' + cs.map(c => c.k).join());
  ok(cs.every(c => typeof c.v === 'string' && c.v), 'm1 格值都是字符串');
  const lo = cs[0] && cs[0].v.replace(/,/g, ''), av = cs[1] && cs[1].v.replace(/,/g, '');
  ok(lo === r.data.lo.toFixed(2) && av === r.data.avg.toFixed(2), 'm1 最低、均价＝工具同一份数');
  ok(cs[2].v === String(r.data.n) && cs[5].v.replace(/,/g, '') === r.data.chg.toFixed(2), 'm1 变价次数、涨跌＝同一份数');
  ok(/最低 [\d,]+\.\d{2}（/.test(r.text) && r.text.indexOf('最低 ' + cs[0].v + '（') >= 0, 'm1 正文数与数格同写法');
  ok(/\.slice\(0, 6\)\.map\(c => Array\.isArray\(c\.lock\)/.test(js), 'm2 前端最多收六格');
  ok(/s\.grid\.length >= 6 && !s\.wk \? aiText\.lead1\(pr\.blocks\)/.test(js), 'm2 满六格才折正文');
  const t = r.text, bl = A.parse(t).blocks, one = A.lead1(bl)[0].segs.map(g => g.s).join('');
  ok(one === A.parse(t).blocks[0].segs.map(g => g.s).join('').slice(0, one.length) && /。$/.test(one) && one.indexOf('最低') < 0, 'm2 折后只剩结论一句：' + one);
  const t2 = '只有一句话没有句号';
  ok(A.lead1(A.parse(t2).blocks)[0].segs.map(g => g.s).join('') === A.parse(t2).blocks[0].segs.map(g => g.s).join(''), 'm2 无句号时整句保留，不丢字');
  const j = x => A.parse(x).blocks[0].segs.map(g => g.s).join('');
  ok(j('Φ12×12000指导价3215元/吨，变价7次') === 'Φ12×12000 指导价 3215 元/吨，变价 7 次', 'm3 中英数交界补空格：' + j('Φ12×12000指导价3215元/吨，变价7次'));
  ok(j('10月12日第3批SJTH-1到货') === '10月12日第3批 SJTH-1 到货', 'm3 年月日号、第N批不拆，单号原样：' + j('10月12日第3批SJTH-1到货'));
  ok(j('已 有 空格 3 次') === '已 有 空格 3 次', 'm3 已有空格不加倍');
  ok(/\.atx \.ap, \.page\.v8 \.nlw \.cb\{[^}]*font-variant-numeric:tabular-nums/.test(css) && /\.gv\{[^}]*tabular-nums/.test(css), 'm4 正文与数格数字等宽');
  console.log(bad ? '❌ 失败 ' + bad : '✓ 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log(e); process.exit(2); });
