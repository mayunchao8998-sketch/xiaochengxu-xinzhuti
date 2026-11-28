// -*- coding: utf-8 -*-
// d8021 问1194：每日简报的 AI 建议不能天天同三条。候选池＝压库全部命中＋价差偏离；按近 6 天展示次数少的在前、同次数金额大的在前；无状态重放。
//   断言：连续 7 天模拟数据，每天的三条都不全同；一周内每个候选至少出现一次；同一天重复算结果一致；候选不足三条时不造数。
//   反证：把轮换去掉（永远取金额最大三条）→ 七天全同，断言必须变红。
const C = require('./q141_lead_common');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const LS = C.load('cloudfunctions/api/leadstrip.js');
const mkPool = () => { const specs = {}; [['A', 100, 9000], ['B', 90, 8000], ['C', 80, 7000], ['D', 70, 6000], ['E', 65, 5000]].forEach(r => { specs[r[0]] = { layers: [{ dayNo: 1, leftMilli: 20000, leftFen: r[2] * 100, date: '2026-01-01' }] }; }); return { specs: specs }; };
const cands = f => LS.pool(Object.assign({ pool: mkPool(), todayNo: 200, names: {} }, f || {}));
const week = L => { const o = []; for (let d = 300; d < 307; d++) o.push(L.pick(cands(), d, 3, 6).map(x => x.specKey || x.rule).join(',')); return o; };
(async () => {
  const c = cands();
  ok(c.length === 5, '候选池含压库全部命中（5 个规格，不再只取最老一个）：' + c.length);
  const w = week(LS);
  ok(w.every((x, i) => i === 0 || x !== w[i - 1]) && new Set(w).size > 1, '连续 7 天每天的三条与前一天不全同：' + w.join(' | '));
  ok(new Set(w.join(',').split(',')).size === 5, '一周内 5 个候选每个至少出现一次');
  ok(LS.pick(cands(), 305, 3, 6).map(x => x.specKey).join() === LS.pick(cands(), 305, 3, 6).map(x => x.specKey).join(), '同一天重复算结果一致（无状态）');
  ok(LS.pick(cands().slice(0, 2), 305, 3, 6).length === 2, '候选只有两条就只出两条，不凑数');
  ok(LS.pick(cands(), 300, 3, 6).every(x => x.ai === true && Array.isArray(x.cells) && x.cells.length >= 2), '每条仍带数格、AI 标记（数全由程序算）');
  ok(LS.build({ page: 'inventory', pool: mkPool(), todayNo: 200, names: {}, inp: {} }).length === 1, '各页原样：库存页仍是每规则最差一条（页内条不轮换）');
  console.log('— 反证');
  const M = C.load('cloudfunctions/api/leadstrip.js', { replace: [{ from: 'd < dayNo; d++) hist.push(one().map(candKey));', to: 'd < d; d++) hist.push(one().map(candKey));' }] });
  const wm = week(M);
  ok(new Set(wm).size === 1, '反证 M1：去掉历史重放，七天全同（上面「不全同」断言变红）：' + wm[0]);
  console.log(bad ? '❌ d8021 失败 ' + bad : '✅ d8021 全绿（共 ' + n + ' 条断言）');
  process.exit(bad ? 1 : 0);
})();
