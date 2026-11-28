// -*- coding: utf-8 -*-
// d6902 · 问901 第 8.1 节：提货计划草稿先核预付额度（程序硬判，不下「可提货」结论）。
//   1 额度够：草稿文字不带额度提示、不出 prepay；2 额度不足：先提示「预付额度不足」，数格两个数（可用额度、本单所需）与出处；
//   3 额度读不出（配置没有额度）：说「单据里没有」、不当够用；4 指导价缺：同样「单据里没有」；5 客户不出额度数；6 业务经理（自营账）同领导可见；物采不出
//   REVERT=1：把 prepayhint.hint 改成恒返回空，应当变红（反证）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');   // 问1081-38：钉在工作日（2026-09-23 周三）。夹具用 d(1) 作指导价日，今天是周日时昨日落周六，price.js millOf「周末不认」会丢掉它，4 项误红
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const core = require(path.join(AI, 'core.js'));
const asst = require(path.join(AI, 'assistant.js'));
const data = require(path.join(AI, 'data.js'));
const PH = require(path.join(AI, 'prepayhint.js'));
if (process.env.REVERT) PH.hint = () => null;
const env = { orders: data.orders, prices: data.prices, plans: data.plans, priceDocs: () => data.all('prices', {}) };
const meOf = openid => S.users.find(u => (u._openid || u.uid) === openid);
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const d = n => core.ymdAdd(today(), -n);
const draft = (o, rows) => asst.answer(meOf(o), 'planDraft', { rows: rows || [{ spec: 'Φ16×9000', weight: 20 }] }, today(), env);
let bad = 0;
const seed0 = () => { const u = S.users.find(x => x._openid === 'o-b'); if (u) u.orgUnit = '公司领导'; };
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-s', name: '李杰', role: 'sales', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 's2', _openid: 'o-s2', name: '王强', role: 'sales', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'p', _openid: 'o-p', name: '李尚明', role: 'purchase', status: 'active', orgUnit: '贸易分公司', phoneVerified: true },
    { _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '立昂', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '郭凯利', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.prices = [{ _id: 'P', date: d(1), spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }];
  S.orders = [
    { _id: 'in1', code: 'RK-1', mode: 'in', date: d(20), voided: false, verified: true, totalWeight: 100,
      items: [{ spec: 'Φ16×9000', weight: 100, pieces: 40, settled: true, costPrice: 3000, costAmount: 300000 }] },
    // 李杰名下：已结算未开票
    { _id: 'o1', code: 'CK-1', mode: 'out', date: d(5), voided: false, party: '立昂', salesOpenid: 'o-s', salesManager: '李杰',
      channel: 'external', payStatus: 'paid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none',
      totalWeight: 30, totalSale: 99000, items: [{ spec: 'Φ16×9000', weight: 30, pieces: 12, salePrice: 3300, saleAmount: 99000 }] },
    // 王强名下：另一个客户，李杰不该看到
    { _id: 'o2', code: 'CK-2', mode: 'out', date: d(3), voided: false, party: '宏达', salesOpenid: 'o-s2', salesManager: '王强',
      channel: 'external', payStatus: 'paid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none',
      totalWeight: 20, totalSale: 66000, items: [{ spec: 'Φ16×9000', weight: 20, pieces: 8, salePrice: 3300, saleAmount: 66000 }] },
    // 对内挂账欠款
    { _id: 'o3', code: 'CK-3', mode: 'out', date: d(4), voided: false, party: '内部客户', salesOpenid: 'o-s', salesManager: '李杰',
      channel: 'internal', payMode: 'credit', payStatus: 'unpaid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none',
      totalWeight: 10, totalSale: 33000, items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 3300, saleAmount: 33000 }] },
    // 王强名下的内部挂账：李杰(sales)查应收汇总时不该看到它（业务只看自己客户）
    { _id: 'o4', code: 'CK-4', mode: 'out', date: d(3), voided: false, party: '宏达内部', salesOpenid: 'o-s2', salesManager: '王强',
      channel: 'internal', payMode: 'credit', payStatus: 'unpaid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none',
      totalWeight: 8, totalSale: 26400, items: [{ spec: 'Φ16×9000', weight: 8, pieces: 3, salePrice: 3300, saleAmount: 26400 }] },
    // Φ12×9000 只进不出：近14天日均出库=0，验 getRunout 边界（算不出、不炸、不出 NaN/Infinity）
    { _id: 'in2', code: 'RK-2', mode: 'in', date: d(6), voided: false, verified: true, totalWeight: 50,
      items: [{ spec: 'Φ12×9000', weight: 50, pieces: 20, settled: true, costPrice: 3000, costAmount: 150000 }] }
  ];
  S.plans = []; S.binder_marks = []; S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
}

(async () => {
  let r;
  seed(); seed0(); S.millstock = [{ _id: 'CONFIG', fundLimit: 50000000 }];
  r = await draft('o-b'); console.log('  实得', JSON.stringify({ t: r.text, p: r.prepay }));
  ok(!r.prepay && !/预付/.test(r.text), '1 额度够：不出额度提示，也不说「可提货」（' + r.text + '）');
  seed(); seed0(); S.millstock = [{ _id: 'CONFIG', fundLimit: 320000 }];
  r = await draft('o-b'); console.log('  实得', JSON.stringify({ t: r.text, p: r.prepay }));
  ok(r.prepay && /预付额度不足/.test(r.text) && !/可提货|可以提货|可出库/.test(r.text), '2 额度不足：先提示额度不足，不下可提货结论');
  ok(r.prepay && r.prepay.grid.length === 2 && r.prepay.grid[0].标签 === '可用额度（万元）' && r.prepay.grid[1].标签 === '本单所需（万元）' && /^-?\d+\.\d{3}$/.test(r.prepay.grid[0].数) && r.prepay.grid[1].数 === '6.600' && /指导价/.test(r.prepay.src), '2b 数格两个数、万元三位小数、本单 20 吨×3300＝6.600 万元，带出处');
  seed(); seed0(); const cfg0 = data.config; data.config = async () => { throw new Error('读不出'); };
  r = await draft('o-b'); data.config = cfg0; console.log('  实得', JSON.stringify({ t: r.text, p: r.prepay }));
  ok(r.prepay && /单据里没有/.test(r.text) && r.prepay.grid[0].数 === '单据里没有' && !/不足|够用/.test(r.text.replace('不当作够用', '')), '3 额度读不出：说「单据里没有」，不当够用');
  seed(); seed0(); S.millstock = [{ _id: 'CONFIG', fundLimit: 320000 }]; S.prices = [];
  r = await draft('o-b'); console.log('  实得', JSON.stringify({ t: r.text, p: r.prepay }));
  ok(r.prepay && r.prepay.grid[1].数 === '单据里没有', '4 缺指导价：本单所需「单据里没有」，不拿 0 去比');
  // 4b 指导价只有周末那天的（price.js millOf 周末不认）：同样取不到，说「单据里没有」，不拿周末价凑数
  seed(); seed0(); S.millstock = [{ _id: 'CONFIG', fundLimit: 320000 }]; S.prices = [{ _id: 'PW', date: d(4), spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  ok(new Date(d(4) + 'T00:00:00Z').getUTCDay() === 6, '4b 前提：夹具里的指导价日 ' + d(4) + ' 是周六');
  r = await draft('o-b'); console.log('  实得', JSON.stringify({ t: r.text, p: r.prepay }));
  ok(r.prepay && r.prepay.grid[1].数 === '单据里没有' && /单据里没有/.test(r.text), '4b 指导价只有周末那天的：本单所需「单据里没有」，不拿周末价凑数');
  seed(); seed0(); S.millstock = [{ _id: 'CONFIG', fundLimit: 320000 }];
  r = await draft('o-g'); ok(!r.prepay && !/万元/.test(r.text), '5 客户：不出额度数');
  r = await draft('o-p'); ok(!r.prepay, '6 物采：不出额度数');
  r = await draft('o-s'); ok(r.prepay && /预付额度不足/.test(r.text), '6b 自营账业务经理：同领导可见');
  console.log('d6902：' + (bad ? '有红 ' + bad : '全绿'));
  process.exit(bad ? 1 : 0);
})();
