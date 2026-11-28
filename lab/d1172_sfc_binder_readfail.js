// d1172 · 2026-10-10：装订状态读失败显示「待核」，绝不显示成「还没标装订」；集合没建＝没标；文档不在＝没标；原 A～R 列照出
const C = require('./d117x_common'); const ok = C.mkOk();
(async () => {
  console.log('\n【d1172】读失败待核');
  const cases = [
    ['标记集合读抛错', () => { C.S.__throwOn = { binder_marks: 'database request timeout (d1172)' }; }, '—'],   // 问1166 旧：期望「待核」
    ['权限拒绝', () => { C.S.__throwOn = { binder_marks: 'permission denied (d1172)' }; }, '—'],   // 问1166 旧：期望「待核」
    ['集合没建(-502005)', () => { C.S.__missing = ['binder_marks']; }, '出库单还没标装订；提货单还没标装订'],
    ['文档不在', () => { C.S.binder_marks = []; }, '出库单还没标装订；提货单还没标装订']
  ];
  for (const [name, set, want] of cases) {
    C.seed(); delete C.S.__throwOn; delete C.S.__missing; set();
    const { r, ws } = await C.gen('o-k', '2026-09-01', '2026-09-30');
    const v = r.ok ? C.colS(ws).map(x => x.v) : [];
    ok(r.ok && v.length >= 1 && v.every(x => x === want), name + '：新列「' + v[0] + '」，期望「' + want + '」');
    if (want === '—') ok(r.ok && v.every(x => !/待核|磅差|‰/.test(x)), name + '：不得含 待核/磅差/‰');
    if (want === '—') ok(r.ok && v.every(x => !/还没标装订|已装订/.test(x)) && ws.A5.v && ws.F5 && ws.F5.v, name + '：不冒充未装订，原列照出');
    delete C.S.__throwOn; delete C.S.__missing;
  }
  if (ok.bad()) { console.log('❌ d1172 失败 ' + ok.bad()); process.exit(1); } console.log('✅ d1172 通过');
})();
