// d176 · 待办 4.9（L6）客户存货计入仓库实际占用；库房台账对账把客户货单列（2026-09-23）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const settle = load('cloudfunctions/settle/index.js');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };

(async () => {
  console.log('\n【d176】客户存货 × 仓库');
  console.log('\n① 对账：客户货那几车单列，不进差额');
  const jobs = [
    { _id: 'j1', code: 'KC-1', direction: 'in', status: 'completed', truck: '晋LA 0446', company: '山西立昂钢铁有限公司', wxUploadTime: new Date('2026-09-19T03:00:00Z') },
    { _id: 'j2', code: 'KC-2', direction: 'out', status: 'completed', truck: '晋M05377', company: '山西立昂钢铁有限公司', wxUploadTime: new Date('2026-09-10T03:00:00Z') }
  ];
  const inRows = [
    { date: '2026-09-20', truck: '晋LA0446', spec: 'Φ14×9000', pieces: 9, weight: 23.427 },   // 客户货：车号一致（空格不同）、前后 3 天内
    { date: '2026-09-20', truck: '晋LC4355', spec: 'Φ28×12000', pieces: 10, weight: 28.004 }  // 公司货
  ];
  let sp = settle.__splitCustLedger(inRows, jobs, 'in');
  ok(sp.hit.length === 1 && sp.hit[0].code === 'KC-1' && sp.rest.length === 1 && sp.rest[0].truck === '晋LC4355', '入库台账：客户那车认出来单列（KC-1），公司那车照常去比');
  sp = settle.__splitCustLedger([{ date: '2026-09-20', truck: '晋M05377', spec: 'Φ16', pieces: 1, weight: 2 }], jobs, 'out');
  ok(sp.hit.length === 0 && sp.rest.length === 1, '出库台账：同车牌但离那张客户出库单 10 天——不算客户货，照常比');
  sp = settle.__splitCustLedger([{ date: '2026-09-20', truck: '晋LA0446', spec: 'Φ14', pieces: 1, weight: 1 }], jobs, 'out');
  ok(sp.hit.length === 0, '方向不对（客户那车是入库）：不算');
  const res = settle.__reconCompare(sp.rest, [], 'out');
  ok(Array.isArray(res.ledgerOnly), '（剩下的照常比对）');
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'settle', 'index.js'), 'utf8');
  ok(/reconCompare\(outSplit\.rest, allOrders, 'out'\)/.test(SRC) && /outResult\.cust = outSplit\.hit/.test(SRC), 'warehouseRecon 先分出客户货再比，结果里单列 cust（落异常待办的只有差额）');

  console.log('\n② 仓库实际占用');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-s2', _openid: 'o-s2', name: '撤销单位业务经理', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' }
  ];
  S.customer_stock_ledger = [
    { customerOpenid: 'o-g', direction: 'in', spec: 'Φ14×9000', pieces: 9, weight: 23.427 },
    { customerOpenid: 'o-g', direction: 'out', spec: 'Φ14×9000', pieces: 2, weight: 5 },
    { customerOpenid: 'o-x', direction: 'in', spec: 'Φ28×12000', pieces: 10, weight: 28.004 }
  ];
  let r = await call('o-k', { action: 'qCustHeld' });
  ok(r.ok && r.data.weight === 46.431, '库管：客户存货合计 46.431 吨（23.427 − 5 + 28.004）');
  ok(!JSON.stringify(r.data).includes('o-g') && !JSON.stringify(r.data).includes('立昂'), '只按规格汇总，不带客户');
  r = await call('o-s', { action: 'qCustHeld' });
  // 问524／问1025：本部（物资贸易总部）业务经理按本单位账看库存页，没有客户存货行＝0，不读、不带自营账的 46.431
  ok(r.ok && r.data.weight === 0 && !JSON.stringify(r.data).includes('46.431'), '本部业务经理：按本单位账答（0 吨），不带自营客户存货');
  r = await call('o-s2', { action: 'qCustHeld' });
  ok(!r.ok, '其他单位业务经理（已撤单位）：看不了');
  r = await call('o-g', { action: 'qCustHeld' });
  ok(!r.ok, '客户：看不了');
  const W = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'inventory', 'index.wxml'), 'utf8');
  ok(/仓库实际占用 \{\{occW\}\} 吨（含客户存货 \{\{custHeldW\}\} 吨）/.test(W),   /* 1.16 D102 删「货权是客户的」 */ '库存页：在库合计下一行「仓库实际占用 · 含客户存货」（看板结构不动）');
  console.log(bad ? ('\n❌ d176 有 ' + bad + ' 处不对') : '\n✅ d176 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
