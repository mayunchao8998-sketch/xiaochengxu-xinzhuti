// d479 · 2026-09-29 代码：财务对账表（-财务）入库价按实际消耗批次取（审核派 docs/派活-财务表入库价取批修正-20260929.md，用户令）
// 事故：XS-202609-034 Φ20 售 3000，入库两批 08-29@2932、09-22@2962 各 35.266 吨；老规则「不亏的里挑最老」不看剩余量，
//   08-29 那批早被先前的出库拉完了，表上还写 2932（应 2962）；Φ25 同样。
// 新规则：先进先出（和经营报告批次涨跌同一份 batchLots 分配）→ 本单分到哪批取哪批；跨批拆两行（备注「N 吨 X 日批」）；
//   批次无价、同日先后不明、此前结存不够 → 那部分留空标待核，不估价；亏不亏只标不选。直发取本单自己的采购价。
// 跑的是 export 云函数真本 finReconRows（桩库），另核 dailyExportMail 镜像逐字一致、saleBillRows（客户版）没动。
// 反证（临时副本改坏，子进程重跑）：N1 改回「最老不亏」→ a1、c1 红；N2 不拆行（整行取第一批）→ c1、d1 红；N3 超卖拿最后一批价顶 → d1 红。
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), Module = require('module'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { stub, ROOT, S } = require('./load');
const CHILD = process.env.D479_CHILD === '1';
const EXP = process.env.D479_EXP || path.join(ROOT, 'cloudfunctions/export/index.js');
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

function loadT(file, names) {
  const src = fs.readFileSync(file, 'utf8') + '\n;module.exports.__T = {' + names.map(n => n + ': (typeof ' + n + " !== 'undefined' ? " + n + ' : null)').join(', ') + '};';
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([path.join(__dirname, 'node_modules')]);
  const req = id => (id === 'wx-server-sdk' ? stub : (id === 'jszip' || id === 'nodemailer') ? {} : m.require(id));
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports.__T;
}

const IN = (id, code, date, spec, w, p) => ({ _id: id, code, mode: 'in', date, items: [{ spec, weight: w, settled: p > 0, costPrice: p, costAmount: p > 0 ? +(w * p).toFixed(2) : 0 }] });
const OUT = (id, code, date, spec, w, x) => Object.assign({ _id: id, code, mode: 'out', wxStatus: 'done', date, items: [{ spec, weight: w, salePrice: 3000 }] }, x || {});
const F20 = 'Φ20×12000', F25 = 'Φ25×12000';
const ORDER = { _id: 'o34', code: 'XS-202609-034', mode: 'out', wxStatus: 'done', date: '2026-09-25', saleSettleStatus: 'settled',
  items: [{ spec: F20, weight: 10.076, salePrice: 3000, pieces: 8 }, { spec: F25, weight: 7.2, salePrice: 3000, pieces: 4 }] };
const BASE = () => [IN('i1', 'RK-0829', '2026-08-29', F20, 35.266, 2932), IN('i2', 'RK-0922', '2026-09-22', F20, 35.266, 2962),
  IN('i3', 'RK-0829B', '2026-08-29', F25, 30, 2942), IN('i4', 'RK-0922B', '2026-09-22', F25, 30, 2972)];

async function main() {
  const EX = loadT(EXP, ['finReconRows', 'saleBillRows']);
  const run = async (orders, order) => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.prices = []; S.orders = orders; return EX.finReconRows(order || ORDER); };
  const of = (rows, sp) => rows.filter(r => r.spec.indexOf('Φ' + sp) >= 0);
  const txt = rs => rs.map(r => r.weight + '@' + (r.base === null ? '空' : r.base) + '「' + r.note + '」').join(' ＋ ');

  console.log('\n① 样例 XS-202609-034：先前已出 ≥35.266 吨（08-29 那批出完）');
  let rows = await run(BASE().concat([OUT('p1', 'XS-202609-020', '2026-09-10', F20, 35.266), OUT('p2', 'XS-202609-021', '2026-09-10', F25, 30)]));
  const a20 = of(rows, 20), a25 = of(rows, 25);
  ok('a1', a20.length === 1 && a20[0].base === 2962 && a20[0].weight === 10.076 && a20[0].amtTax === +(10.076 * 2962).toFixed(2) && /2026-09-22/.test(a20[0].note),
    'Φ20 本单 10.076 吨 → 2962（09-22 批）：' + txt(a20));
  ok('a2', a25.length === 1 && a25[0].base === 2972, 'Φ25 同理 → 2972（不是 2942）：' + txt(a25));
  ok('a3', rows.map(r => r.no).join() === '1,2' && a25[0].fee === 0 && a25[0].freight === 0 && a25[0].priceTax === 2972, '序号连续、加价运费 0、标准单价＝入库价');
  const lo = BASE(); lo[1] = IN('i2', 'RK-0922', '2026-09-22', F20, 35.266, 3050);
  const l20 = of(await run(lo.concat([OUT('p1', 'XS-202609-020', '2026-09-10', F20, 35.266)])), 20);
  ok('a4', !/亏损/.test(a20[0].note) && l20.length === 1 && l20[0].base === 3050 && /亏损/.test(l20[0].note), '亏不亏不参与选批只标备注：该批 3050＞售 3000 仍取它、标亏损（' + (l20[0] || {}).note + '）');

  console.log('\n② 此前没出过 → 取最老那批');
  rows = await run(BASE());
  ok('b1', of(rows, 20).length === 1 && of(rows, 20)[0].base === 2932, 'Φ20 → 2932：' + txt(of(rows, 20)));

  console.log('\n③ 本单跨两批 → 拆两行');
  rows = await run(BASE().concat([OUT('p1', 'XS-202609-020', '2026-09-24', F20, 30)]));
  const c = of(rows, 20);
  ok('c1', c.length === 2 && c[0].weight === 5.266 && c[0].base === 2932 && c[1].weight === 4.81 && c[1].base === 2962
    && /^5\.266 吨 2026-08-29 日批/.test(c[0].note) && /^4\.81 吨 2026-09-22 日批/.test(c[1].note) && rows.map(r => r.no).join() === '1,2,3',
    '5.266@2932 ＋ 4.81@2962，备注「N 吨 X 日批」，序号 1～3：' + txt(c));
  ok('c2', Math.abs(c.reduce((s, r) => s + r.weight, 0) - 10.076) < 0.0005, '拆后吨数合计仍 10.076');

  console.log('\n④ 超卖 / 无价 / 同日 / 作废 → 待核不估价');
  rows = await run(BASE().concat([OUT('p1', 'XS-202609-020', '2026-09-24', F20, 65)]));
  const d = of(rows, 20);
  ok('d1', d.length === 2 && d[0].base === 2962 && d[0].weight === 5.532 && d[1].base === null && d[1].amtTax === 0 && d[1].weight === 4.544 && /此前入库结存不够/.test(d[1].note) && !/待核/.test(d[1].note),   // 问1166 旧：/待核：此前入库结存不够/（note 前缀「待核：」已去，只写缺项原因）
   
    '结存只剩 5.532 → 5.532@2962 ＋ 4.544 留空待核：' + txt(d));
  const nop = BASE(); nop[1] = IN('i2', 'RK-0922', '2026-09-22', F20, 35.266, 0);
  rows = await run(nop.concat([OUT('p1', 'XS-202609-020', '2026-09-10', F20, 35.266)]));
  ok('d2', of(rows, 20).length === 1 && of(rows, 20)[0].base === null && /这批取不到入库价/.test(of(rows, 20)[0].note) && !/待核/.test(of(rows, 20)[0].note),   // 问1166 旧：/待核：这批取不到入库价/
    '分到的批没价（未结算、当日无指导价）→ 留空待核：' + txt(of(rows, 20)));
  const same = [IN('i1', 'RK-0925', '2026-09-25', F20, 35.266, 2932)];
  rows = await run(same);
  ok('d3', of(rows, 20)[0].base === null && /同日入库先后不明/.test(of(rows, 20)[0].note), '只有同日入库 → 待核（D25 同日先后不明）：' + txt(of(rows, 20)));
  rows = await run(BASE().concat([OUT('p1', 'XS-202609-020', '2026-09-10', F20, 35.266, { voided: true })]));
  ok('d4', of(rows, 20)[0].base === 2932, '作废的先前出库不占批 → 仍 2932：' + txt(of(rows, 20)));

  console.log('\n⑤ 直发：取本单采购价');
  rows = await run([], { _id: 'z1', code: 'ZF-01', mode: 'direct', date: '2026-09-25', items: [{ spec: F20, weight: 5, salePrice: 3000, settled: true, costPrice: 2950 }] });
  ok('e1', rows.length === 1 && rows[0].base === 2950 && /直发/.test(rows[0].note), '直发 → 本单 2950：' + txt(rows));

  console.log('\n⑥ 镜像与客户版');
  const blk = t => t.slice(t.indexOf('async function finReconRows'), t.indexOf('function sheetJtOutbill'));
  const e = fs.readFileSync(EXP, 'utf8'), m = fs.readFileSync(path.join(ROOT, 'cloudfunctions/dailyExportMail/exportCore.js'), 'utf8');
  ok('f1', CHILD || (blk(e) === blk(m) && blk(e).length > 1000), 'export 与 dailyExportMail 的 finReconRows / finReconSplit 逐字一致');
  const sb = EX.saleBillRows(ORDER);
  ok('f2', sb.length === 2 && sb[0].base === 3000 && sb[0].weight === 10.076, '客户版 saleBillRows 照旧：售价 3000、不拆行');
}

const rep = (a, b) => s => { if (s.indexOf(a) < 0) throw new Error('没找到：' + a.slice(0, 50)); return s.replace(a, b); };
const MUTS = {
  N1: { want: ['a1', 'c1'], f: rep("sp.lots.forEach(function (L) { L.outs.forEach(function (y) { if (y.code === code) a.push({ date: L.inDate, p: (L.costPending || !(L.cost > 0)) ? 0 : L.cost, w: y.w, why: '这批取不到入库价' }); }); });",
    "const ok0 = sp.lots.filter(function (L) { return L.cost > 0 && 3000 - L.cost > 0; }); if (ok0.length) a.push({ date: ok0[0].inDate, p: ok0[0].cost, w: 1e9, why: '' });") },
  N2: { want: ['c1', 'd1'], f: rep('const s = a[0], t = n3v(Math.min(need, s.w));', 'const s = a[0], t = need;') },
  N3: { want: ['d1'], f: rep("if (u.code === code) a.push({ p: 0, w: u.w, why: '此前入库结存不够' });", "if (u.code === code) a.push({ p: sp.lots.length ? sp.lots[sp.lots.length - 1].cost : 0, w: u.w, why: '' });") }
};
function mutate(k) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd479-'));
  const EXD = path.join(ROOT, 'cloudfunctions/export');
  fs.readdirSync(EXD).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(EXD, f), path.join(tmp, f)));
  fs.writeFileSync(path.join(tmp, 'index.js'), MUTS[k].f(fs.readFileSync(EXP, 'utf8')));
  const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D479_CHILD: '1', D479_EXP: path.join(tmp, 'index.js') }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  const out = r.stdout || '';
  return { red: MUTS[k].want.filter(id => out.indexOf('RESULT ' + id + '=0') >= 0), tail: (out + (r.stderr || '')).trim().split('\n').slice(-2).join(' | ') };
}

(async () => {
  console.log('\n【d479】财务对账表入库价按先进先出实际分到的批取');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：改坏后目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length === MUTS[k].want.length ? '' : ' 子进程末行：' + x.tail));
  });
  console.log(bad ? `\n❌ d479 有 ${bad} 处不对` : '\n✅ d479 全部通过');
  process.exit(bad ? 1 : 0);
})();
