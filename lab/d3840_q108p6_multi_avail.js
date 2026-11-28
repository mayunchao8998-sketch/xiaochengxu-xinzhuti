// -*- coding: utf-8 -*-
// d3840 · 问108-P6：审批卡「可售／缺口」多规格补成每规格一格（服务端 planAvailNums 回 list；页面 availListOf＋数格）
// 反证：把多规格分支撤掉，多规格仍只回合计缺口，必红。末行「共 N 项，通过 M，失败 K」
'use strict';
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const api = rd('cloudfunctions/api/index.js');
const fnOf = src => { const i = src.indexOf('async function planAvailNums'); const j = src.indexOf('\nasync function planShortOf'); return src.slice(i, j); };
const build = src => {
  const all = { v: [] };
  const f = new Function('normPlanRows', 'planStockShort', 'console', fnOf(src) + '\nreturn planAvailNums;')(() => ({ rows: [] }), async () => all.v, { error() {} });
  return { f, all };
};
(async () => {
  const run = async src => {
    const { f, all } = build(src), out = {};
    all.v = [{ spec: 'Φ16×9000', have: 10, want: 4, diff: 0, ok: true }, { spec: 'Φ20×9000', have: 1.5, want: 6, diff: 4.5 }, { spec: 'Φ25×9000', have: 0.25, want: 0.2, diff: 0, ok: true }];
    out.multi = await f({ _id: 'p1', mode: 'out', rows: [] });
    all.v = [{ spec: 'Φ16×9000', have: 10, want: 4, diff: 0, ok: true }];
    out.one = await f({ _id: 'p1', mode: 'out', rows: [] });
    all.v = [{ spec: 'Φ16×9000', have: 1, want: 4, diff: 3, ok: false }];
    out.oneGap = await f({ _id: 'p1', mode: 'out', rows: [] });
    all.v = [{ spec: 'A', have: 1, want: 1, diff: 0, ok: true }, { spec: 'B', have: 2, want: 2, diff: 0, ok: true }];
    out.multiOk = await f({ _id: 'p1', mode: 'out', rows: [] });
    return out;
  };
  const r = await run(api);
  const good = r => r.multi && Array.isArray(r.multi.list) && r.multi.list.length === 3 && r.multi.list[0].have === '10.000' && r.multi.list[1].gap === '4.500' && !r.multi.list[1].have && r.multi.list[2].have === '0.250' && r.multi.gap === undefined;
  ok(good(r), '多规格：每个规格一格，缺的给缺口（吨 3 位）、不缺的给可售（吨 3 位）');
  ok(r.one && r.one.have === '10.000' && !r.one.list, '单规格不缺：仍是一个可售');
  ok(r.oneGap && r.oneGap.gap === '3.000' && !r.oneGap.list, '单规格缺：仍是一个缺口');
  ok(r.multiOk && r.multiOk.list.length === 2 && r.multiOk.list.every(x => x.have), '多规格都不缺：每规格都给可售');
  const bad = api.replace('if (all.length > 1) {', 'if (false) {');
  ok(!good(await run(bad)), '反证：撤掉多规格分支，多规格每格判红');
  // 页面
  for (const f of ['miniprogram/pages/planapprove/logic.js', 'miniprogram/pages/planapprove/logic.js']) {
    const js = rd(f);
    const m = js.match(/function availListOf\(p\)[^\n]*/);
    const fn = m && new Function(m[0] + '\nreturn availListOf;')();
    const a = fn && fn({ availN: { list: [{ spec: 'Φ16', have: '10.000' }, { spec: 'Φ20', gap: '4.500' }] } });
    ok(a && a.length === 2 && a[0].lab === 'Φ16 可售（吨）' && !a[0].neg && a[1].lab === 'Φ20 缺口（吨）' && a[1].neg && a[1].text === '4.500', f + '：availListOf 每规格一格，标签带单位');
    ok(fn && fn({ availN: { have: '1.000' } }) === null && fn({}) === null, f + '：单规格或无数据不出多格');
    ok(/availList: availListOf\(p\)/.test(js), f + '：行数据带 availList');
  }
  const wx = rd('miniprogram/components/pg-approve/index.wxml'), ss = rd('miniprogram/components/pg-approve/index.wxss');
  ok(/wx:if="\{\{!p\.done && p\.availList\}\}"/.test(wx) && !/noMoney/.test(wx) && /wx:for="\{\{p\.availList\}\}"/.test(wx) && /\{\{a\.lab\}\}/.test(wx) && /\{\{a\.text\}\}/.test(wx), 'wxml：多规格数格（标签上、数字下）');
  ok(/\.gk-c3\{flex:0 0 50%;[^}]*min-width:0;[^}]*flex-direction:column;/.test(ss) && /\.gk3\{flex-wrap:wrap;\}/.test(ss) && /\.gk2\{flex-wrap:wrap;\}/.test(ss) && /\.gk2 \.gk-c\{flex:0 0 50%;/.test(ss), 'wxss：问155-02 P6 改两列折行（320pt 四格、长规格名多规格不叠字），数格可换行');
  ok(!/padding:\d*[1-7,9]rpx|padding:[^;}]*\b(5|7|9|11|13)rpx/.test((ss.match(/\.gk-c3\{[^}]*\}/) || [''])[0]), 'wxss：新增间距为 8 的倍数');
  ok(!/wx:if="\{\{!p\.done && p\.availList\}\}"/.test(wx.replace('p.availList', 'x')), '反证：撤掉 availList 绑定判红');
  for (const f of ['miniprogram/components/pg-approve/index.wxml', 'miniprogram/components/pg-approve/index.wxss']) ok(/availList|gk-c3/.test(rd(f)), f + '：槽内模块同步（pgmod 生成）');
  // 不碰闻喜库
  const { execSync } = require('child_process');
  ok(execSync('git diff HEAD -- miniprogram/pages/wxtask miniprogram/utils/role.js', { cwd: path.join(__dirname, '..') }).toString() === '', '冻结：wxtask、role.js 零差异');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
