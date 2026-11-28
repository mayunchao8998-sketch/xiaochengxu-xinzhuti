// d1450 · 2026-10-10 F2 A1：导出台账／收发存的规格分桶键＝App 的 specKey，同一堆货不拆行；specKey 补识别「×9m」「×12M」。
// 样本：同批 Φ12 写法「Φ12×9000」「Φ12×9米」「Φ12×9m」「φ12x9000」各入库若干，台账（公司领导导出）应只有 1 行 Φ12、期末结存＝总和；收发存同。
// App 侧：specKey 对旧写法（Φ/Ф、×/x/х、全角、空格、mm、×9米）合并结果不变，只多并入小写／大写 m。
// 用法：node lab/d1450_f2_a1_export_speckey.js
const XLSX = require('xlsx-js-style');
const { load, stub, S, as } = require('./load');
const exFn = load('cloudfunctions/export/index.js', { drop: [require('./load').FORMAL_OFF] });
const { specKey } = require('../miniprogram/utils/speckey.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const files = {};
stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const read = r => { const wb = XLSX.read(files[String(r.fileID || '').replace('cloud://lab/', '')], { type: 'buffer' }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); };
(async () => {
  // specKey 手算
  const same = ['Φ12×9000', 'Ф12×9000', 'φ12x9000', 'Φ12×9米', 'Φ12×9m', 'Φ12×9M', 'Φ12×9000mm', 'Φ１２×９０００', 'Φ12 × 9000', 'Φ12*9000'];
  ok(new Set(same.map(specKey)).size === 1, 'specKey：十种写法（含小写 9m、大写 9M）同一个键：' + [...new Set(same.map(specKey))].join(','));
  ok(specKey('Φ12×12m') === 'Φ12×12000' && specKey('Φ12×12米') === 'Φ12×12000', 'specKey：×12m / ×12米 → ×12000');
  ok(specKey('Φ12×12000') === 'Φ12×12000' && specKey('Φ12') === 'Φ12' && specKey('盘螺Φ8') === '盘螺Φ8', 'specKey：已有正常写法不变（×12000、Φ12、盘螺Φ8）');
  ok(specKey(specKey('Φ12×9m')) === specKey('Φ12×9m'), 'specKey 幂等');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' }];
  S.prices = [{ _id: 'p1', date: '2026-09-07', spread: 103, createTime: '2026-09-07T01:00:00Z', items: [{ diameter: 12, category: '螺纹钢', mill: 3200 }] }];
  const inn = (id, d, spec, w) => ({ _id: id, code: id, mode: 'in', date: d, voided: false, party: '山西建龙', items: [{ spec, weight: w, pieces: 1, settled: true, costPrice: 3000, costAmount: w * 3000 }] });
  S.orders = [inn('I1', '2026-09-03', 'Φ12×9000', 10), inn('I2', '2026-09-04', 'Φ12×9米', 5), inn('I3', '2026-09-05', 'Φ12×9m', 3), inn('I4', '2026-09-06', 'φ12x9000', 2),
    { _id: 'O1', code: 'O1', mode: 'out', wbConfirmed: true, date: '2026-09-08', voided: false, party: '客户', items: [{ spec: 'Φ12×9M', weight: 4, pieces: 1, salePrice: 3500, saleAmount: 14000 }] }];
  as('o-b');
  const r = await exFn.main({ type: 'ledger', start: '2026-09-01', end: '2026-09-30' });
  const rows = read(r).filter(x => /^Φ12/.test(String(x[1])));
  ok(r.ok && rows.length === 1, '台账：Φ12 只有 1 行（实得 ' + rows.length + ' 行：' + rows.map(x => x[1]).join(' / ') + '）');
  const lr = rows[0] || [];
  ok(lr[3] === 20 && lr[5] === 4 && lr[6] === 16, '台账：本期入库 10+5+3+2=20、出库 4、期末 16（得 ' + lr[3] + '/' + lr[5] + '/' + lr[6] + '）');
  const sfc = exFn._t.sfcRows(S.orders, [], '2026-09-01', '2026-09-30');
  const sr = sfc.rows.filter(x => /^Φ12/.test(x.spec));
  ok(sr.length === 4 && sr.reduce((a, x) => a + x.closeW, 0) === 16 && !Object.keys(sfc.over).length, '收发存：四车各一行、期末合计 16 吨，出库（写「×9M」）扣得到，无「超出」：' + JSON.stringify(sfc.over));
  console.log(bad ? '❌ d1450 ' + bad + ' 项不过' : '✅ d1450 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
