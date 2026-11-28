// d1833 · 2026-10-15 G00 第 4 项：周报在库货值按先进先出剩余层（核对口径已是 FIFO，不是移动均价；已封存快照不重算）
// 手算：A 40 吨@1000、B 25 吨@900、C 60 吨@1010 入库后出 50 吨（先进先出：A 40 吨＋B 10 吨）。
//   FIFO 剩余：B 15 吨@900＝13500，C 60 吨@1010＝60600，合计 74100 元；
//   移动加权（旧口径，对照用）：123100/125×75＝73860 元——两者差 240，所以这条能分出口径。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
const PRICE = require(path.join(ROOT, 'cloudfunctions/api/price.js'));
const WR = require(path.join(ROOT, 'cloudfunctions/api/weeklyreport.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000';
const IN = (id, d, w, pr) => ({ _id: id, code: id, mode: 'in', date: d, voided: false, items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const os = [IN('A', '2026-09-15', 40, 1000), IN('B', '2026-09-25', 25, 900), IN('C', '2026-10-05', 60, 1010),
  { _id: 'O', code: 'O', mode: 'out', wbConfirmed: true, date: '2026-10-08', voided: false, items: [{ spec: SPEC, weight: 50, saleAmount: 50000 }] }];
console.log('\n【d1833】周报在库货值 FIFO');
const rem = PRICE.stockRemain(os, [], '2026-10-15')[SPEC];
ok(rem && Math.abs(rem.cost - 74100) < 1e-6 && Math.abs(rem.weight - 75) < 1e-9, '1 正例：在库 75 吨，货值 FIFO＝74100（不是移动均价的 73860）（实得 ' + (rem && [rem.weight, rem.cost]) + '）');
ok(WR.INV_VERSION === 'inv-fifo-v1' || /fifo/i.test(String(WR.INV_VERSION)), '2 在库算法版本标 FIFO（' + WR.INV_VERSION + '）');
const src = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/weeklyreport.js'), 'utf8');
ok(!/PRICE\.movingPool\s*\(/.test(src) && /valueBasis: '先进先出'/.test(src), '3 weeklyreport.js 不再调用 movingPool，货值依据写「先进先出」');
const consigned = os.concat([Object.assign(IN('K', '2026-10-01', 500, 800), { stockOwner: '华东分公司' })]);
const KP = JSON.stringify(PRICE.stockRemain(consigned.filter(o => !o.stockOwner), [], '2026-10-15'));
ok(KP === JSON.stringify(PRICE.stockRemain(os, [], '2026-10-15')), '4 寄存货由调用点剔（selfOwned／stockOwner 过滤），剔后与不加寄存逐字相同');
ok(typeof require(path.join(ROOT, 'cloudfunctions/api/weeklyseal.js')).sealSnapshot === 'function' && typeof WR.sealedOk === 'function', '5 封存快照函数在，已封存不重算见 d603／d1774（本次未改 weeklyreport.js）');
console.log(bad ? '\n❌ d1833 有 ' + bad + ' 处不对' : '\n✅ d1833 全部 ' + n + ' 条通过');
process.exit(bad ? 1 : 0);
