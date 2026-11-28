// d3831 问094-6-14：8 周走势高亮「当前所选期」（不再只给最后一点上色）
//   断言：所选期（本期区间）与哪个周点有重叠，哪个点 sel；wxml 用 item.sel 上类、wxss 有 .tdot.sel 青瓷
//   反证：所选期对不上任何周点、或没传所选期 → 退回最后一点；wxml 不得再用 item.last 上色
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram', 'pages', 'report');
const TR = require(path.join(MP, 'weeklytrend.js'));
let fail = 0, pass = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const wk = [['2026-09-07', '2026-09-12'], ['2026-09-14', '2026-09-19'], ['2026-09-21', '2026-09-26'], ['2026-09-28', '2026-10-03']];
const trend = { points: wk.map((w, i) => ({ week: w, sealed: true, profit: { grossFen: 1000000 * (i + 1), quantityMilli: 1000 * (i + 1) } })) };
const selOf = (cur) => TR.layout(trend, 'gross', cur).dots.map(d => d.sel ? 1 : 0).join('');
ok(selOf(['2026-09-14', '2026-09-19']) === '0100', '断言：所选期＝第二周 → 只有第二点 sel');
ok(selOf(['2026-09-21', '2026-09-26']) === '0010', '断言：所选期＝第三周 → 只有第三点 sel');
ok(selOf(['2026-09-01', '2026-09-30']) === '0001', '断言：所选期跨多周（月）→ 取重叠的最后一周');
ok(selOf(['2026-01-01', '2026-01-07']) === '0001', '反证：对不上任何周点 → 退回最后一点');
ok(selOf(undefined) === '0001', '反证：没传所选期 → 退回最后一点');
ok(TR.layout(trend, 'gross', ['2026-09-14', '2026-09-19']).dots.filter(d => d.sel).length === 1, '反证：任何时候只有一点 sel');
const wxml = fs.readFileSync(path.join(MP, 'index.wxml'), 'utf8'), wxss = fs.readFileSync(path.join(MP, 'index.wxss'), 'utf8');
ok(/class="tdot \{\{item\.sel \? 'sel' : ''\}\} \{\{item\.pk \? 'pk' : ''\}\}"/.test(wxml), '断言：wxml 点的高亮类走 item.sel');
ok(!/tdot \{\{item\.last/.test(wxml), '反证：wxml 不再用 item.last 上色');
ok(/\.tdot\.pk\{[^}]*background:var\(--numink\)/.test(wxss) && /\.tseg-l\{[^}]*background:var\(--numink\)/.test(wxss), '断言（问811 预览改定：线与读数点墨色，不再青瓷）：.tdot.pk 与 .tseg-l 用 --numink');
console.log(fail ? `❌ d3831 有 ${fail} 处失败` : `✅ d3831 全过（${pass} 项）`);
process.exit(fail ? 1 : 0);
