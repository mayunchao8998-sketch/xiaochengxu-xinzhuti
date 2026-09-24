// x_liveread · 线上数据快照（只读拷贝）上，每个在职账号把所有查询动作都跑一遍，抓「系统繁忙」
const fs = require('fs');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const exp = load('cloudfunctions/export/index.js');
const snap = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const fix = v => Array.isArray(v) ? v.map(fix) : (v && typeof v === 'object') ? (Object.keys(v).length === 1 && v.$date !== undefined ? new Date(v.$date) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)]))) : v;
Object.keys(snap).forEach(k => { S[k] = fix(snap[k]); });
const errs = []; let cur = '';
const oe = console.error;
console.error = (...a) => { if (String(a[0]).startsWith('[api]') || a[0] instanceof Error) errs.push(cur + ' → ' + String((a[2] || a[0]) && ((a[2] || a[0]).stack || (a[2] || a[0]))).split('\n').slice(0, 2).join(' | ')); };
const READS = [['me'], ['qBoot'], ['qTodo'], ['qStock'], ['qLedger', { start: '2026-08-01', end: '2026-09-30' }], ['qFlow', { start: '2026-08-01', end: '2026-09-30', page: 0 }],
  ['qOrders', { start: '2026-08-01', end: '2026-09-30' }], ['qOrders', {}], ['qSettled', {}], ['qPlans', { status: 'approved' }], ['qPlans', { status: 'pending' }], ['qPlans', {}],
  ['qPrices', {}], ['qLastIn', {}], ['qMillStock', {}], ['qSaleUninvoiced', {}], ['qSaleUnsettled', {}], ['qSalesNames', {}], ['qTrace', {}], ['qPlanSuggest', {}],
  ['qWenxiTasks', {}], ['qWenxiStock', {}], ['qGuestStock', {}], ['qGuestQuotes', {}], ['qPublicStock', {}], ['myPlans', {}], ['getConfig', {}], ['listRequests', { status: 'pending' }],
  ['listRequests', { status: 'approved' }], ['pendingUsers', {}], ['activeUsers', {}],
  ...['stock', 'add', 'list', 'mine', 'settle', 'planexport', 'planapprove', 'salesplan', 'report'].map(p => ['qPageBoot', { page: p }])];
(async () => {
  const orders = S.orders.filter(o => !o.voided);
  let n = 0, deny = 0;
  for (const u of S.users.filter(u => u.status === 'active' && (u._openid || u.uid))) {
    const oid = u._openid || u.uid;
    for (const [a, p] of READS) {
      cur = u.role + ' ' + u.name + ' ' + a + JSON.stringify(p || {}); as(oid);
      const r = await api.main(Object.assign({ action: a }, p || {})); n++;
      if (!r.ok) deny++;
    }
    for (const o of orders) {
      cur = u.role + ' ' + u.name + ' qOrderDoc ' + o.code; as(oid);
      await api.main({ action: 'qOrderDoc', id: o._id }); await api.main({ action: 'qPendingReq', id: o._id }); n += 2;
    }
    for (const t of ['ledger', 'report', 'settle', 'flow', 'stock', 'finrecon', 'salebilldata', 'arrival', 'pickup', 'inbill']) {
      cur = u.role + ' ' + u.name + ' export ' + t; as(oid);
      const r = await exp.main({ type: t, start: '2026-08-01', end: '2026-09-30' }); n++;
      if (r && !r.ok && r.msg && !/[一-龥]/.test(r.msg)) errs.push(cur + ' 英文报错：' + r.msg);
    }
    for (const o of orders.filter(o => o.mode !== 'in')) for (const t of ['outbill', 'salebill', 'jtoutbill']) {
      cur = u.role + ' ' + u.name + ' export ' + t + ' ' + o.code; as(oid);
      const r = await exp.main({ type: t, orderId: o._id }); n++;
      if (r && !r.ok && r.msg && !/[一-龥]/.test(r.msg)) errs.push(cur + ' 英文报错：' + r.msg);
    }
  }
  console.error = oe;
  console.log('调用 ' + n + ' 次（其中按权限拒绝 ' + deny + ' 次），出错 ' + errs.length + ' 次');
  const seen = new Set();
  errs.forEach(e => { const k = e.replace(/^\S+ \S+ /, '').replace(/ SJTH\S+| CK\S+| RK\S+/, ''); if (!seen.has(k)) { seen.add(k); console.log('✗ ' + e); } });
})();
