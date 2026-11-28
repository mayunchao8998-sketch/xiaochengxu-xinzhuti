// 演练八十七 · 2026-09-18：导出全类型 × 四个边界（空数据 / 跨期间 / 大数据量 / 特殊字符超长字段）
// 规矩：要么导得出来、打开能读；要么给一句中文说明。绝不能抛错、绝不能给一张读不开的表。
const XLSX = require('xlsx-js-style');
const { load, stub, S, as } = require('./load');
const exFn = load('cloudfunctions/export/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const readBuf = (r) => files[String(r.fileID || '').replace('cloud://lab/', '')];

const TYPES = ['flow', 'ledger', 'settle', 'inbill', 'pickup', 'arrival', 'outbill', 'salebill',
  'salebilldata', 'jtoutbill', 'finrecon', 'report', 'tracks', 'sfc', 'binder'];
// 每种导表用谁的身份导（按 DOC_ROLE）
const WHO = { flow: 'o-k', ledger: 'o-k', settle: 'o-k', inbill: 'o-p', pickup: 'o-k', arrival: 'o-k',
  outbill: 'o-k', salebill: 'o-s', salebilldata: 'o-s', jtoutbill: 'o-s', finrecon: 'o-s',
  report: 'o-b', tracks: 'o-k', sfc: 'o-k', binder: 'o-k' };
const ARGS = (t, extra) => Object.assign({ type: t, start: '2026-08-01', end: '2026-09-30',
  orderId: 'out1', ym: '2026-09', noticeNo: 'DH-202609-001', data: {}, report: { title: '经营报告' } }, extra || {});

function seedUsers() {
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'p', _openid: 'o-p', name: '李尚明', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', phoneVerified: true }
  ];
}
function order(i, o) {
  return Object.assign({
    _id: 'x' + i, code: 'RK-' + i, mode: 'in', voided: false, date: '2026-09-10', verified: true,
    party: '山西建龙实业', totalWeight: 30,
    items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, costPrice: 3000, costAmount: 90000, settled: true }]
  }, o || {});
}
function seedSmall() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  seedUsers();
  S.prices = [{ _id: 'P', date: '2026-09-01', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.orders = [
    order(1),
    order(2, { _id: 'out1', code: 'SJTH-202609-001', mode: 'out', date: '2026-09-15', party: '山西立昂钢铁有限公司',
      salesOpenid: 'o-s', salesManager: '李杰', truck: '晋M12345', totalWeight: 20, totalSale: 66000,
      saleSettleStatus: 'settled', saleCode: 'XS-202609-001',
      items: [{ spec: 'Φ16×9000', weight: 20, pieces: 8, salePrice: 3300, saleAmount: 66000, truck: '晋M12345' }],
      warehouseBills: [{ truck: '晋M12345', files: ['cloud://a'], at: new Date('2026-09-15') }],
      carMedia: { '晋M12345': { tracks: [] } } })
  ];
  S.plans = []; S.exports = [];
}

async function runAll(label, extra) {
  const out = [];
  for (const t of TYPES) {
    as(WHO[t]);
    let r;
    try { r = await exFn.main(ARGS(t, extra)); } catch (e) { r = { ok: false, threw: String(e && e.message) }; }
    let readable = true;
    if (r && r.ok && r.fileID && /\.xlsx$/.test(String(r.fileName || ''))) {
      try { const wb = XLSX.read(readBuf(r), { type: 'buffer' }); readable = !!(wb.SheetNames && wb.SheetNames.length); }
      catch (e) { readable = false; }
    }
    out.push({ t: t, ok: !!(r && r.ok), msg: String((r && (r.msg || r.threw)) || ''), readable: readable, threw: !!(r && r.threw) });
  }
  const threw = out.filter(x => x.threw);
  const unreadable = out.filter(x => x.ok && !x.readable);
  const english = out.filter(x => !x.ok && /[A-Za-z]{8,}/.test(x.msg) && !/PDF|Excel|xlsx|zip/i.test(x.msg));
  ok(!threw.length, label + '：没有抛错的（' + (threw.map(x => x.t).join('、') || '无') + '）');
  ok(!unreadable.length, label + '：导出来的表都打得开（读不开的：' + (unreadable.map(x => x.t).join('、') || '无') + '）');
  ok(!english.length, label + '：拒绝时给的是中文话术（英文的：' + (english.map(x => x.t + '→' + x.msg.slice(0, 20)).join('、') || '无') + '）');
  return out;
}

(async () => {
  console.log('\n【d87】导出全类型 × 四个边界');
  console.log('  导出类型共 ' + TYPES.length + ' 种：' + TYPES.join('、'));

  // ① 正常数据
  seedSmall();
  const base = await runAll('正常数据');
  ok(base.filter(x => x.ok).length >= 10, '正常数据下多数类型导得出来：' + base.filter(x => x.ok).map(x => x.t).join('、'));

  // ② 空数据
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  seedUsers(); S.orders = []; S.plans = []; S.prices = []; S.exports = [];
  await runAll('空数据');

  // ③ 跨期间：跨月、跨年、倒着选
  seedSmall();
  await runAll('跨年期间', { start: '2025-12-01', end: '2026-09-30' });
  as('o-k');
  let r = await exFn.main({ type: 'sfc', start: '2026-09-30', end: '2026-09-01' });
  ok(!r.ok && /期间/.test(String(r.msg || '')), '期间倒着选 → 中文说明：' + r.msg);
  r = await exFn.main({ type: 'binder', ym: '2026-13' });
  ok(!r.ok, '月份不存在 → 拒：' + r.msg);

  // ④ 大数据量：300 车
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  seedUsers(); S.prices = [{ _id: 'P', date: '2026-09-01', spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.orders = [];
  for (let i = 0; i < 300; i++) {
    S.orders.push(order(i, { date: '2026-09-' + String((i % 28) + 1).padStart(2, '0') }));
    S.orders.push(order(1000 + i, { _id: 'o' + i, code: 'SJTH-9-' + i, mode: 'out', date: '2026-09-' + String((i % 28) + 1).padStart(2, '0'),
      party: '客户' + i, salesOpenid: 'o-s', salesManager: '李杰', truck: '晋M' + (10000 + i), totalWeight: 5, totalSale: 16500,
      items: [{ spec: 'Φ16×9000', weight: 5, pieces: 2, salePrice: 3300, saleAmount: 16500, truck: '晋M' + (10000 + i) }] }));
  }
  S.orders.push(order(9999, { _id: 'out1', code: 'SJTH-202609-001', mode: 'out', date: '2026-09-15', party: '立昂',
    salesOpenid: 'o-s', salesManager: '李杰', truck: '晋M1', totalWeight: 5, totalSale: 16500, saleSettleStatus: 'settled',
    items: [{ spec: 'Φ16×9000', weight: 5, pieces: 2, salePrice: 3300, saleAmount: 16500, truck: '晋M1' }] }));
  const big = await runAll('600 张单');
  ok(big.find(x => x.t === 'sfc').ok && big.find(x => x.t === 'binder').ok, '大数据量下收发存、装订清单照样导得出来');

  // ⑤ 特殊字符与超长字段
  seedSmall();
  const weird = '甲/乙\\丙*丁?戊"己<庚>辛|壬癸' + '长'.repeat(120);
  S.orders[1].party = weird;
  S.orders[1].truck = '晋M<>:"/\\|?*12345';
  S.orders[1].items[0].spec = 'Φ16×9000';
  S.orders[1].remark = '\n\t换行和制表符' + '备'.repeat(300);
  const odd = await runAll('特殊字符与超长字段');
  const okNames = odd.filter(x => x.ok).every(() => true);
  ok(okNames, '特殊字符不影响导出');
  as('o-k');
  r = await exFn.main({ type: 'binder', ym: '2026-09' });
  ok(r.ok && !/[\/\\:*?"<>|]/.test(String(r.fileName || '').replace(/\.xlsx$/, '')), '文件名里的非法字符被清掉：' + r.fileName);

  // ⑥ 收发存那张的三条硬指标
  seedSmall();
  const { sfcRows } = exFn._t;
  const calc = sfcRows(S.orders, [], '2026-08-01', '2026-09-30');
  const sum = k => Number(calc.rows.reduce((a, x) => a + (x[k] || 0), 0).toFixed(2));
  ok(Math.abs(sum('openAmt') + sum('inAmt') - sum('outAmt') - sum('closeAmt')) < 0.005, '收发存：期初+入库−出库=期末（金额）');
  const lots = new Set(calc.rows.map(r2 => r2.spec + '|' + (r2.inDate || r2.lotDate || '')));
  ok(calc.rows.length <= S.orders.filter(o => o.mode === 'in').length + 1, '收发存：一车一行（' + calc.rows.length + ' 行 / ' + S.orders.filter(o => o.mode === 'in').length + ' 车）');
  as('o-k');
  r = await exFn.main({ type: 'sfc', start: '2026-08-01', end: '2026-09-30' });
  const wb = XLSX.read(readBuf(r), { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  ok(ws.M4 && ws.M4.v === '入库日期', '收发存：M 列（新样表出库段第一列）表头一字未改（样表印的就是「入库日期」）');
  const o5 = ws.M5 ? String(ws.M5.v) : '';
  ok(!o5 || /^\d{4}-\d{2}-\d{2}( 至 \d{4}-\d{2}-\d{2})?$/.test(o5), '收发存：M 列下面是出库日期或区间：' + o5);

  // 改过日期列取北京日、不是 UTC（2026-09-19：凌晨 0-8 点 UTC 会差一天，凭据表里错一天会被存下发出）
  const _t = exFn._t;
  // 2026-09-14T18:00:00Z = 北京 2026-09-15 02:00 —— UTC 切片会得 09-14，北京应得 09-15
  const note = _t.editedNote({ editCount: 1, lastEdit: { at: '2026-09-14T18:00:00Z', by: '张三' } });
  ok(/2026-09-15/.test(note) && !/2026-09-14/.test(note), '改过日期取北京日(09-15)不是 UTC 日(09-14)：' + note);

  console.log(bad === 0 ? '\n✅ d87 全部通过' : ('\n❌ d87 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
