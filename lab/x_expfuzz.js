// x_expfuzz · 2026-09-17：导出 / 识别两个云函数 × 岗位 × 坏参数，查没接住的异常
const { load, S, as } = require('./load');
const seedstock = require('./seedstock');
const api = load('cloudfunctions/api/index.js');
const exp = load('cloudfunctions/export/index.js');
const st = load('cloudfunctions/settle/index.js');
const TYPES = 'arrival finrecon inbill jtoutbill ledger outbill pickup report salebill salebilldata settle tracks flow stock bogus'.split(' ');
const ACTS = 'apply create invoiceApply invoiceParse invoiceUnapply lookupStock ocrMill ocrOutBill ocrPrice ocrSaleInvoice ocrSaleQuote outImport outParse planParse priceParse saleInvoiceParse saleQuoteParse shipImport shipParse sniff bogus'.split(' ');
const ROLES = { guest: 'o-g', sales: 'o-s', keeper: 'o-k', purchase: 'o-p', boss: 'o-b', admin: 'o-a', wenxi: 'o-w', nobody: 'o-zz' };
let IDS = {};
async function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = ['guest', 'sales', 'keeper', 'purchase', 'boss', 'admin', 'wenxi'].map(r => ({ _id: r, _openid: ROLES[r], name: r, role: r, status: 'active', company: '山西立昂钢铁有限公司' }));
  S.orders = [seedstock.order()];
  S.prices = [{ _id: 'pr1', date: '2026-09-01', spread: 103, items: [{ diameter: 14, category: '螺纹钢', mill: 3200 }] }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.config = []; S.exportLogs = [];
  const t = { truckNo: '晋LC4355', driver: '王', driverPhone: '13850000002', driverIdNo: '142522199001011234', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.4, quotePrice: 3300 }] };
  as('o-s'); let r = await api.main({ action: 'submitPlan', salesManager: 'sales', customerName: '甲', projectName: 'X', address: 'Y', trucks: [t] });
  as('o-b'); r = await api.main({ action: 'reviewPlan', id: r.data.id, pass: true });
  IDS = { oid: r.data.orderId || (r.data.orderIds || [])[0] };
}
const errs = []; let cur = '';
const oe = console.error;
console.error = (...a) => { if (/^\[settle\]$/.test(a[0]) || a[0] instanceof Error || (a.length === 1 && typeof a[0] === 'object')) errs.push(cur + ' → ' + String((a[a.length - 1] && a[a.length - 1].stack) || a[a.length - 1]).split('\n').slice(0, 2).join(' | ')); };
const P = () => [{}, { orderId: 'nope', id: 'nope', start: 'x', end: 'y' }, { orderId: IDS.oid, id: IDS.oid, start: '2026-09-01', end: '2026-09-30' },
  { fileID: 'cloud://nope.xlsx', fileIDs: ['cloud://nope'], rows: 'x', list: 'x' }, { fileID: 123, rows: [null], list: [{}], ids: [null] },
  { start: '2026-09-30', end: '2026-09-01', month: 'x', ids: 'x', orderIds: [null] }];
(async () => {
  let n = 0, rawMsgs = new Set();
  for (const [fn, keyName, list] of [[exp, 'type', TYPES], [st, 'action', ACTS]])
    for (const k of list) for (const [rn, o] of Object.entries(ROLES)) for (let i = 0; i < 6; i++) {
      await seed(); cur = (fn === exp ? 'export ' : 'settle ') + rn + ' ' + k + ' #' + i; as(o);
      let r;
      try { r = await fn.main(Object.assign({}, P()[i], { [keyName]: k })); } catch (e) { errs.push(cur + ' → 抛出 ' + e.message); continue; }
      n++;
      if (r && r.ok === false && r.msg && !/[一-龥]/.test(r.msg)) rawMsgs.add(cur.replace(/#\d/, '') + ' 回给用户英文：' + r.msg.slice(0, 100));
    }
  console.error = oe;
  console.log('调用 ' + n + ' 次，没接住 ' + errs.length + ' 次；给用户看英文报错 ' + rawMsgs.size + ' 处');
  const seen = new Set();
  errs.forEach(e => { const k = e.replace(/^\S+ \S+ /, '').replace(/#\d+/, ''); if (!seen.has(k)) { seen.add(k); console.log('✗ ' + e); } });
  [...rawMsgs].slice(0, 30).forEach(m => console.log('△ ' + m));
})();
