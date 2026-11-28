// d3654 问094-6-26：api 与 ai 两份周报计算文件逐字节相同（不含任何写库代码）；同一份数据两边算出的暂估吨、暂估层剩余在库吨、四数逐项相等。
//   封存写库（sealSnapshot／sealLastFullWeek）只在 api/weeklyseal.js，ai 不拿。反证：在 ai 一侧改一行，必须红。
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const API = 'cloudfunctions/api/', AI = 'cloudfunctions/ai/';
let n = 0;
const ok = (c, m) => { n++; assert(c, m); console.log('PASS', m); };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const { ADM, E, H, deps, estOf } = require('./q094_est_fixture.js');

const view = async W => {   // 两边各算一遍：公司级、电商、华东，取暂估两个数和四数
  const o = {};
  for (const [k, a] of [['adm', ADM], ['E', E], ['H', H]]) {
    const r = await W.serve(a, { period: { kind: 'week' } }, deps()), b = estOf(r);
    o[k] = { ready: r.ready, four: [r.summary.quantityMilli, r.summary.saleFen, r.summary.cogsFen, r.summary.grossFen], estimated: b && b.quantityMilli, estInStock: b && b.estInStockMilli };
  }
  return o;
};
(async () => {
  const same = f => Buffer.compare(fs.readFileSync(path.join(ROOT, API + f)), fs.readFileSync(path.join(ROOT, AI + f))) === 0;
  ['weeklyreport.js', 'weekly_sources.js', 'fifo.js', 'price.js'].forEach(f => ok(same(f), 'cmp：api 与 ai 的 ' + f + ' 逐字节相同'));
  ['cloudfunctions/api/weeklyreport.js', 'cloudfunctions/ai/weeklyreport.js'].forEach(f => {
    const s = rd(f);
    ok(!/sealSnapshot|sealLastFullWeek|backfillScrub|collection\(|\bdb\.|\.add\(\s*\{\s*data/.test(s), f + ' 不含任何写库代码');
  });
  ok(/sealSnapshot/.test(rd(API + 'weeklyseal.js')) && !fs.existsSync(path.join(ROOT, AI + 'weeklyseal.js')), '封存写库只在 api/weeklyseal.js，ai 目录没有这个文件');
  const A = require('../' + API + 'weeklyreport.js'), B = require('../' + AI + 'weeklyreport.js');
  const va = await view(A), vb = await view(B);
// 问1081-37 后续：以下期望都是夹具原始单据手工推出的数（自营账暂估吨 8.000、暂估层剩余 10.000、建投物贸用户剩余 0；推演过程见 d3652 头部注释），夹具新增的集采寄存账两张单不进自营账，所以这些数不变
  ok(va.adm.estimated === 8000 && va.adm.estInStock === 10000, '夹具有效：公司级暂估吨 8.000、剩余在库 10.000（实得 ' + va.adm.estimated + '／' + va.adm.estInStock + '）');
  ['adm', 'E', 'H'].forEach(k => {
    ok(va[k].estimated === vb[k].estimated, k + '：暂估吨两边相等（' + va[k].estimated + '）');
    ok(va[k].estInStock === vb[k].estInStock, k + '：暂估层剩余在库吨两边相等（' + va[k].estInStock + '）');
    ok(JSON.stringify(va[k].four) === JSON.stringify(vb[k].four), k + '：四数（出库吨、销售额、成本、毛利）两边逐项相等（' + va[k].four.join('／') + '）');
  });
  // 反证：ai 一侧改一行
  const tmps = []; process.on('exit', () => tmps.forEach(f => { try { fs.unlinkSync(f); } catch (x) {} }));
  const mut = (from, to) => {
    const s = rd(AI + 'weeklyreport.js'); assert(s.includes(from), '反证锚点没找到：' + from);
    const tmp = path.join(ROOT, AI, '_d3654_weeklyreport.js'); fs.writeFileSync(tmp, s.split(from).join(to)); tmps.push(tmp); delete require.cache[tmp]; return { tmp, mod: require(tmp), text: s.split(from).join(to) };
  };
  const m1 = mut('.filter(a => a.est && FIFO.okKind(a.kind)).reduce(', '.filter(a => true).reduce(');
  ok(Buffer.compare(Buffer.from(m1.text), fs.readFileSync(path.join(ROOT, API + 'weeklyreport.js'))) !== 0, '反证：ai 侧改一行后 cmp 不再相同（会红）');
  const vm = await view(m1.mod);
  ok(vm.adm.estimated !== va.adm.estimated, '反证：ai 侧把暂估吨改成全分配后，暂估吨与 api 不等（' + vm.adm.estimated + ' ≠ ' + va.adm.estimated + '）');
  const m2 = mut('FIFO.fifoLayerLeft(R).filter(L => L.est && L.left > 0 &&', 'FIFO.fifoLayerLeft(R).filter(L => L.left > 0 &&');
  const vm2 = await view(m2.mod);
  ok(vm2.adm.estInStock !== va.adm.estInStock, '反证：ai 侧把剩余在库吨改成含已结算层后，与 api 不等（' + vm2.adm.estInStock + ' ≠ ' + va.adm.estInStock + '）');
  console.log('d3654 通过 ' + n + ' 条（含反证）');
})().catch(e => { console.error(e); process.exit(1); });
