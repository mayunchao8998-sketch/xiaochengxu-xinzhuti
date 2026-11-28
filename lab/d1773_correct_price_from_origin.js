// d1773 · 2026-10-11 追加订正的单价改服务端取原单同规格行（库管页面上没有价，原来会传 salePrice 0，批准后订正单销售额落 0：吨冲了、钱没冲）。
//   1 库管对封账出库单发起订正、前端传 salePrice 0 → 批准后订正单该行售价＝原单售价，saleAmount＝售价×订正吨（负），totalSale 同
//   2 业务经理／运维发起、前端故意传不同售价 → 仍按原单售价；同规格多行取第一行；先 spec＋grade 再 spec
//   3 入库单订正：成本价／已结算标记从原单同规格行带，costAmount＝r2(吨×成本价)，totalCost 同（修前全 0）
//   4 库管读自己的申请（listRequests）、读订正单（qOrderDoc）整个 JSON 里没有钱字段名、也没有售价数
// 撤修反证：D1773_REVERT=1 把本次修的一段在内存里换回修前（盘上不动），第 1 条必须红。
const fs = require('fs'), path = require('path'), Module = require('module');
require('./clock_after_launch');
const REVERT = process.env.D1773_REVERT === '1';
if (REVERT) {
  const hit = f => String(f).replace(/\\/g, '/').endsWith('cloudfunctions/api/index.js');
  const swap = t => {
    const a = t.indexOf('    // 2026-10-11 订正行的钱服务端权威取'), b = t.indexOf("  if (type === 'uncorrect') {");
    if (a < 0 || b < a) { console.log('撤修锚点没找到'); process.exit(3); }
    return t.slice(0, a) + '  }\n\n' + t.slice(b);
  };
  const js = Module._extensions['.js'], orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !hit(f)) return s;
    const t = swap(String(s));
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  Module._extensions['.js'] = function (mod, filename) { if (!hit(filename)) return js(mod, filename); mod._compile(swap(orig.call(fs, filename, 'utf8')), filename); };
}
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const call = async (who, ev) => { as(who); return await api.main(ev); };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ord = id => S.orders.find(o => o._id === id);
const SP = 'Φ16×9000', SP2 = 'Φ20×12000';

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active' },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active' },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active' }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
  S.orders = [{
    _id: 'O1', mode: 'out', voided: false, date: '2026-09-10', code: 'SJTH-202609-010',
    party: '山西立昂钢铁有限公司', salesOpenid: 'o-s', salesManager: '李杰', truck: '晋M·A3721', channel: 'external', payStatus: 'paid',
    totalWeight: 60, totalPieces: 20, totalSale: 197000,
    items: [
      { spec: SP, weight: 38.42, pieces: 16, salePrice: 3300, saleAmount: 126786, settled: true },
      { spec: SP2, weight: 20, pieces: 4, salePrice: 3500, saleAmount: 70000, settled: true },
      { spec: SP2, weight: 1.58, pieces: 1, salePrice: 9999, saleAmount: 15800.42, settled: true }
    ], logs: []
  }, {
    _id: 'I1', mode: 'in', voided: false, date: '2026-09-09', code: 'SJRK-202609-001', party: '供应商甲', truck: '晋M·B1', channel: 'external',
    totalWeight: 30, totalPieces: 10, totalSale: 0, totalCost: 90000,
    items: [{ spec: SP, weight: 30, pieces: 10, costPrice: 3000, costAmount: 90000, salePrice: 0, saleAmount: 0, settled: true }], logs: []
  }];
}
const submit = (who, oid, items) => call(who, { action: 'applyRequest', orderId: oid, type: 'correct', reason: '过磅少记', correct: { items: items } });
async function approve() { const rid = S.requests[S.requests.length - 1]._id; const r = await call('o-b', { action: 'reviewRequest', id: rid, pass: true }); return { r: r, nw: S.orders.find(o => o.correctsOrderId) }; }
const MONEYKEY = /salePrice|saleAmount|totalSale|costPrice|costAmount|totalCost|unitPrice/;

(async () => {
  console.log('\n【d1773】订正单价服务端取原单' + (REVERT ? '（撤修）' : ''));

  console.log('\n══ 1 库管发起、前端传 0 ══');
  seed();
  let r = await submit('o-k', 'O1', [{ spec: SP, weight: -2, pieces: 0, salePrice: 0 }]);
  ok(r.ok, '库管能对封账出库单提订正（' + (r.msg || '') + '）');
  let { r: r2, nw } = await approve();
  ok(r2.ok && !!nw, '领导批准，落了订正单');
  const l1 = nw && nw.items[0] || {};
  ok(l1.salePrice === 3300, '订正行售价＝原单 3300（实得 ' + l1.salePrice + '）');
  ok(l1.saleAmount === -6600, '订正行 saleAmount＝−6600（实得 ' + l1.saleAmount + '）');
  ok(nw && nw.totalSale === -6600, '订正单 totalSale＝−6600（实得 ' + (nw && nw.totalSale) + '）');

  console.log('\n══ 2 业务经理／运维发起、前端传别的价 ══');
  seed();
  await submit('o-s', 'O1', [{ spec: SP, weight: -1, pieces: 0, salePrice: 1 }]);
  ({ nw } = await approve());
  ok(nw && nw.items[0].salePrice === 3300 && nw.totalSale === -3300, '业务经理传 1 → 仍按 3300，合计 −3300（实得 ' + (nw && nw.items[0].salePrice) + '／' + (nw && nw.totalSale) + '）');
  seed();
  await submit('o-a', 'O1', [{ spec: SP, weight: -1, pieces: 0, salePrice: 88888 }]);
  ({ nw } = await approve());
  ok(nw && nw.items[0].salePrice === 3300 && nw.totalSale === -3300, '运维传 88888 → 仍按 3300（实得 ' + (nw && nw.items[0].salePrice) + '）');
  seed();
  await submit('o-s', 'O1', [{ spec: SP2, weight: -2, pieces: 0, salePrice: 1 }]);
  ({ nw } = await approve());
  ok(nw && nw.items[0].salePrice === 3500 && nw.totalSale === -7000, '同规格两行 → 取第一行 3500，合计 −7000（实得 ' + (nw && nw.items[0].salePrice) + '）');
  seed();
  ord('O1').items[1].grade = 'HRB400E'; ord('O1').items[2].grade = 'HRB500E';
  await submit('o-s', 'O1', [{ spec: SP2, grade: 'HRB500E', weight: -1, pieces: 0, salePrice: 1 }]);
  ({ nw } = await approve());
  ok(nw && nw.items[0].salePrice === 9999, 'spec＋grade 匹配优先 → 取 HRB500E 那行 9999（实得 ' + (nw && nw.items[0].salePrice) + '）');

  console.log('\n══ 3 入库单订正 ══');
  seed();
  r = await submit('o-k', 'I1', [{ spec: SP, weight: -2, pieces: 0, salePrice: 0 }]);
  ok(r.ok, '库管能对封账入库单提订正（' + (r.msg || '') + '）');
  ({ nw } = await approve());
  const li = nw && nw.items[0] || {};
  ok(li.costPrice === 3000 && li.costAmount === -6000 && li.settled === true, '入库订正行：成本价 3000、costAmount −6000、已结算（实得 ' + [li.costPrice, li.costAmount, li.settled].join('／') + '）');
  ok(nw && nw.totalCost === -6000 && nw.totalSale === 0, '入库订正单 totalCost −6000、totalSale 0（实得 ' + (nw && nw.totalCost) + '／' + (nw && nw.totalSale) + '）');

  console.log('\n══ 4 库管读到的东西不带钱 ══');
  seed();
  await submit('o-k', 'O1', [{ spec: SP, weight: -2, pieces: 0, salePrice: 0 }]);
  const lr = await call('o-k', { action: 'listRequests' });
  let js = JSON.stringify(lr);
  ok(lr.ok && js.indexOf('O1') >= 0, '库管读得到自己的申请（listRequests）');
  ok(!MONEYKEY.test(js) && js.indexOf('3300') < 0, '申请列表回包没有钱字段、没有 3300（命中：' + (js.match(MONEYKEY) || [''])[0] + '）');
  const sub = await submit('o-k', 'I1', [{ spec: SP, weight: -1, pieces: 0, salePrice: 0 }]);
  ok(!MONEYKEY.test(JSON.stringify(sub)), '提交回包不带钱');
  S.requests.forEach(q => { q.status = 'approved'; });
  S.requests = [];
  seed();
  await submit('o-k', 'O1', [{ spec: SP, weight: -2, pieces: 0, salePrice: 0 }]);
  ({ nw } = await approve());
  const dr = await call('o-k', { action: 'qOrderDoc', id: nw._id });
  js = JSON.stringify(dr);
  ok(dr.ok && js.indexOf('SJTH-202609-010') >= 0, '库管读得到订正单（qOrderDoc）');
  ok(!MONEYKEY.test(js) && js.indexOf('6600') < 0 && js.indexOf('3300') < 0, '订正单回包没有钱字段、没有 3300／6600（命中：' + (js.match(MONEYKEY) || [''])[0] + '）');

  console.log(bad ? `\n❌ d1773 有 ${bad} 处不对` : '\n✅ d1773 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
