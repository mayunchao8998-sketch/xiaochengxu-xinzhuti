// -*- coding: utf-8 -*-
// 问141-04～07 演练共用：造数、调 qLeadStrip、断言计数。不是演练本身（文件名不带 d 号）。
const { load, S, as } = require('./load');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const ago = d => bj(Date.now() - d * 86400e3), TODAY = ago(0);
const SPEC = 'Φ20×12000';
const IN = (id, date, w, pr, org) => ({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: w, orgUnit: org || '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const OUT = (id, date, w) => ({ _id: id, code: id, mode: 'out', date, voided: false, party: '别家', planId: 'X' + id, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, salePrice: 3400 }] });
// 周末不认价（price.js isWeekendYMD），生效日落周末就往前挪到周五，免得演练随星期几变
const wk = d => { let t = Date.parse(d + 'T00:00:00Z'); while ([0, 6].indexOf(new Date(t).getUTCDay()) >= 0) t -= 86400e3; return new Date(t).toISOString().slice(0, 10); };
const PRICE = (date0, spread, price) => { const date = wk(date0); return { _id: 'P' + date, date, spread, items: [{ diameter: 20, category: '螺纹钢', label: 'Φ20', mill: (price || 3400) + spread,   // 挂牌（采购价）＝ mill − spread
 net: price || 3400, price: price || 3400 }] }; };
const users = () => [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const seed = (orders, prices, remind) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = users(); S.orders = JSON.parse(JSON.stringify(orders)); S.prices = JSON.parse(JSON.stringify(prices || [])); S.plans = []; S.requests = []; S.counters = []; S.oplogs = [];
  if (remind) S.aiconfig = [{ _id: 'CONFIG', remind: remind }];
};
const strips = async (api, who, page) => { as(who); const r = await api.main({ action: 'qLeadStrip', page }); return r; };
const ids = r => ((r.ok && r.data && r.data.strips) || []).map(s => s.id).join(',');
const strip = (r, id) => ((r.ok && r.data && r.data.strips) || []).find(s => s.id === id) || null;
const cellsTxt = s => s ? s.cells.map(c => c.l + ':' + c.n).join('|') : '';
function counter() {
  const c = { bad: 0, n: 0, mute: 0 };
  c.ok = (cond, m) => { if (c.mute) return; c.n++; console.log((cond ? '  ✅ ' : '  ❌ ') + m); if (!cond) c.bad++; };
  c.end = tag => { console.log('\n' + (c.bad ? '❌ ' + tag + ' 有 ' + c.bad + ' 项红（共 ' + c.n + ' 条断言）' : '✅ ' + tag + ' 全绿（共 ' + c.n + ' 条断言）')); process.exit(c.bad ? 1 : 0); };
  return c;
}
module.exports = { load, S, as, ago, TODAY, SPEC, IN, OUT, PRICE, seed, strips, ids, strip, cellsTxt, counter };
