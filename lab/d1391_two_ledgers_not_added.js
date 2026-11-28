// d1391 · 10-10 E4路：总清单「二」寄存货「两种账（客户存货＝customer_stock_*、单位寄存货＝unit_stock_*）互不相加」
//   ① 静态：单位寄存货服务层（unitstock*.js）一个字都不碰 customer_stock_*；两套集合名同时出现的云函数文件只有 api/index.js（各走各的入口）与每日导出 exportCore.js（分两张表出，不求和）
//   ② 真 api（v15chain 内存库）：同一规格客户存货 5 吨、单位寄存货账面 100 吨——qCustHeld 只回 5（不是 105），qUnitStockBal 只回 100（不是 105）；
//      改单位寄存货账不动 qCustHeld，改客户存货账不动 qUnitStockBal
//   不断言：页面上两种账怎么摆（规格没写）
// 反证：D1391_MUT=1 单位寄存货服务层里夹带 customer_stock_ledger；2 qCustHeld 把单位寄存货流水也读进来相加
// 用法：node lab/d1391_two_ledgers_not_added.js
const fs = require('fs'), path = require('path'), Module = require('module');
const MUT = Number(process.env.D1391_MUT || 0);
const MUTS = { 1: ['cloudfunctions/api/unitstock.js', [['\n', "\n/*x*/const _leak = 'customer_stock_ledger';\n"]]],
  2: ['cloudfunctions/api/index.js', [["    rows = rows.concat(pg.data || []);\n    if ((pg.data || []).length < 1000) break;\n    if (skip + 1000 >= 50000) { const e = new Error('客户存货读不完')", "    rows = rows.concat(pg.data || []).concat(((await db.collection('unit_stock_ledger').get()).data) || []);\n    if ((pg.data || []).length < 1000) break;\n    if (skip + 1000 >= 50000) { const e = new Error('客户存货读不完')"]]] };
if (MUT) {
  const [fl, pairs] = MUTS[MUT];
  const mut = (f, code) => {
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(fl)) return code;
    let t = String(code); if (t.indexOf('/*D1391*/') >= 0) return code;
    for (const [from, to] of pairs) { if (t.indexOf(from) < 0) { console.log('反证锚点没找到 M' + MUT); process.exit(3); } t = t.replace(from, to); }
    return t + '\n/*D1391*/';
  };
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) { const s = orig.apply(fs, arguments); const u = mut(f, s); return u === s ? s : (enc ? u : Buffer.from(u)); };
  const oc = Module.prototype._compile;
  Module.prototype._compile = function (content, filename) { return oc.call(this, mut(filename, content), filename); };
}
const C = require('./v15chain');
const { S, ok, call, seed, finish } = C;
const SPEC = 'Φ20×9000', UNIT = C.UNIT;
const ROOT = path.join(__dirname, '..', 'cloudfunctions');
const CUST = /customer_stock_(?:bal|jobs|ledger|fixes|diffs)|CUST_STOCK_/, UNITC = /unit_stock_(?:bal|jobs|ledger|fixes|diffs)/;
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.name === 'node_modules' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.js$/.test(e.name) ? [path.join(d, e.name)] : []);
(async () => {
  console.log('\n【d1391】两种账互不相加' + (MUT ? '（反证 M' + MUT + '）' : ''));
  console.log('\n① 静态：哪些文件同时碰两套集合');
  const rel = f => path.relative(path.join(__dirname, '..'), f).replace(/\\/g, '/');
  const files = walk(ROOT);
  const both = files.filter(f => { const t = fs.readFileSync(f, 'utf8'); return CUST.test(t) && UNITC.test(t); }).map(rel).sort();
  const svc = files.filter(f => /api\/unitstock[^/]*\.js$/.test(f.replace(/\\/g, '/')));
  ok(svc.length >= 3, '单位寄存货服务层文件在：' + svc.map(f => path.basename(f)).join('、'));
  svc.forEach(f => ok(!CUST.test(fs.readFileSync(f, 'utf8')), path.basename(f) + ' 不碰 customer_stock_*'));
  ok(JSON.stringify(both) === JSON.stringify(['cloudfunctions/api/index.js', 'cloudfunctions/dailyExportMail/exportCore.js']), '同时碰两套集合的只有 api/index.js 与 exportCore.js（实得 ' + both.join('、') + '）');

  console.log('\n② 真 api：同规格两种账各回各的');
  const US = require('../cloudfunctions/api/unitstock.js'), { specKey } = require('../cloudfunctions/api/speckey');
  const sk = specKey(SPEC);
  seed(s => {
    s.unit_stock_bal = [{ _id: US.balId(UNIT, sk), unit: UNIT, specKey: sk, spec: SPEC, bookPieces: 100, book: 100, reservedPieces: 0, reserved: 0, inTransitPieces: 0, inTransit: 0, frozenPieces: 0, frozen: 0, ver: 1, heldBy: [] }];
    s.unit_stock_ledger = [{ _id: 'ul1', unit: UNIT, direction: 'in', spec: SPEC, pieces: 100, weight: 100 }];
    s.customer_stock_ledger = [{ _id: 'cl1', customerOpenid: 'FAKE_guest', direction: 'in', spec: SPEC, pieces: 5, weight: 5 }];
    s.switches = [{ _id: 'newGate', open: true }];
  });
  // 2026-10-17 审核：B 组 S2（aab144ed）qCustHeld 加 20 秒短缓存；本段直接改库不经接口，每次读前把钟拨过 21 秒，读到的是库里现数
  let skew = 0; const now0 = Date.now;
  const held = async () => { skew += 21000; Date.now = () => now0() + skew; try { const r = await call('FAKE_keeper', { action: 'qCustHeld' }); return r.ok ? r.data : null; } finally { Date.now = now0; } };
  const bal = async () => { const r = await call('FAKE_bossU', { action: 'qUnitStockBal', unit: UNIT, spec: SPEC }); return r.ok ? JSON.stringify(r.data) : null; };
  let h = await held(), b0 = await bal();
  ok(h && h.weight === 5, '客户存货（库管看仓库占用）只有 5 吨：' + (h && h.weight));
  ok(b0 && /"book":100(?!\d)/.test(b0) && !/105/.test(b0), '单位寄存货账面只有 100 吨，不含客户那 5 吨');
  S.unit_stock_bal[0].book = 300; S.unit_stock_bal[0].bookPieces = 300; S.unit_stock_ledger.push({ _id: 'ul2', unit: UNIT, direction: 'in', spec: SPEC, pieces: 200, weight: 200 });
  h = await held();
  ok(h && h.weight === 5, '单位寄存货账改成 300 吨，客户存货仍 5 吨：' + (h && h.weight));
  S.customer_stock_ledger.push({ _id: 'cl2', customerOpenid: 'FAKE_guest', direction: 'in', spec: SPEC, pieces: 7, weight: 7 });
  const b1 = await bal(); h = await held();
  ok(h && h.weight === 12, '客户存货加 7 吨＝12 吨：' + (h && h.weight));
  ok(b1 && /"book":300(?!\d)/.test(b1), '客户存货改了，单位寄存货账面仍 300 吨');
  finish('d1391');
})();
