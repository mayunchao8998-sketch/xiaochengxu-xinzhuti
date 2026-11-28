// T1 翻页读全：多规格、页界；客户现货 / AI / 提交闸 / 审批再核 / 一键退回 同数
// 2026-10-17 审核：aab144ed（B 组 S）qGuestStock 不再回逐规格 locked，只回已锁合计 lockedTotal；下面按合计核
const C = require('./common');
const { S, call, ok, seed, sub, SPECS, EDGE, aiData, assistant } = C;
const near = (a, b) => Math.abs(a - b) < 0.0015;
const CASES = [[999,0],[1000,0],[1001,0],[1999,0],[2000,0],[2001,0],[0,1000],[0,1001],[0,2000],[1000,1000],[1001,999],[2500,2500],[5000,0],[3000,2000]];
(async () => {
  for (const [NL, NI] of CASES) {
    const { exp, avail } = seed(NL, NI);
    const tag = 'L' + NL + '/I' + NI + '(plans=' + S.plans.length + ')';
    // 客户现货
    const g = await call('o-g', { action: 'qGuestStock' });
    const specsOK = SPECS.concat([EDGE]).every(s => { const x = (g.data.specs || []).find(y => y.spec === s); return x && near(x.left, avail[s]); });
    const lockOK = !('locked' in g.data) && near(Number(g.data.lockedTotal || 0), SPECS.concat([EDGE]).reduce((a, s) => a + (exp[s] || 0), 0));
    ok(g.ok && specsOK && lockOK, tag + ' 客户现货 left/locked 与逐张算的一致（EDGE 可用 ' + ((g.data.specs || []).find(y => y.spec === EDGE) || {}).left + ' 期望 ' + avail[EDGE] + '）');
    // AI
    const ai = await aiData.guestStockStrict();
    ok(SPECS.concat([EDGE]).every(s => { const x = ai.specs.find(y => y.spec === s); return x && near(x.left, avail[s]); }), tag + ' AI guestStockStrict 同数');
    const at = await assistant.answer(S.users[2], 'stock', { spec: EDGE }, '2026-09-26', {});
    ok(at.text.indexOf(avail[EDGE].toFixed(3).replace(/\.?0+$/, '')) >= 0 || at.text.indexOf(String(avail[EDGE])) >= 0, tag + ' AI 答客户现货：' + at.text);
    // 提交闸：多 0.01 拦、说的可用数一致；恰好可用 放行
    const n0 = S.plans.length;
    const r1 = await sub(EDGE, Number((avail[EDGE] + 0.01).toFixed(3)));
    const m = /可用 ([\d.]+) 吨/.exec(r1.msg || '');
    ok(!r1.ok && m && near(Number(m[1]), avail[EDGE]) && S.plans.length === n0, tag + ' 提交闸多 0.01 拦：' + (r1.msg || 'ok'));
    const r2 = await sub(EDGE, avail[EDGE]);
    ok(r2.ok, tag + ' 提交闸恰好可用放行：' + (r2.msg || 'ok'));
    // 审批再核：一张 pending 要可用+0.01
    S.plans.push({ _id: 'rv1', schemeCode: 'JHRV1', status: 'pending', mode: 'lock', orgUnit: '仓储物流分公司', customerName: '甲公司', companyKey: '甲公司', salesManager: '业务', salesOpenid: 'o-s', rev: 0,
      rows: [{ cat: '螺纹钢', spec: SPECS[2], weight: Number((avail[SPECS[2]] + 0.01).toFixed(3)), quotePrice: 3300 }], createTime: new Date() });
    const rv = await call('o-b', { action: 'reviewPlan', id: 'rv1', pass: true, rev: 0 });
    const m2 = /可用 ([\d.]+) 吨/.exec(rv.msg || '');
    ok(!rv.ok && m2 && near(Number(m2[1]), avail[SPECS[2]]), tag + ' 审批再核拦：' + (rv.msg || 'ok'));
    const rb = await call('o-b', { action: 'reviewPlan', id: 'rv1', pass: false, returnShort: true, rev: 0 });
    const doc = S.plans.find(p => p._id === 'rv1');
    const m3 = /可用 ([\d.]+) 吨/.exec(String(doc.reviewNote || '') + (rb.msg || ''));
    ok(rb.ok && m3 && near(Number(m3[1]), avail[SPECS[2]]), tag + ' 一键退回差额同数：' + (rb.msg || String(doc.reviewNote).slice(0, 60)));
  }
  process.exit(C.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
