// d1170 · 2026-10-10：收发存加「装订状态」列后，原列逐格不变（值、公式、格式），合并区域不变，只多最后一列。
// 2026-10-15 改：收发存版式换新样表（20 列 A–T，d1830），原「改前 A～R」基准作废（旧 18 列版式已不存在）。
// 新基准＝换版式后用 d1830 逐项核过的输出冻结（_ref/sfc-newfmt-golden-*-20261015.xlsx）；装订状态列从 S 挪到样表之外的 U。
// 断言一一对应旧版：逐格一致／新增格只在装订状态列／合并不变／范围／表头在最后一列／原表头不改／合计行装订格留空。
const C = require('./d117x_common'); const ok = C.mkOk();
(async () => {
  console.log('\n【d1170】原列逐格不变');
  const tpl = C.XLSX.readFile(C.path.join(__dirname, '_ref', '收发存报表-样表-20261015.xlsx')).Sheets['Sheet1'];
  for (const [tag, s, e] of [['0901-0930', '2026-09-01', '2026-09-30'], ['0901-1031', '2026-09-01', '2026-10-31']]) {
    C.seed();
    // 10-10 随 M2（8fcb2bf2）：库管导出的收发存金额格与备注已清空（库管不看钱），基准带钱，所以这里用公司领导 o-b 生成再逐格比
    const { ws } = await C.gen('o-b', s, e);
    const old = C.XLSX.read(C.fs.readFileSync(C.path.join(__dirname, '_ref', 'sfc-newfmt-golden-' + tag + '-20261015.xlsx')));
    const wo = old.Sheets[old.SheetNames[0]];
    const keys = Object.keys(wo).filter(k => k[0] !== '!');
    // 2026-10-17：22d829ea／14db4041（导出 D 组 X1～X10、X01～X17）「吨数三位、金额两位」后，数字格的显示文本 w 从 30 变 30.000、3000 变 3,000.00（值 v、类型 t、公式 f 不变）；
    //   统计期间一格（A9）末尾加了「导出时间：YYYY-MM-DD HH:MM」。改判：t/v/f 逐格一致；w 只许是原值的三位吨或两位千分位元；A9 只许原文＋导出时间
    const f3 = v => Number(v).toFixed(3), f2 = v => Number(v).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const same = k => {
      const a = wo[k] || {}, b = ws[k] || {};
      if (JSON.stringify(a) === JSON.stringify(b)) return true;
      if (k === 'A9') return typeof a.v === 'string' && typeof b.v === 'string' && b.v.indexOf(a.v) === 0 && /^导出时间：\d{4}-\d\d-\d\d \d\d:\d\d$/.test(b.v.slice(a.v.length)) && JSON.stringify(Object.assign({}, a, { v: 0, w: 0, h: 0, r: 0 })) === JSON.stringify(Object.assign({}, b, { v: 0, w: 0, h: 0, r: 0 }));
      const { w: wa, ...ra } = a, { w: wb, ...rb } = b;
      return a.t === 'n' && JSON.stringify(ra) === JSON.stringify(rb) && (wb === f3(a.v) || wb === f2(a.v));
    };
    const diff = keys.filter(k => !same(k));
    ok(keys.length > 100 && diff.length === 0, tag + '：基准 ' + keys.length + ' 格逐格一致，差异 ' + diff.length + ' ' + diff.slice(0, 3).join(','));
    const extra = Object.keys(ws).filter(k => k[0] !== '!' && !(k in wo));
    ok(extra.length === 0 && keys.filter(k => /^U\d+$/.test(k)).length === 7 && keys.filter(k => /^[A-T]\d+$/.test(k)).length + 7 === keys.length, tag + '：装订状态只占 U 列（第 2～8 行 7 格），其余全在样表 A–T');
    ok(JSON.stringify(wo['!merges']) === JSON.stringify(ws['!merges']), tag + '：合并区域不变');
    ok(wo['!ref'] === 'A1:U9' && ws['!ref'] === 'A1:U9', tag + '：范围 ' + wo['!ref'] + ' → ' + ws['!ref']);
    ok(ws.U4 && ws.U4.v === '装订状态', tag + '：表头在最后一列 U4「装订状态」');
    ok(Array.from({ length: 20 }, (_x, i) => i).every(i => { const a = C.XLSX.utils.encode_cell({ r: 3, c: i }); return ws[a].v === tpl[a].v; }), tag + '：样表 20 个表头字一个没改、顺序不变');
    ok(ws.A8 && ws.A8.v === '合计' && !ws.U8.v, tag + '：合计行不变，U 列合计格留空');
  }
  if (ok.bad()) { console.log('❌ d1170 失败 ' + ok.bad()); process.exit(1); } console.log('✅ d1170 通过');
})();
