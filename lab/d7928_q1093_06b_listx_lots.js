// 问1093-06 退回一（问887）：库存导出（listx 库存表）同规格不同批次逐批列出：入库日、入库单号、剩余吨、采购价、库龄；规格行留合计；
//   采购价走先进先出；库管版不出价、单号库龄照出；没取到价的批次「待核」；不加均价；用户截图的老四列表头不再出现。
// 反证 MUT=1：把批次行去掉（模拟老样子），应变红。
const path = require('path'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const MUT = process.env.MUT === '1';
if (MUT) {
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) {
    if (!/export[\\/]listx\.js$/.test(filename)) return js(mod, filename);
    const t = require('fs').readFileSync(filename, 'utf8').replace('lotsOf(k).forEach(', '[].forEach(');
    mod._compile(t, filename);
  };
}
const C = require('./d1870_common'); const { seed, sheet, S, sh } = C; let nn = 0; const ok = (c, m) => C.ok('v' + (++nn), c, m);
const ex = { type: 'listx', kind: 'inventory' };
const lot = (id, code, d, w, price) => ({ _id: id, code, mode: 'in', voided: false, date: sh(d), party: '建龙供应商甲', truck: '晋M0' + id, createTime: new Date(Date.now() - 7200000), totalWeight: w, totalPieces: 1,
  settleStatus: 'settled', items: [{ spec: C.SPEC, weight: w, pieces: 1, settled: true, costPrice: price, costAmount: price * w }] });
(async () => {
  console.log('\n【d7928】问1093-06 退回一 库存导出分批' + (MUT ? '（反证）' : ''));
  // 种子：RK-G1 1t@3122、RK-G2 10t@3100（同日 -3），另加更早的 RK-G0 5t@3000（-8）；三张出库各 1t 先吃最早的批
  seed(); S.orders.push(lot('i0', 'RK-G0', -8, 5, 3000));
  const r = await sheet('b', ex), rows = r.rows || [];
  const head = rows[1] || [];
  ok(!r.err && ['规格', '入库日', '入库单号', '剩余吨', '采购价（元/吨）', '库龄（天）', '在库吨'].every(h => head.indexOf(h) >= 0), '领导版表头有入库日、入库单号、剩余吨、采购价、库龄' + (r.err ? '：' + r.err : ''));
  ok(JSON.stringify(head) !== JSON.stringify(['规格', '在库吨', '超卖吨', '待核吨', '在库成本（元）']) && head.indexOf('均价') < 0 && !head.some(h => /均价/.test(String(h))), '用户截图那四列的老表头不再出现，也没有均价列');
  const si = rows.findIndex(x => x[0] === C.SPEC), bat = []; for (let i = si + 1; si >= 0 && i < rows.length && rows[i][0] === '' && rows[i][2]; i++) bat.push(rows[i]);   // 规格行下面连着的批次行
  ok(bat.length === 3, '同规格三批逐批列出（RK-G0/G1/G2），不是一行混在一起：' + JSON.stringify(bat));
  const g0 = bat.find(x => x[2] === 'RK-G0'), g1 = bat.find(x => x[2] === 'RK-G1'), g2 = bat.find(x => x[2] === 'RK-G2');
  ok(g0 && g0[3] === 2 && g0[4] === 3000 && g0[5] === 8, '最早批 RK-G0 先出：剩余 2 吨、采购价 3000、库龄 8 天：' + JSON.stringify(g0));
  ok(g1 && g1[3] === 1 && g1[4] === 3122 && g1[5] === 3 && g2 && g2[3] === 10 && g2[4] === 3100, '后两批：RK-G1 剩 1 吨 3122、RK-G2 剩 10 吨 3100，库龄 3 天');
  ok(bat.every(x => x[1] && x[1] < '2100'), '每批有入库日');
  const spec = rows.find(x => x[0] === C.SPEC);
  ok(spec && spec[6] === 13 && rows.some(x => x[0] === '合计'), '规格行保留合计：在库 13 吨，末行有合计');
  // 库管：不出价，单号、库龄照出
  seed(); S.orders.push(lot('i0', 'RK-G0', -8, 5, 3000));
  const k = await sheet('k', ex), kr = k.rows || [];
  ok(!k.err && kr[1].indexOf('入库单号') >= 0 && kr[1].indexOf('库龄（天）') >= 0 && !/采购价|成本|3000|3100|3122/.test(k.txt), '库管版：有入库单号、库龄，没有采购价、成本、价格数');
  ok(kr.some(x => x[2] === 'RK-G0' && x[4] === 8), '库管版批次行：单号 RK-G0、库龄 8 天');
  // 业务经理（只有自己的出库）：批次走全库先进先出
  seed(); S.orders.push(lot('i0', 'RK-G0', -8, 5, 3000));
  const s = await sheet('s', ex), sr = s.rows || [];
  ok(!s.err && sr.some(x => x[2] === 'RK-G0' && x[4] === 3000 || x[2] === 'RK-G2' && x[4] === 3100), '业务经理版：批次也按全库先进先出列出，价不乱');
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/listx.js'), 'utf8');
  ok(/priced \? \(L\.est \? n2\(L\.unit\) \+ '（暂估）' : n2\(L\.unit\)\) : '—'/.test(src) && !/priced \? \(L\.est[^\n]*'待核'/.test(src), '取不到价的批次单价印「—」（问1166 全站不显待核），不编数、不印待核');
  C.done('d7928');
})();
